import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose, { Types } from 'mongoose';
import bcrypt from 'bcrypt';
import { connectTestDatabase } from '../config/testDatabase.js';
import { app } from '../app.js';
import { HospitalModel } from '../models/Hospital.js';
import { UserModel } from '../models/User.js';
import { BED_TYPES, HospitalBedModel, HospitalBedCounterModel } from '../models/HospitalBed.js';
import {
  createHospitalBed,
  bulkCreateHospitalBeds,
  resolveHospitalBedByQr,
  regenerateBedQr,
  revokeBedQr,
  reserveHospitalBed,
  allocateHospitalBed,
  transferHospitalBedPatient,
  releaseHospitalBed,
  updateHospitalBedStatus,
  retireHospitalBed,
  listHospitalBeds,
  getHospitalBedSummary,
} from '../services/hospitalBedService.js';
import { login } from '../services/authService.js';
import { AppError } from '../utils/AppError.js';

describe('Hospital Individual Bed Management & QR Identification System', () => {
  let hospitalAId: string;
  let hospitalBId: string;
  let hospitalAToken: string;
  let userToken: string;

  before(async () => {
    await connectTestDatabase();
    const passHash = await bcrypt.hash('BedTestPass123!', 10);
    const ts = Date.now();

    const user = await UserModel.create({
      name: 'Bed Test Citizen',
      email: `bed-user-${ts}@test.com`,
      phone: `961${String(ts).slice(-7)}`,
      passwordHash: passHash,
      accountStatus: 'ACTIVE',
      role: 'USER',
    });

    const hospA = await HospitalModel.create({
      name: `Bed Test Hospital A ${ts}`,
      registrationNumber: `REG-BEDA-${ts}`,
      email: `bed-hosp-a-${ts}@test.com`,
      phone: `962${String(ts).slice(-7)}`,
      address: 'MI Road',
      city: 'Jaipur',
      state: 'Rajasthan',
      country: 'India',
      hospitalType: 'Trauma & Emergency',
      services: ['Emergency'],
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
      name: `Bed Test Hospital B ${ts}`,
      registrationNumber: `REG-BEDB-${ts}`,
      email: `bed-hosp-b-${ts}@test.com`,
      phone: `963${String(ts).slice(-7)}`,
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
    hospitalBId = String(hospB._id);
    userToken = (await login({ email: user.email, password: 'BedTestPass123!' })).accessToken;
    hospitalAToken = (await login({ email: hospA.email, password: 'BedTestPass123!' })).accessToken;
  });

  beforeEach(async () => {
    await Promise.all([
      HospitalBedModel.deleteMany({ hospitalId: { $in: [hospitalAId, hospitalBId] } }).exec(),
      HospitalBedCounterModel.deleteMany({ hospitalId: { $in: [hospitalAId, hospitalBId] } }).exec(),
    ]);
  });

  after(async () => {
    await mongoose.disconnect();
  });

  it('auto-generates unique bed IDs and QR codes under concurrent bed creation', async () => {
    const created = await Promise.all(
      Array.from({ length: 10 }, () =>
        createHospitalBed(hospitalAId, {
          bedType: 'ICU',
          oxygenSupport: true,
          ventilatorCompatible: true,
          floor: '2',
          ward: 'Surgical ICU',
        }),
      ),
    );

    const codes = new Set(created.map((b) => b.bedCode));
    const uids = new Set(created.map((b) => b.bedUid));
    const qrTokens = new Set(created.map((b) => b.qrToken));
    assert.equal(codes.size, 10);
    assert.equal(uids.size, 10);
    assert.equal(qrTokens.size, 10);
    assert.ok(created.every((b) => b.bedCode.startsWith('RSQ-')));
    assert.ok(created.every((b) => b.qrStatus === 'ACTIVE'));
  });

  it('uses a distinct generated bed-code prefix for every category', async () => {
    const beds = await Promise.all(
      BED_TYPES.map((bedType) => createHospitalBed(hospitalAId, { bedType })),
    );
    const categoryPrefixes = beds.map((bed) => bed.bedCode.split('-')[2]);

    assert.equal(new Set(categoryPrefixes).size, BED_TYPES.length);
    assert.ok(beds.every((bed) => /^RSQ-[A-Z0-9]+-[A-Z0-9]+-\d{3,}$/.test(bed.bedCode)));
  });

  it('supports bulk bed creation and never reuses retired identifiers', async () => {
    const bulk = await bulkCreateHospitalBeds(hospitalAId, {
      bedType: 'GENERAL_WARD',
      count: 3,
      floor: '1',
      ward: 'Ward A',
    });
    assert.equal(bulk.count, 3);
    const firstBed = bulk.items[0];
    assert.ok(firstBed);
    const retired = await retireHospitalBed(hospitalAId, String(firstBed._id), 'Frame damaged');
    assert.equal(retired.isRetired, true);

    const nextBed = await createHospitalBed(hospitalAId, { bedType: 'GENERAL_WARD' });
    assert.notEqual(nextBed.bedCode, firstBed.bedCode);
    assert.notEqual(nextBed.bedUid, firstBed.bedUid);
  });

  it('generates category-prefixed IDs for bulk beds and continues the same category sequence', async () => {
    const bulk = await bulkCreateHospitalBeds(hospitalAId, {
      bedType: 'PRIVATE_ROOM',
      count: 2,
    });
    const single = await createHospitalBed(hospitalAId, { bedType: 'PRIVATE_ROOM' });
    const codes = [...bulk.items.map((bed) => bed.bedCode), single.bedCode];

    assert.ok(codes.every((code) => /-PRM-\d{3,}$/.test(code)));
    assert.equal(new Set(codes).size, 3);
    assert.deepEqual(codes.map((code) => Number(code.slice(code.lastIndexOf('-') + 1))), [1, 2, 3]);
  });

  it('validates QR codes, enforces cross-hospital isolation, and handles revocation/regeneration', async () => {
    const bedA = await createHospitalBed(hospitalAId, { bedType: 'EMERGENCY' });
    const resolved = await resolveHospitalBedByQr(hospitalAId, bedA.qrToken);
    assert.equal(String(resolved._id), String(bedA._id));
    assert.equal(resolved.status, 'AVAILABLE');

    await assert.rejects(
      () => resolveHospitalBedByQr(hospitalBId, bedA.qrToken),
      (err: unknown) => err instanceof AppError && err.code === 'FORBIDDEN',
    );

    await assert.rejects(
      () => resolveHospitalBedByQr(hospitalAId, 'rsq_bed_nonexistent_token'),
      (err: unknown) => err instanceof AppError && err.code === 'INVALID_QR',
    );

    const oldToken = bedA.qrToken;
    await revokeBedQr(hospitalAId, String(bedA._id), 'Sticker damaged');
    await assert.rejects(
      () => resolveHospitalBedByQr(hospitalAId, oldToken),
      (err: unknown) => err instanceof AppError && err.code === 'QR_REVOKED',
    );

    const regenerated = await regenerateBedQr(hospitalAId, String(bedA._id), 'New sticker printed');
    assert.ok(regenerated);
    assert.notEqual(regenerated.qrToken, oldToken);
    assert.equal(regenerated.qrVersion, 2);
    assert.equal(regenerated.qrStatus, 'ACTIVE');
  });

  it('prevents concurrent double patient allocation and preserves occupied beds when reservation timestamp is past', async () => {
    const bed = await createHospitalBed(hospitalAId, { bedType: 'ICU' });
    const outcomes = await Promise.allSettled([
      allocateHospitalBed(hospitalAId, String(bed._id), { patientLabel: 'Patient 1', temporaryPatientId: 'TMP-01' }),
      allocateHospitalBed(hospitalAId, String(bed._id), { patientLabel: 'Patient 2', temporaryPatientId: 'TMP-02' }),
    ]);

    assert.equal(outcomes.filter((o) => o.status === 'fulfilled').length, 1);
    assert.equal(outcomes.filter((o) => o.status === 'rejected').length, 1);

    // Even if reservationExpiresAt is in the past, an OCCUPIED bed must NEVER be auto-released
    await HospitalBedModel.findByIdAndUpdate(bed._id, {
      $set: { reservationExpiresAt: new Date(Date.now() - 60_000) },
    }).exec();
    const afterListing = await listHospitalBeds(hospitalAId);
    assert.equal(afterListing.items[0]?.status, 'OCCUPIED');
  });

  it('enforces valid status transitions, atomic patient transfer, retirement guards, and capacity sync', async () => {
    const bed1 = await createHospitalBed(hospitalAId, { bedType: 'ICU', oxygenSupport: true });
    const bed2 = await createHospitalBed(hospitalAId, { bedType: 'HDU', oxygenSupport: true });

    await reserveHospitalBed(hospitalAId, String(bed1._id), {
      emergencyRequestId: new Types.ObjectId().toString(),
      expiresInMinutes: 20,
    });
    await allocateHospitalBed(hospitalAId, String(bed1._id), {
      patientLabel: 'Unknown Trauma Patient',
      temporaryPatientId: 'TMP-99',
    });

    // Cannot retire an occupied bed
    await assert.rejects(
      () => retireHospitalBed(hospitalAId, String(bed1._id), 'Attempt retire'),
      (err: unknown) => err instanceof AppError && err.code === 'BED_ACTIVE_ALLOCATION',
    );

    // Invalid direct transition OCCUPIED -> AVAILABLE must be rejected
    await assert.rejects(
      () => updateHospitalBedStatus(hospitalAId, String(bed1._id), { status: 'AVAILABLE' }),
      (err: unknown) => err instanceof AppError && err.code === 'INVALID_BED_TRANSITION',
    );

    // Transfer patient from bed1 -> bed2
    const transfer = await transferHospitalBedPatient(hospitalAId, String(bed1._id), {
      targetBedId: String(bed2._id),
      reason: 'Stepping down to HDU',
    });
    assert.equal(transfer.sourceBed?.status, 'CLEANING');
    assert.equal(transfer.targetBed.status, 'OCCUPIED');
    assert.equal(transfer.targetBed.allocatedPatientLabel, 'Unknown Trauma Patient');

    // Cleaning -> Available on bed1
    const cleaned = await updateHospitalBedStatus(hospitalAId, String(bed1._id), {
      status: 'AVAILABLE',
      reason: 'Sanitized',
    });
    assert.equal(cleaned.status, 'AVAILABLE');

    // Release bed2 -> CLEANING -> AVAILABLE
    const released = await releaseHospitalBed(hospitalAId, String(bed2._id), { nextStatus: 'CLEANING' });
    assert.equal(released.status, 'CLEANING');

    const summary = await getHospitalBedSummary(hospitalAId);
    assert.equal(summary.total, 2);
    assert.equal(summary.available, 1);
    assert.equal(summary.cleaning, 1);

    const hosp = await HospitalModel.findById(hospitalAId).lean().exec();
    const rs = hosp?.resourceSummary as unknown as Map<string, number> | Record<string, number>;
    const availBeds = rs instanceof Map ? rs.get('available_beds') : rs?.available_beds;
    assert.equal(availBeds, 1);
  });

  it('rejects unauthorized user access to hospital bed & QR HTTP routes', async () => {
    const server: Server = app.listen(0);
    const { port } = server.address() as AddressInfo;
    try {
      const forbiddenRes = await fetch(`http://127.0.0.1:${port}/api/v1/hospital/beds`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      assert.equal(forbiddenRes.status, 403);

      const okRes = await fetch(`http://127.0.0.1:${port}/api/v1/hospital/beds/summary`, {
        headers: { Authorization: `Bearer ${hospitalAToken}` },
      });
      assert.equal(okRes.status, 200);
    } finally {
      server.close();
    }
  });
});
