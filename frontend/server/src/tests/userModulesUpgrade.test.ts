import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { connectTestDatabase } from '../config/testDatabase.js';
import { app } from '../app.js';
import { UserModel } from '../models/User.js';
import { HospitalModel } from '../models/Hospital.js';
import { EmergencyRequestModel } from '../models/EmergencyRequest.js';
import { DispatchJobModel } from '../models/DispatchJob.js';
import { FamilyProfileModel } from '../models/FamilyProfile.js';
import { EmergencyContactModel } from '../models/EmergencyContact.js';
import { MedicalIdModel } from '../models/MedicalId.js';
import { TrackingShareTokenModel } from '../models/TrackingShareToken.js';
import { ScheduledTransportModel } from '../models/ScheduledTransport.js';
import { MedicalDocumentModel } from '../models/MedicalDocument.js';
import { SupportTicketModel } from '../models/SupportTicket.js';
import { GuestEmergencySessionModel } from '../models/GuestEmergencySession.js';
import {
  createQuickSos,
  getGuestEmergencyStatus,
  createTrackingShareToken,
  revokeTrackingShareToken,
  getPublicSharedTrackingSnapshot,
  createFamilyProfile,
  updateFamilyProfile,
  createEmergencyContact,
  listEmergencyContacts,
  upsertMedicalId,
  generateMedicalIdShareToken,
  revokeMedicalIdShareToken,
  getPublicMedicalId,
  createScheduledTransport,
  rescheduleScheduledTransport,
  cancelScheduledTransport,
  uploadMedicalDocument,
  downloadMedicalDocument,
  createSupportTicket,
  updateUserPreferences,
  getUserPreferences,
  resetGuestSosRateLimits,
} from '../services/userModulesService.js';
import { login } from '../services/authService.js';
import { AppError } from '../utils/AppError.js';

describe('Complete User Module Enhancement', () => {
  let userAId: string;
  let userBId: string;
  let userAToken: string;
  let userBToken: string;

  before(async () => {
    await connectTestDatabase();
    const passHash = await bcrypt.hash('UserUpgradePass123!', 10);
    const ts = Date.now();

    const userA = await UserModel.create({
      name: 'Citizen User A',
      email: `user-upg-a-${ts}@test.com`,
      phone: `981${String(ts).slice(-7)}`,
      passwordHash: passHash,
      accountStatus: 'ACTIVE',
      role: 'USER',
    });
    const userB = await UserModel.create({
      name: 'Citizen User B',
      email: `user-upg-b-${ts}@test.com`,
      phone: `982${String(ts).slice(-7)}`,
      passwordHash: passHash,
      accountStatus: 'ACTIVE',
      role: 'USER',
    });
    userAId = String(userA._id);
    userBId = String(userB._id);

    await HospitalModel.create({
      name: `User Upgrade Hospital ${ts}`,
      registrationNumber: `REG-USR-${ts}`,
      email: `hosp-usr-${ts}@test.com`,
      phone: `983${String(ts).slice(-7)}`,
      address: 'Tonk Road',
      city: 'Jaipur',
      state: 'Rajasthan',
      country: 'India',
      hospitalType: 'Multi-Specialty Emergency',
      services: ['Emergency', 'Trauma'],
      capabilities: ['ICU'],
      emergencyAvailability: 'AVAILABLE',
      accountStatus: 'ACTIVE',
      verificationStatus: 'VERIFIED',
      passwordHash: passHash,
      latitude: 26.905,
      longitude: 75.795,
      location: { type: 'Point', coordinates: [75.795, 26.905] },
    });

    userAToken = (await login({ email: userA.email, password: 'UserUpgradePass123!' })).accessToken;
    userBToken = (await login({ email: userB.email, password: 'UserUpgradePass123!' })).accessToken;
  });

  beforeEach(async () => {
    resetGuestSosRateLimits();
    await Promise.all([
      EmergencyRequestModel.deleteMany({ $or: [{ userId: userAId }, { userId: userBId }, { isGuest: true }] }).exec(),
      DispatchJobModel.deleteMany({ userId: { $in: [userAId, userBId] } }).exec(),
      GuestEmergencySessionModel.deleteMany({}).exec(),
      TrackingShareTokenModel.deleteMany({ userId: { $in: [userAId, userBId] } }).exec(),
      FamilyProfileModel.deleteMany({ userId: { $in: [userAId, userBId] } }).exec(),
      EmergencyContactModel.deleteMany({ userId: { $in: [userAId, userBId] } }).exec(),
      MedicalIdModel.deleteMany({ userId: { $in: [userAId, userBId] } }).exec(),
      ScheduledTransportModel.deleteMany({ userId: { $in: [userAId, userBId] } }).exec(),
      MedicalDocumentModel.deleteMany({ userId: { $in: [userAId, userBId] } }).exec(),
      SupportTicketModel.deleteMany({ userId: { $in: [userAId, userBId] } }).exec(),
    ]);
  });

  after(async () => {
    await mongoose.disconnect();
  });

  it('submits Quick SOS with minimal location only, deduplicates idempotency keys, and creates DispatchJob', async () => {
    const key = `qsos-${Date.now()}`;
    const res = await createQuickSos(
      {
        latitude: 26.9124,
        longitude: 75.7873,
        isForSomeoneElse: false,
        patientIdentityUnknown: false,
        idempotencyKey: key,
      },
      { userId: userAId, isGuest: false },
    );

    assert.ok(res.id);
    assert.ok(res.requestCode.startsWith('SOS-'));
    assert.ok(res.pickupOtp);
    assert.equal(res.status, 'AMBULANCE_COORDINATION');

    const dup = await createQuickSos(
      {
        latitude: 26.9124,
        longitude: 75.7873,
        isForSomeoneElse: false,
        patientIdentityUnknown: false,
        idempotencyKey: key,
      },
      { userId: userAId, isGuest: false },
    );
    assert.equal((dup as { duplicate?: boolean }).duplicate, true);
    assert.equal(dup.id, res.id);
  });

  it('supports unknown-patient SOS without personal identification fields', async () => {
    const res = await createQuickSos(
      {
        latitude: 26.91,
        longitude: 75.78,
        isForSomeoneElse: true,
        patientIdentityUnknown: true,
      },
      { userId: userAId, isGuest: false },
    );
    const saved = await EmergencyRequestModel.findById(res.id).lean().exec();
    assert.equal(saved?.isForSomeoneElse, true);
    assert.equal(saved?.patientIdentityUnknown, true);
    assert.equal(saved?.patientName, 'Unknown patient');
  });

  it('supports Guest SOS without auth, recovers status via token, and enforces IP rate limiting', async () => {
    const guestRes = await createQuickSos(
      {
        latitude: 26.915,
        longitude: 75.789,
        callbackPhone: '+919999888877',
        isForSomeoneElse: false,
        patientIdentityUnknown: false,
      },
      { isGuest: true, ip: '198.51.100.77' },
    );
    assert.ok('guestToken' in guestRes && guestRes.guestToken);

    const recovered = await getGuestEmergencyStatus(guestRes.guestToken!);
    assert.equal(recovered.requestCode, guestRes.requestCode);
    assert.equal(recovered.status, 'AMBULANCE_COORDINATION');

    for (let i = 0; i < 4; i += 1) {
      await createQuickSos(
        { latitude: 26.915, longitude: 75.789, isForSomeoneElse: false, patientIdentityUnknown: false },
        { isGuest: true, ip: '198.51.100.77' },
      );
    }
    await assert.rejects(
      () => createQuickSos(
        { latitude: 26.915, longitude: 75.789, isForSomeoneElse: false, patientIdentityUnknown: false },
        { isGuest: true, ip: '198.51.100.77' },
      ),
      (err: unknown) => err instanceof AppError && err.code === 'RATE_LIMITED',
    );
  });

  it('creates temporary tracking share links without exposing patient details and supports revocation', async () => {
    const sos = await createQuickSos(
      { latitude: 26.9124, longitude: 75.7873, isForSomeoneElse: false, patientIdentityUnknown: false },
      { userId: userAId, isGuest: false },
    );

    const share = await createTrackingShareToken(userAId, sos.id, { recipientLabel: 'Spouse', expiresInMinutes: 60 });
    const publicSnap = await getPublicSharedTrackingSnapshot(share.shareToken);
    assert.equal(publicSnap.requestCode, sos.requestCode);
    assert.equal('patientPhone' in publicSnap, false, 'public link must not expose patientPhone');

    await revokeTrackingShareToken(userAId, share.id);
    await assert.rejects(
      () => getPublicSharedTrackingSnapshot(share.shareToken),
      (err: unknown) => err instanceof AppError && err.code === 'INVALID_SHARE_TOKEN',
    );
  });

  it('enforces resource ownership on family profiles and manages MongoDB emergency contacts', async () => {
    const family = await createFamilyProfile(userAId, {
      name: 'Ramesh Verma',
      relationship: 'Father',
      age: 68,
      bloodGroup: 'B+',
      allergies: ['Penicillin'],
      medicalConditions: ['Hypertension'],
      currentMedications: [],
      consentToShareInEmergency: true,
    });

    await assert.rejects(
      () => updateFamilyProfile(userBId, String(family._id), { name: 'Tampered' }),
      (err: unknown) => err instanceof AppError && err.code === 'NOT_FOUND',
    );

    await createEmergencyContact(userAId, {
      name: 'Anjali Verma',
      phone: '+919811122233',
      relationship: 'Spouse',
      isPrimary: true,
      notifyOnSos: true,
      shareLiveTracking: true,
    });
    const contacts = await listEmergencyContacts(userAId);
    assert.equal(contacts.items.length, 1);
    assert.equal(contacts.items[0]?.isPrimary, true);
  });

  it('creates, shares, revokes Medical ID and manages scheduled transport, documents, support & preferences', async () => {
    await upsertMedicalId(userAId, {
      fullName: 'Citizen User A',
      bloodGroup: 'O+',
      allergies: ['Sulfa'],
      medicalConditions: [],
      currentMedications: [],
      consentToShare: true,
    });
    const medShare = await generateMedicalIdShareToken(userAId);
    const pubMed = await getPublicMedicalId(medShare.shareToken);
    assert.equal(pubMed.bloodGroup, 'O+');
    assert.equal(pubMed.selfReported, true);

    await revokeMedicalIdShareToken(userAId);
    await assert.rejects(
      () => getPublicMedicalId(medShare.shareToken),
      (err: unknown) => err instanceof AppError && err.code === 'INVALID_SHARE_TOKEN',
    );

    const future = new Date(Date.now() + 48 * 3600_000);
    const transport = await createScheduledTransport(userAId, {
      patientName: 'Citizen User A',
      pickupAddress: 'Malviya Nagar, Jaipur',
      destinationAddress: 'SMS Hospital, Jaipur',
      scheduledFor: future,
      ambulanceType: 'WHEELCHAIR_VAN',
    });
    const rescheduled = await rescheduleScheduledTransport(userAId, String(transport._id), new Date(Date.now() + 72 * 3600_000));
    assert.equal(rescheduled.status, 'RESCHEDULED');
    const cancelled = await cancelScheduledTransport(userAId, String(transport._id), 'Plans changed');
    assert.equal(cancelled.status, 'CANCELLED');

    const doc = await uploadMedicalDocument(userAId, {
      category: 'PRESCRIPTION',
      title: 'Cardiology Rx',
      fileName: 'rx.txt',
      mimeType: 'text/plain',
      contentBase64: Buffer.from('Aspirin 75mg').toString('base64'),
      consentToShareWithHospital: true,
    });
    const downloaded = await downloadMedicalDocument(userAId, String(doc._id));
    assert.equal(Buffer.from(downloaded.contentBase64, 'base64').toString('utf8'), 'Aspirin 75mg');

    const ticket = await createSupportTicket(userAId, {
      category: 'POST_TRIP_FEEDBACK',
      subject: 'Smooth coordination',
      description: 'Driver arrived quickly.',
      rating: 5,
    });
    assert.equal(ticket.status, 'OPEN');

    await updateUserPreferences(userAId, { language: 'hi', textSize: 'large', simplifiedMode: true });
    const prefs = await getUserPreferences(userAId);
    assert.equal(prefs.language, 'hi');
    assert.equal(prefs.textSize, 'large');
    assert.equal(prefs.simplifiedMode, true);
  });

  it('enforces HTTP auth & guest endpoints cleanly', async () => {
    const server: Server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const base = `http://127.0.0.1:${port}/api/v1`;

      const guestRes = await fetch(`${base}/public/sos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude: 26.9124, longitude: 75.7873 }),
      });
      assert.equal(guestRes.status, 201);

      const userPrefRes = await fetch(`${base}/users/preferences`, {
        headers: { Authorization: `Bearer ${userAToken}` },
      });
      assert.equal(userPrefRes.status, 200);

      // User B cannot download User A's document
      const doc = await uploadMedicalDocument(userAId, {
        category: 'LAB_REPORT',
        title: 'Private Lab',
        fileName: 'lab.txt',
        mimeType: 'text/plain',
        contentBase64: Buffer.from('Secret').toString('base64'),
        consentToShareWithHospital: false,
      });
      const forbiddenDoc = await fetch(`${base}/users/medical-documents/${doc._id}/download`, {
        headers: { Authorization: `Bearer ${userBToken}` },
      });
      assert.equal(forbiddenDoc.status, 404);
    } finally {
      server.close();
    }
  });
});
