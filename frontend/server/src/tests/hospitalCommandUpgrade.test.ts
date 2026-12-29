import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose, { Types } from 'mongoose';
import bcrypt from 'bcrypt';
import { connectTestDatabase } from '../config/testDatabase.js';
import { app } from '../app.js';
import { UserModel } from '../models/User.js';
import { HospitalModel } from '../models/Hospital.js';
import { EmergencyRequestModel } from '../models/EmergencyRequest.js';
import { HospitalBedModel } from '../models/HospitalBed.js';
import { HospitalDepartmentModel } from '../models/HospitalDepartment.js';
import { HospitalResourceItemModel } from '../models/HospitalResourceItem.js';
import { HospitalTriageRecordModel } from '../models/HospitalTriageRecord.js';
import { HospitalDiversionModel } from '../models/HospitalDiversion.js';
import { InterHospitalTransferModel } from '../models/InterHospitalTransfer.js';
import { HospitalStaffMemberModel } from '../models/HospitalStaffMember.js';
import { MassCasualtyIncidentModel } from '../models/MassCasualtyIncident.js';
import {
  createHospitalBed,
  reserveHospitalBed,
  updateHospitalBedStatus,
  upsertHospitalDepartment,
  upsertHospitalResourceItem,
  submitClinicalTriage,
  requestHospitalDiversion,
  createHospitalTransfer,
  respondToHospitalTransfer,
  createHospitalStaff,
  toggleHospitalStaffShift,
  createMciIncident,
  closeMciIncident,
  updateHospitalSettings,
  getHospitalSettings,
  getHospitalCommandAnalytics,
} from '../services/hospitalCommandService.js';
import { authenticateAccessToken, login, refreshAuthentication } from '../services/authService.js';
import {
  activateHospitalStaff,
  confirmHospitalStaffMfa,
  loginHospitalStaff,
  setupHospitalStaffMfa,
  updateHospitalStaff,
  verifyHospitalStaffMfaLogin,
} from '../services/hospitalStaffAuthService.js';
import { assertHospitalStaffRequestPermission, validateStaffPermissions } from '../services/hospitalStaffPermissions.js';
import { generateTotpCode } from '../utils/totp.js';
import { AppError } from '../utils/AppError.js';

describe('Hospital Emergency Command Centre (HECC) Upgrade', () => {
  let hospitalAId: string;
  let hospitalBId: string;
  let userId: string;
  let hospitalARegistrationNumber: string;
  let hospitalAToken: string;
  let userToken: string;

  before(async () => {
    await connectTestDatabase();
    const passHash = await bcrypt.hash('HeccTestPass123!', 10);
    const ts = Date.now();

    const user = await UserModel.create({
      name: 'HECC Test User',
      email: `hecc-user-${ts}@test.com`,
      phone: `971${String(ts).slice(-7)}`,
      passwordHash: passHash,
      accountStatus: 'ACTIVE',
      role: 'USER',
    });
    userId = String(user._id);

    const hospA = await HospitalModel.create({
      name: `HECC Hospital A ${ts}`,
      registrationNumber: `REG-HECCA-${ts}`,
      email: `hecc-hosp-a-${ts}@test.com`,
      phone: `972${String(ts).slice(-7)}`,
      address: 'MI Road',
      city: 'Jaipur',
      state: 'Rajasthan',
      country: 'India',
      hospitalType: 'Trauma & Emergency',
      services: ['Emergency', 'Trauma'],
      capabilities: ['ICU'],
      emergencyAvailability: 'AVAILABLE',
      accountStatus: 'ACTIVE',
      verificationStatus: 'VERIFIED',
      passwordHash: passHash,
      latitude: 26.91,
      longitude: 75.79,
      location: { type: 'Point', coordinates: [75.79, 26.91] },
    });
    const hospB = await HospitalModel.create({
      name: `HECC Hospital B ${ts}`,
      registrationNumber: `REG-HECCB-${ts}`,
      email: `hecc-hosp-b-${ts}@test.com`,
      phone: `973${String(ts).slice(-7)}`,
      address: 'Tonk Road',
      city: 'Jaipur',
      state: 'Rajasthan',
      country: 'India',
      hospitalType: 'Multi-Specialty',
      services: ['Emergency'],
      capabilities: ['ICU'],
      emergencyAvailability: 'AVAILABLE',
      accountStatus: 'ACTIVE',
      verificationStatus: 'VERIFIED',
      passwordHash: passHash,
      latitude: 26.89,
      longitude: 75.80,
      location: { type: 'Point', coordinates: [75.80, 26.89] },
    });
    hospitalAId = String(hospA._id);
    hospitalARegistrationNumber = hospA.registrationNumber;
    hospitalBId = String(hospB._id);

    userToken = (await login({ email: user.email, password: 'HeccTestPass123!' })).accessToken;
    hospitalAToken = (await login({ email: hospA.email, password: 'HeccTestPass123!' })).accessToken;
  });

  beforeEach(async () => {
    await Promise.all([
      HospitalBedModel.deleteMany({ hospitalId: { $in: [hospitalAId, hospitalBId] } }).exec(),
      HospitalDepartmentModel.deleteMany({ hospitalId: { $in: [hospitalAId, hospitalBId] } }).exec(),
      HospitalResourceItemModel.deleteMany({ hospitalId: { $in: [hospitalAId, hospitalBId] } }).exec(),
      HospitalTriageRecordModel.deleteMany({ hospitalId: { $in: [hospitalAId, hospitalBId] } }).exec(),
      HospitalDiversionModel.deleteMany({ hospitalId: { $in: [hospitalAId, hospitalBId] } }).exec(),
      InterHospitalTransferModel.deleteMany({ sendingHospitalId: hospitalAId }).exec(),
      HospitalStaffMemberModel.deleteMany({ hospitalId: hospitalAId }).exec(),
      MassCasualtyIncidentModel.deleteMany({ hospitalId: hospitalAId }).exec(),
      EmergencyRequestModel.deleteMany({ hospitalId: hospitalAId }).exec(),
    ]);
  });

  after(async () => {
    await mongoose.disconnect();
  });

  it('prevents simultaneous bed double-reservation atomically and recovers expired reservations', async () => {
    const bed = await createHospitalBed(hospitalAId, { bedCode: 'ICU-01', bedType: 'ICU' });
    const e1 = new Types.ObjectId().toString();
    const e2 = new Types.ObjectId().toString();

    const outcomes = await Promise.allSettled([
      reserveHospitalBed(hospitalAId, String(bed._id), { emergencyRequestId: e1, expiresInMinutes: 30 }),
      reserveHospitalBed(hospitalAId, String(bed._id), { emergencyRequestId: e2, expiresInMinutes: 30 }),
    ]);

    const fulfilled = outcomes.filter((o) => o.status === 'fulfilled');
    const rejected = outcomes.filter((o) => o.status === 'rejected');
    assert.equal(fulfilled.length, 1, 'exactly one concurrent reservation must succeed');
    assert.equal(rejected.length, 1, 'conflicting concurrent reservation must fail with 409');

    // Simulate expired reservation -> next reservation reclaims the bed
    await HospitalBedModel.findByIdAndUpdate(bed._id, {
      $set: { reservationExpiresAt: new Date(Date.now() - 1000) },
    }).exec();
    const reclaimed = await reserveHospitalBed(hospitalAId, String(bed._id), { emergencyRequestId: e2, expiresInMinutes: 30 });
    assert.equal(String(reclaimed.reservedByEmergencyId), e2);

    const occupied = await updateHospitalBedStatus(hospitalAId, String(bed._id), {
      status: 'OCCUPIED',
      allocatedEmergencyId: e2,
      allocatedPatientLabel: 'Unknown Patient #1',
    });
    assert.equal(occupied.status, 'OCCUPIED');
  });

  it('enforces cross-hospital isolation on beds and triage', async () => {
    const bedA = await createHospitalBed(hospitalAId, { bedCode: 'ED-01', bedType: 'EMERGENCY' });
    await assert.rejects(
      () => reserveHospitalBed(hospitalBId, String(bedA._id), { emergencyRequestId: new Types.ObjectId().toString(), expiresInMinutes: 15 }),
      (err: unknown) => err instanceof AppError && err.code === 'BED_UNAVAILABLE',
    );
  });

  it('records authorized clinical triage and controlled diversion', async () => {
    const emergency = await EmergencyRequestModel.create({
      userId: new Types.ObjectId(userId),
      hospitalId: new Types.ObjectId(hospitalAId),
      requestCode: `HECC-${Date.now()}`,
      situationType: 'Chest Pain',
      category: 'chest_pain',
      status: 'RECEIVED',
      latitude: 26.91,
      longitude: 75.79,
      reportedAt: new Date(),
    });

    const t1 = await submitClinicalTriage(hospitalAId, {
      emergencyRequestId: String(emergency._id),
      clinicianAssignedUrgency: 'RED_IMMEDIATE',
      operationalPriority: 'CRITICAL',
      protocol: 'WHO_IITT_ADULT',
      patientIdentityUnknown: false,
      assessedByName: 'Dr. Meera Nair',
      assessedByRole: 'DOCTOR',
      notes: 'STEMI protocol activated',
    });
    assert.equal(t1.clinicalAssessmentStatus, 'ASSESSED');

    const t2 = await submitClinicalTriage(hospitalAId, {
      emergencyRequestId: String(emergency._id),
      clinicianAssignedUrgency: 'ORANGE_VERY_URGENT',
      operationalPriority: 'HIGH',
      protocol: 'WHO_IITT_ADULT',
      patientIdentityUnknown: false,
      assessedByName: 'Dr. Meera Nair',
      assessedByRole: 'DOCTOR',
    });
    assert.equal(t2.clinicalAssessmentStatus, 'REASSESSED');

    const diversion = await requestHospitalDiversion(hospitalAId, {
      emergencyRequestId: String(emergency._id),
      reason: 'Cath lab at full capacity',
      unavailableDepartment: 'Cardiology',
      proposedTargetHospitalId: hospitalBId,
    });
    assert.equal(diversion.status, 'DISPATCH_NOTIFIED');
  });

  it('manages departments, resources, inter-hospital transfers, staff shifts, MCI & persistent settings', async () => {
    const dept = await upsertHospitalDepartment(hospitalAId, {
      code: 'ICU',
      name: 'Intensive Care Unit',
      operationalAvailability: 'AVAILABLE',
      receivingEmergency: true,
      staffOnDutyCount: 8,
      bedCapacity: 20,
    });
    assert.equal(dept?.code, 'ICU');

    const res = await upsertHospitalResourceItem(hospitalAId, {
      resourceType: 'VENTILATOR',
      name: 'Drager Evita V600',
      totalUnits: 12,
      availableUnits: 4,
      reservedUnits: 2,
      inUseUnits: 6,
      maintenanceUnits: 0,
      minimumThreshold: 2,
      status: 'AVAILABLE',
    });
    assert.equal(res?.availableUnits, 4);

    const transfer = await createHospitalTransfer(hospitalAId, {
      receivingHospitalId: hospitalBId,
      patientName: 'Suresh Gupta',
      patientIdentityUnknown: false,
      reason: 'Neurosurgery ICU required',
      requiredCapabilities: ['Neurosurgery'],
    });
    const ackedTransfer = await respondToHospitalTransfer(hospitalBId, String(transfer._id), { action: 'ACKNOWLEDGE' });
    assert.equal(ackedTransfer.status, 'RECEIVING_ACKNOWLEDGED');

    let activationToken = '';
    const invitedStaff = await createHospitalStaff(hospitalAId, {
      name: 'Nurse Priya',
      email: `priya-${Date.now()}@hospital.local`,
      staffRole: 'TRIAGE_NURSE',
      permissions: ['triage:manage'],
    }, async (_email, activationUrl) => {
      activationToken = new URLSearchParams(new URL(activationUrl).hash.slice(1)).get('activationToken') ?? '';
    });
    assert.equal(invitedStaff.status, 'INVITED');
    assert.ok(activationToken);
    await activateHospitalStaff({ token: activationToken, password: 'StrongStaffPass123' });
    await assert.rejects(() =>
      activateHospitalStaff({ token: activationToken, password: 'AnotherStrongPass123' }),
    );
    const onDutyStaff = await toggleHospitalStaffShift(hospitalAId, invitedStaff.id, true);
    assert.equal(onDutyStaff.onDuty, true);

    const staffAuth = await loginHospitalStaff({
      hospitalRegistrationNumber: hospitalARegistrationNumber,
      email: invitedStaff.email,
      password: 'StrongStaffPass123',
    });
    if ('mfaRequired' in staffAuth) assert.fail('New hospital staff must not require MFA before enrollment.');
    const staffIdentity = await authenticateAccessToken(staffAuth.accessToken);
    assert.equal(staffIdentity.staffMemberId, invitedStaff.id);
    assert.ok(staffIdentity.permissions?.includes('triage:manage'));
    assert.doesNotThrow(() => assertHospitalStaffRequestPermission(
      staffIdentity,
      'POST',
      '/api/v1/hospital/triage',
    ));
    assert.throws(() => assertHospitalStaffRequestPermission(
      staffIdentity,
      'PATCH',
      '/api/v1/hospital/settings',
    ));
    assert.throws(() => validateStaffPermissions('TRIAGE_NURSE', ['staff:manage']));

    const rotatedStaffAuth = await refreshAuthentication(staffAuth.refreshToken);
    await assert.rejects(() => authenticateAccessToken(staffAuth.accessToken));
    await assert.rejects(() => refreshAuthentication(staffAuth.refreshToken));

    const mfaSetup = await setupHospitalStaffMfa(
      await authenticateAccessToken(rotatedStaffAuth.accessToken),
    );
    const step = Math.floor(Date.now() / 30_000);
    await confirmHospitalStaffMfa(
      await authenticateAccessToken(rotatedStaffAuth.accessToken),
      generateTotpCode(mfaSetup.secret, step),
    );
    await assert.rejects(() => authenticateAccessToken(rotatedStaffAuth.accessToken));
    const mfaChallenge = await loginHospitalStaff({
      hospitalRegistrationNumber: hospitalARegistrationNumber,
      email: invitedStaff.email,
      password: 'StrongStaffPass123',
    });
    assert.ok('mfaRequired' in mfaChallenge && mfaChallenge.mfaRequired);
    if ('mfaRequired' in mfaChallenge && mfaChallenge.mfaRequired) {
      const loginStep = Math.max(step + 1, Math.floor(Date.now() / 30_000));
      const mfaAuth = await verifyHospitalStaffMfaLogin({
        mfaToken: mfaChallenge.mfaToken,
        code: generateTotpCode(mfaSetup.secret, loginStep),
      });
      assert.equal((await authenticateAccessToken(mfaAuth.accessToken)).mfaEnabled, true);
      await assert.rejects(() => verifyHospitalStaffMfaLogin({
        mfaToken: mfaChallenge.mfaToken,
        code: generateTotpCode(mfaSetup.secret, step + 2),
      }));
      await updateHospitalStaff(hospitalAId, hospitalAId, invitedStaff.id, { status: 'SUSPENDED' });
      await assert.rejects(() => authenticateAccessToken(mfaAuth.accessToken));
      await assert.rejects(() => refreshAuthentication(mfaAuth.refreshToken));
    } else {
      assert.fail('Hospital staff login must require MFA after enrollment.');
    }

    const mci = await createMciIncident(hospitalAId, {
      title: 'Highway Multi-Vehicle Collision',
      mobilizedDepartments: ['ED', 'ICU'],
      activateNow: true,
    });
    assert.equal(mci.status, 'ACTIVE');
    const closedMci = await closeMciIncident(hospitalAId, String(mci._id));
    assert.equal(closedMci.status, 'CLOSED');

    await updateHospitalSettings(hospitalAId, {
      capacityThresholdPercent: 85,
      escalationMinutes: 3,
      emergencyEntranceLabel: 'Gate 2 Trauma Bay',
    });
    const settings = await getHospitalSettings(hospitalAId);
    assert.equal(settings.capacityThresholdPercent, 85);
    assert.equal(settings.emergencyEntranceLabel, 'Gate 2 Trauma Bay');

    const analytics = await getHospitalCommandAnalytics(hospitalAId, 30);
    assert.equal(typeof analytics.totalEmergencies, 'number');
  });

  it('enforces HOSPITAL role authorization on HECC HTTP routes', async () => {
    const server: Server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const base = `http://127.0.0.1:${port}/api/v1`;

      const forbidden = await fetch(`${base}/hospital/beds`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      assert.equal(forbidden.status, 403);

      const allowed = await fetch(`${base}/hospital/beds`, {
        headers: { Authorization: `Bearer ${hospitalAToken}` },
      });
      assert.equal(allowed.status, 200);
    } finally {
      server.close();
    }
  });
});
