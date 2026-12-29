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
import { AmbulanceModel } from '../models/Ambulance.js';
import { AmbulanceDriverModel } from '../models/AmbulanceDriver.js';
import { TripModel } from '../models/Trip.js';
import { EmergencyRequestModel } from '../models/EmergencyRequest.js';
import { VehicleInspectionModel } from '../models/VehicleInspection.js';
import { DriverIncidentModel } from '../models/DriverIncident.js';
import { DriverShiftModel } from '../models/DriverShift.js';
import { DriverDocumentModel } from '../models/DriverDocument.js';
import { AmbulanceMaintenanceLogModel } from '../models/AmbulanceMaintenanceLog.js';
import {
  toggleDriverBreak,
  updateDriverVehicleReadiness,
  submitVehicleInspection,
  reportDriverIncident,
  acknowledgeDriverIncident,
  resolveDriverIncident,
  submitDriverDocument,
  listDriverDocuments,
  createAmbulanceLog,
  getDriverAnalytics,
  hospitalAcknowledgeIncomingTrip,
  hospitalConfirmTripHandover,
} from '../services/driverOperationsService.js';
import {
  patientPickedUp,
  completeTrip,
  handleTripException,
  allowedTripTransitions,
} from '../services/ambulanceOperationsService.js';
import { login } from '../services/authService.js';
import { AppError } from '../utils/AppError.js';

describe('Advanced Ambulance Driver Module Upgrade', () => {
  let driverId: string;
  let ambulanceId: string;
  let hospitalId: string;
  let userId: string;
  let driverToken: string;
  let userToken: string;
  let adminToken: string;

  before(async () => {
    await connectTestDatabase();
    const passHash = await bcrypt.hash('UpgradeTestPass123!', 10);
    const ts = Date.now();

    const user = await UserModel.create({
      name: 'Upgrade Test Patient',
      email: `upgrade-user-${ts}@test.com`,
      phone: `98${String(ts).slice(-8)}`,
      passwordHash: passHash,
      accountStatus: 'ACTIVE',
      role: 'USER',
    });
    userId = String(user._id);

    const admin = await UserModel.create({
      name: 'Upgrade Test Admin',
      email: `upgrade-admin-${ts}@test.com`,
      phone: `97${String(ts).slice(-8)}`,
      passwordHash: passHash,
      accountStatus: 'ACTIVE',
      role: 'ADMIN',
    });

    const hospital = await HospitalModel.create({
      name: `Upgrade Test Hospital ${ts}`,
      registrationNumber: `REG-UPG-${ts}`,
      email: `upgrade-hosp-${ts}@test.com`,
      phone: `96${String(ts).slice(-8)}`,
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
      latitude: 26.9124,
      longitude: 75.7873,
      location: { type: 'Point', coordinates: [75.7873, 26.9124] },
    });
    hospitalId = String(hospital._id);

    const ambulance = await AmbulanceModel.create({
      registrationNumber: `AMB-REG-${ts}`,
      vehicleNumber: `RJ14-UP-${String(ts).slice(-4)}`,
      ambulanceType: 'ALS',
      capabilities: ['OXYGEN', 'VENTILATOR'],
      currentStatus: 'AVAILABLE',
      currentLatitude: 26.895,
      currentLongitude: 75.802,
      location: { type: 'Point', coordinates: [75.802, 26.895] },
      locationUpdatedAt: new Date(),
      verificationStatus: 'VERIFIED',
      accountStatus: 'ACTIVE',
    });
    ambulanceId = String(ambulance._id);

    const driver = await AmbulanceDriverModel.create({
      fullName: 'Upgrade Test Driver',
      email: `upgrade-drv-${ts}@test.com`,
      phone: `95${String(ts).slice(-8)}`,
      passwordHash: passHash,
      licenseNumber: `DL-UPG-${ts}`,
      licenseVerificationStatus: 'VERIFIED',
      accountStatus: 'ACTIVE',
      assignedAmbulanceId: ambulance._id,
      availabilityStatus: 'ONLINE',
      isOnDuty: true,
    });
    driverId = String(driver._id);

    userToken = (await login({ email: user.email, password: 'UpgradeTestPass123!' })).accessToken;
    driverToken = (await login({ email: driver.email, password: 'UpgradeTestPass123!' })).accessToken;
    adminToken = (await login({ email: admin.email, password: 'UpgradeTestPass123!' })).accessToken;
  });

  beforeEach(async () => {
    await Promise.all([
      VehicleInspectionModel.deleteMany({ driverId }).exec(),
      DriverIncidentModel.deleteMany({ driverId }).exec(),
      DriverShiftModel.deleteMany({ driverId }).exec(),
      DriverDocumentModel.deleteMany({ driverId }).exec(),
      AmbulanceMaintenanceLogModel.deleteMany({ ambulanceId }).exec(),
      TripModel.deleteMany({ driverId }).exec(),
      EmergencyRequestModel.deleteMany({ userId }).exec(),
    ]);
    await AmbulanceModel.findByIdAndUpdate(ambulanceId, {
      $set: { currentStatus: 'AVAILABLE', lastInspectionPassed: true },
    }).exec();
    await AmbulanceDriverModel.findByIdAndUpdate(driverId, {
      $set: { availabilityStatus: 'ONLINE', isOnDuty: true },
    }).exec();
  });

  after(async () => {
    await mongoose.disconnect();
  });

  it('validates enhanced trip transition state machine including turnover & exception states', () => {
    assert.ok(allowedTripTransitions.DISPATCH_OFFERED?.includes('ACCEPTED'));
    assert.ok(allowedTripTransitions.AT_PICKUP?.includes('PICKUP_VERIFICATION'));
    assert.ok(allowedTripTransitions.AT_HOSPITAL?.includes('HANDOVER_PENDING'));
    assert.ok(allowedTripTransitions.HANDOVER_PENDING?.includes('HANDOVER_CONFIRMED'));
    assert.ok(allowedTripTransitions.HANDOVER_CONFIRMED?.includes('COMPLETED'));
    assert.equal(allowedTripTransitions.COMPLETED?.length, 0);
  });

  it('blocks dispatch and marks ambulance MAINTENANCE when a safety-critical inspection item fails', async () => {
    const failed = await submitVehicleInspection(driverId, {
      inspectionType: 'PRE_DUTY',
      items: [
        { key: 'tyresAndBrakes', label: 'Tyres and brakes', passed: false, safetyCritical: true, notes: 'Brake pad worn' },
        { key: 'fuelAvailability', label: 'Fuel', passed: true, safetyCritical: true },
      ],
      fuelLevelPercent: 80,
      issueSummary: 'Brake pad worn',
      photoUrls: [],
    });
    assert.equal(failed.blocksDispatch, true);

    const amb = await AmbulanceModel.findById(ambulanceId).lean().exec();
    assert.equal(amb?.currentStatus, 'MAINTENANCE');
    assert.equal(amb?.lastInspectionPassed, false);

    await assert.rejects(
      () => updateDriverVehicleReadiness(driverId, { status: 'AVAILABLE' }),
      (err: unknown) => err instanceof AppError && err.code === 'INSPECTION_DEFECT_BLOCKING',
    );
  });

  it('manages break state transitions and vehicle readiness states', async () => {
    await DriverShiftModel.create({
      driverId: new Types.ObjectId(driverId),
      ambulanceId: new Types.ObjectId(ambulanceId),
      startedAt: new Date(Date.now() - 3600_000),
      status: 'ACTIVE',
      availabilityHistory: [],
    });

    const onBreak = await toggleDriverBreak(driverId, { onBreak: true, reason: 'Meal break' });
    assert.equal(onBreak.availabilityStatus, 'ON_BREAK');
    assert.equal(onBreak.ambulanceStatus, 'ON_BREAK');

    const resumed = await toggleDriverBreak(driverId, { onBreak: false });
    assert.equal(resumed.availabilityStatus, 'ONLINE');
    assert.equal(resumed.ambulanceStatus, 'AVAILABLE');

    const cleaning = await updateDriverVehicleReadiness(driverId, { status: 'CLEANING', reason: 'Post-trip sanitization' });
    assert.equal(cleaning.ambulanceStatus, 'CLEANING');
  });

  it('records driver SOS breakdown, escalates, and supports admin acknowledgment & resolution', async () => {
    const incident = await reportDriverIncident(driverId, {
      category: 'VEHICLE_BREAKDOWN',
      severity: 'CRITICAL',
      description: 'Engine overheating on Tonk Road',
      latitude: 26.88,
      longitude: 75.80,
      requestReassignment: true,
    });
    assert.equal(incident.status, 'OPEN');
    assert.equal(incident.reassignmentRequested, true);

    const acked = await acknowledgeDriverIncident(String(incident._id), userId);
    assert.equal(acked.status, 'ACKNOWLEDGED');

    const resolved = await resolveDriverIncident(String(incident._id), userId, 'Backup ambulance dispatched');
    assert.equal(resolved.status, 'RESOLVED');
  });

  it('enforces pickup OTP retry protection, emergency override, post-trip turnover, and hospital handover', async () => {
    const emergency = await EmergencyRequestModel.create({
      userId: new Types.ObjectId(userId),
      hospitalId: new Types.ObjectId(hospitalId),
      requestCode: `REQ-UPG-${Date.now()}`,
      situationType: 'accident_injury',
      status: 'AMBULANCE_COORDINATION',
      latitude: 26.90,
      longitude: 75.79,
      reportedAt: new Date(),
    });
    const trip = await TripModel.create({
      emergencyRequestId: emergency._id,
      ambulanceId: new Types.ObjectId(ambulanceId),
      driverId: new Types.ObjectId(driverId),
      destinationHospitalId: new Types.ObjectId(hospitalId),
      status: 'AT_PICKUP',
      pickupOtp: '482910',
      pickupOtpVerified: false,
    });
    await AmbulanceModel.findByIdAndUpdate(ambulanceId, { $set: { currentStatus: 'BUSY' } }).exec();

    await assert.rejects(
      () => patientPickedUp(driverId, String(trip._id), { otp: '000000' }),
      (err: unknown) => err instanceof AppError && err.code === 'INVALID_PICKUP_OTP',
    );

    const onboarded = await patientPickedUp(driverId, String(trip._id), {
      overrideReason: 'Patient unconscious at scene',
    });
    assert.equal(onboarded.status, 'TO_HOSPITAL');
    assert.equal(onboarded.pickupOtpVerified, true);
    assert.equal(onboarded.pickupOverrideReason, 'Patient unconscious at scene');

    const acked = await hospitalAcknowledgeIncomingTrip(hospitalId, String(trip._id), {
      receivingDepartment: 'Trauma Bay 1',
    });
    assert.equal(acked.receivingDepartment, 'Trauma Bay 1');

    const handover = await hospitalConfirmTripHandover(hospitalId, String(trip._id), {
      handoverNotes: 'Vitals stable, handed to trauma team',
    });
    assert.equal(handover.status, 'HANDOVER_CONFIRMED');

    const completed = await completeTrip(driverId, String(trip._id), { postTripTurnover: true });
    assert.equal(completed.status, 'COMPLETED');
    const amb = await AmbulanceModel.findById(ambulanceId).lean().exec();
    assert.equal(amb?.currentStatus, 'CLEANING');
  });

  it('handles trip exception (AMBULANCE_BREAKDOWN) idempotently', async () => {
    const emergency = await EmergencyRequestModel.create({
      userId: new Types.ObjectId(userId),
      hospitalId: new Types.ObjectId(hospitalId),
      requestCode: `REQ-EXC-${Date.now()}`,
      situationType: 'chest_pain',
      status: 'AMBULANCE_COORDINATION',
      latitude: 26.90,
      longitude: 75.79,
      reportedAt: new Date(),
    });
    const trip = await TripModel.create({
      emergencyRequestId: emergency._id,
      ambulanceId: new Types.ObjectId(ambulanceId),
      driverId: new Types.ObjectId(driverId),
      destinationHospitalId: new Types.ObjectId(hospitalId),
      status: 'TO_PICKUP',
    });

    const res1 = await handleTripException(driverId, String(trip._id), {
      outcome: 'AMBULANCE_BREAKDOWN',
      reason: 'Flat tyre on highway',
      idempotencyKey: 'exc-key-1',
    });
    assert.equal(res1.status, 'AMBULANCE_BREAKDOWN');

    // Duplicate idempotent replay returns same result without throwing INVALID_TRIP_TRANSITION
    const res2 = await handleTripException(driverId, String(trip._id), {
      outcome: 'AMBULANCE_BREAKDOWN',
      reason: 'Flat tyre on highway',
      idempotencyKey: 'exc-key-1',
    });
    assert.equal(res2.status, 'AMBULANCE_BREAKDOWN');
  });

  it('stores documents, ambulance logs, and computes real MongoDB operational analytics', async () => {
    await submitDriverDocument(driverId, {
      documentType: 'EMT_CERTIFICATE',
      title: 'Basic Life Support EMT',
      documentNumber: 'EMT-2026-001',
    });
    const docs = await listDriverDocuments(driverId);
    assert.equal(docs.documents.length, 1);

    await createAmbulanceLog(driverId, {
      logType: 'FUEL',
      title: 'Diesel Refill',
      fuelLevelPercent: 95,
    });

    const analytics = await getDriverAnalytics(driverId, 30);
    assert.equal(typeof analytics.completedTrips, 'number');
    assert.equal(typeof analytics.readinessCompliancePercent, 'number');
  });

  it('averages confirmed handovers instead of delayed trip completion times', async () => {
    const now = new Date();
    const confirmedArrival = new Date(now.getTime() - 5 * 60 * 60 * 1000);
    const confirmedHandover = new Date(confirmedArrival.getTime() + 10 * 60 * 1000);
    const lateArrival = new Date(now.getTime() - 4 * 60 * 52 * 1000);
    const emergencies = await Promise.all(['confirmed', 'unconfirmed'].map((suffix) => EmergencyRequestModel.create({
      userId: new Types.ObjectId(userId),
      hospitalId: new Types.ObjectId(hospitalId),
      requestCode: `REQ-HANDOVER-${suffix}-${Date.now()}`,
      situationType: 'accident_injury',
      status: 'AMBULANCE_COORDINATION',
      latitude: 26.90,
      longitude: 75.79,
      reportedAt: now,
    })));
    const confirmedEmergency = emergencies[0];
    const unconfirmedEmergency = emergencies[1];
    assert.ok(confirmedEmergency);
    assert.ok(unconfirmedEmergency);

    await TripModel.create([
      {
        emergencyRequestId: confirmedEmergency._id,
        ambulanceId: new Types.ObjectId(ambulanceId),
        driverId: new Types.ObjectId(driverId),
        destinationHospitalId: new Types.ObjectId(hospitalId),
        status: 'COMPLETED',
        arrivedAtHospitalAt: confirmedArrival,
        handoverConfirmedAt: confirmedHandover,
        completedAt: now,
      },
      {
        emergencyRequestId: unconfirmedEmergency._id,
        ambulanceId: new Types.ObjectId(ambulanceId),
        driverId: new Types.ObjectId(driverId),
        destinationHospitalId: new Types.ObjectId(hospitalId),
        status: 'COMPLETED',
        arrivedAtHospitalAt: lateArrival,
        completedAt: now,
      },
    ]);

    const analytics = await getDriverAnalytics(driverId, 30);
    assert.equal(analytics.avgHandoverDurationSeconds, 600);
  });

  it('returns no handover average when the period has no confirmed handovers', async () => {
    const analytics = await getDriverAnalytics(driverId, 30);
    assert.equal(analytics.avgHandoverDurationSeconds, null);
  });

  it('enforces role authorization on new driver and admin endpoints over HTTP', async () => {
    const server: Server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const base = `http://127.0.0.1:${port}/api/v1`;

      const userForbidden = await fetch(`${base}/ambulance-driver/analytics`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      assert.equal(userForbidden.status, 403);

      const driverForbidden = await fetch(`${base}/admin/fleet/overview`, {
        headers: { Authorization: `Bearer ${driverToken}` },
      });
      assert.equal(driverForbidden.status, 403);

      const driverOk = await fetch(`${base}/ambulance-driver/analytics`, {
        headers: { Authorization: `Bearer ${driverToken}` },
      });
      assert.equal(driverOk.status, 200);

      const adminOk = await fetch(`${base}/admin/fleet/overview`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(adminOk.status, 200);
    } finally {
      server.close();
    }
  });
});
