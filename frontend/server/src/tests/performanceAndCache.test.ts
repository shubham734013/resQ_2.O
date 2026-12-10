import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { Types } from 'mongoose';
import bcrypt from 'bcrypt';
import { connectTestDatabase } from '../config/testDatabase.js';
import { UserModel } from '../models/User.js';
import { HospitalModel } from '../models/Hospital.js';
import { AmbulanceModel } from '../models/Ambulance.js';
import { AmbulanceDriverModel } from '../models/AmbulanceDriver.js';
import { EmergencyRequestModel } from '../models/EmergencyRequest.js';
import { DispatchJobModel } from '../models/DispatchJob.js';
import { TripModel } from '../models/Trip.js';
import { HospitalCoordinationNotificationModel } from '../models/HospitalCoordinationNotification.js';
import { listUserEmergencyRequests } from '../services/emergencyService.js';
import { listDriverDispatchOffers, listDispatchJobs } from '../services/dispatchService.js';
import { reconcileHospitalCoordination } from '../services/hospitalCoordinationService.js';
import { getUserPreferences, updateUserPreferences } from '../services/userModulesService.js';
import { ensurePerformanceIndexes } from '../scripts/ensurePerformanceIndexes.js';
import { appCache } from '../utils/ttlCache.js';

describe('Database performance, N+1 elimination, indexes & TTL cache', () => {
  let userAId: string;
  let userBId: string;
  let hospitalId: string;
  let driverId: string;
  let ambulanceId: string;

  before(async () => {
    await connectTestDatabase();
    await ensurePerformanceIndexes();
    const passHash = await bcrypt.hash('PerfTestPass123!', 10);
    const ts = Date.now();

    const userA = await UserModel.create({
      name: 'Perf User A',
      email: `perf-a-${ts}@test.com`,
      phone: `991${String(ts).slice(-7)}`,
      passwordHash: passHash,
      accountStatus: 'ACTIVE',
      role: 'USER',
    });
    const userB = await UserModel.create({
      name: 'Perf User B',
      email: `perf-b-${ts}@test.com`,
      phone: `992${String(ts).slice(-7)}`,
      passwordHash: passHash,
      accountStatus: 'ACTIVE',
      role: 'USER',
    });
    userAId = String(userA._id);
    userBId = String(userB._id);

    const hospital = await HospitalModel.create({
      name: `Perf Hospital ${ts}`,
      registrationNumber: `REG-PERF-${ts}`,
      email: `perf-hosp-${ts}@test.com`,
      phone: `993${String(ts).slice(-7)}`,
      address: 'JLN Marg',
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
      latitude: 26.90,
      longitude: 75.80,
      location: { type: 'Point', coordinates: [75.80, 26.90] },
    });
    hospitalId = String(hospital._id);

    const ambulance = await AmbulanceModel.create({
      registrationNumber: `PERF-AMB-${ts}`,
      vehicleNumber: `RJ14-PF-${String(ts).slice(-4)}`,
      ambulanceType: 'ALS',
      capabilities: ['OXYGEN'],
      currentStatus: 'AVAILABLE',
      verificationStatus: 'VERIFIED',
      accountStatus: 'ACTIVE',
    });
    ambulanceId = String(ambulance._id);

    const driver = await AmbulanceDriverModel.create({
      fullName: 'Perf Driver',
      email: `perf-drv-${ts}@test.com`,
      phone: `994${String(ts).slice(-7)}`,
      passwordHash: passHash,
      licenseNumber: `DL-PERF-${ts}`,
      licenseVerificationStatus: 'VERIFIED',
      accountStatus: 'ACTIVE',
      assignedAmbulanceId: ambulance._id,
      availabilityStatus: 'ONLINE',
    });
    driverId = String(driver._id);
  });

  beforeEach(async () => {
    appCache.clear();
    await Promise.all([
      EmergencyRequestModel.deleteMany({ userId: userAId }).exec(),
      DispatchJobModel.deleteMany({ userId: userAId }).exec(),
      TripModel.deleteMany({ destinationHospitalId: hospitalId }).exec(),
      HospitalCoordinationNotificationModel.deleteMany({ hospitalId }).exec(),
    ]);
  });

  after(async () => {
    await mongoose.disconnect();
  });

  it('batches listUserEmergencyRequests, listDriverDispatchOffers, listDispatchJobs & reconcileHospitalCoordination in O(1) queries', async () => {
    const N = 15;
    const now = new Date();
    const deadline = new Date(now.getTime() + 120_000);

    for (let i = 0; i < N; i += 1) {
      const req = await EmergencyRequestModel.create({
        userId: new Types.ObjectId(userAId),
        hospitalId: new Types.ObjectId(hospitalId),
        requestCode: `PERF-${Date.now()}-${i}`,
        situationType: 'Accident / Injury',
        category: 'accident_injury',
        status: 'AMBULANCE_COORDINATION',
        latitude: 26.91,
        longitude: 75.79,
        reportedAt: new Date(now.getTime() - i * 1000),
      });
      await DispatchJobModel.create({
        emergencyRequestId: req._id,
        hospitalId: new Types.ObjectId(hospitalId),
        userId: new Types.ObjectId(userAId),
        category: 'accident_injury',
        pickupLatitude: 26.91,
        pickupLongitude: 75.79,
        status: 'OFFERED',
        currentDriverId: new Types.ObjectId(driverId),
        currentAmbulanceId: new Types.ObjectId(ambulanceId),
        currentAttemptId: `att-${i}`,
        deadlineAt: deadline,
        attempts: [{
          attemptId: `att-${i}`,
          generation: 1,
          attemptNumber: 1,
          providerId: new Types.ObjectId(hospitalId),
          ambulanceId: new Types.ObjectId(ambulanceId),
          driverId: new Types.ObjectId(driverId),
          status: 'OFFERED',
          offeredAt: now,
          deadlineAt: deadline,
          routeSource: 'STRAIGHT_LINE_FALLBACK',
          routeDistanceMeters: 1200,
        }],
      });
      await TripModel.create({
        emergencyRequestId: req._id,
        ambulanceId: new Types.ObjectId(ambulanceId),
        driverId: new Types.ObjectId(driverId),
        destinationHospitalId: new Types.ObjectId(hospitalId),
        status: 'ACCEPTED',
        statusHistory: [{ status: 'ACCEPTED', changedAt: now, actorRole: 'AMBULANCE_DRIVER' }],
      });
    }

    let queryCount = 0;
    const origFind = mongoose.Query.prototype.exec;
    mongoose.Query.prototype.exec = function (...args: unknown[]) {
      queryCount += 1;
      return origFind.apply(this, args as []);
    };

    try {
      queryCount = 0;
      const userEmergencies = await listUserEmergencyRequests(userAId, { page: 1, limit: 20, sortOrder: 'desc' });
      assert.equal(userEmergencies.items.length, N);
      assert.ok(queryCount <= 5, `listUserEmergencyRequests used ${queryCount} queries for ${N} items (expected <= 5)`);

      queryCount = 0;
      const offers = await listDriverDispatchOffers(driverId);
      assert.equal(offers.length, N);
      assert.ok(queryCount <= 5, `listDriverDispatchOffers used ${queryCount} queries for ${N} offers (expected <= 5)`);

      queryCount = 0;
      const jobs = await listDispatchJobs({ limit: 20 });
      assert.ok(jobs.length >= N);
      assert.ok(queryCount <= 3, `listDispatchJobs used ${queryCount} queries for ${N} jobs (expected <= 3)`);

      queryCount = 0;
      await reconcileHospitalCoordination(hospitalId);
      const firstReconcileCount = queryCount;
      // Second reconcile with all notifications already present should take <= 4 queries (0 per-item inserts)
      queryCount = 0;
      await reconcileHospitalCoordination(hospitalId);
      assert.ok(queryCount <= 4, `reconcileHospitalCoordination idempotent pass used ${queryCount} queries (first=${firstReconcileCount})`);
    } finally {
      mongoose.Query.prototype.exec = origFind;
    }
  });

  it('uses IXSCAN via composite indexes for EmergencyRequest and Hospital queries', async () => {
    const emergencyPlan = await EmergencyRequestModel.find({
      userId: new Types.ObjectId(userAId),
      status: 'AMBULANCE_COORDINATION',
    })
      .sort({ reportedAt: -1, _id: 1 })
      .explain('executionStats') as unknown as {
      queryPlanner?: { winningPlan?: { stage?: string; inputStage?: { stage?: string; indexName?: string } } };
    };
    const winning = emergencyPlan.queryPlanner?.winningPlan;
    const stageStr = JSON.stringify(winning);
    assert.ok(stageStr.includes('IXSCAN'), `Expected IXSCAN in EmergencyRequest plan, got: ${stageStr}`);

    const hospitalPlan = await HospitalModel.find({
      accountStatus: 'ACTIVE',
      verificationStatus: 'VERIFIED',
      emergencyAvailability: { $in: ['AVAILABLE', 'LIMITED'] },
    }).explain('executionStats') as unknown as {
      queryPlanner?: { winningPlan?: Record<string, unknown> };
    };
    const hospStageStr = JSON.stringify(hospitalPlan.queryPlanner?.winningPlan);
    assert.ok(hospStageStr.includes('IXSCAN'), `Expected IXSCAN in Hospital plan, got: ${hospStageStr}`);
  });

  it('caches user preferences per userId, invalidates on write, and prevents cross-user leakage', async () => {
    await updateUserPreferences(userAId, { language: 'hi', highContrast: true });
    await updateUserPreferences(userBId, { language: 'en', highContrast: false });

    const prefsA1 = await getUserPreferences(userAId);
    const prefsB1 = await getUserPreferences(userBId);
    assert.equal(prefsA1.language, 'hi');
    assert.equal(prefsB1.language, 'en');

    // Second read should hit cache (0 DB queries)
    let dbQueries = 0;
    const origExec = mongoose.Query.prototype.exec;
    mongoose.Query.prototype.exec = function (...args: unknown[]) {
      dbQueries += 1;
      return origExec.apply(this, args as []);
    };
    try {
      const prefsACached = await getUserPreferences(userAId);
      assert.equal(prefsACached.language, 'hi');
      assert.equal(dbQueries, 0, 'cached preferences read must make 0 DB queries');
    } finally {
      mongoose.Query.prototype.exec = origExec;
    }

    // Write invalidates only userA
    await updateUserPreferences(userAId, { language: 'en' });
    const prefsAAfter = await getUserPreferences(userAId);
    assert.equal(prefsAAfter.language, 'en');
    assert.equal((await getUserPreferences(userBId)).language, 'en');
  });
});
