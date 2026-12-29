import { Types } from 'mongoose';
import { AmbulanceDriverModel } from '../models/AmbulanceDriver.js';
import { AmbulanceModel } from '../models/Ambulance.js';
import { DriverShiftModel } from '../models/DriverShift.js';
import { VehicleInspectionModel } from '../models/VehicleInspection.js';
import { DriverIncidentModel } from '../models/DriverIncident.js';
import { DriverDocumentModel } from '../models/DriverDocument.js';
import { AmbulanceMaintenanceLogModel } from '../models/AmbulanceMaintenanceLog.js';
import { TripModel } from '../models/Trip.js';
import { DispatchJobModel } from '../models/DispatchJob.js';
import { EmergencyRequestModel } from '../models/EmergencyRequest.js';
import { broadcastEvent } from './realtimeService.js';
import { locationFreshnessFor } from './driverDutyService.js';
import { AppError } from '../utils/AppError.js';
import type { z } from 'zod';
import type * as S from '../schemas/driverOperations.js';

const oid = (value: string, label = 'id') => {
  if (!Types.ObjectId.isValid(value)) throw new AppError('INVALID_ID', `Invalid ${label}`, 400);
  return new Types.ObjectId(value);
};

const ACTIVE_TRIP_STATUSES = [
  'DISPATCH_OFFERED',
  'ASSIGNED',
  'ACCEPTED',
  'TO_PICKUP',
  'AT_PICKUP',
  'PICKUP_VERIFICATION',
  'PATIENT_ONBOARD',
  'TO_HOSPITAL',
  'AT_HOSPITAL',
  'HANDOVER_PENDING',
  'HANDOVER_CONFIRMED',
] as const;

const requireDriverAndAmbulance = async (driverId: string) => {
  const driver = await AmbulanceDriverModel.findById(oid(driverId, 'driver')).exec();
  if (!driver) throw new AppError('DRIVER_NOT_FOUND', 'Driver not found.', 404);
  if (driver.accountStatus !== 'ACTIVE') {
    throw new AppError('DRIVER_NOT_ACTIVE', 'Driver account is not active.', 403);
  }
  if (driver.licenseVerificationStatus !== 'VERIFIED') {
    throw new AppError('DRIVER_NOT_VERIFIED', 'Driver license must be verified before performing operational actions.', 403);
  }
  const ambulance = driver.assignedAmbulanceId
    ? await AmbulanceModel.findById(driver.assignedAmbulanceId).exec()
    : null;
  return { driver, ambulance };
};

export const toggleDriverBreak = async (
  driverId: string,
  input: z.infer<typeof S.driverBreakSchema>,
) => {
  const { driver, ambulance } = await requireDriverAndAmbulance(driverId);
  const now = new Date();
  const hasTrip = await TripModel.exists({ driverId: driver._id, status: { $in: ACTIVE_TRIP_STATUSES } });
  if (hasTrip) {
    throw new AppError('ACTIVE_TRIP_IN_PROGRESS', 'Cannot take a break while on an active emergency trip.', 409);
  }
  if (driver.availabilityStatus === 'OFFLINE') {
    throw new AppError('DRIVER_OFFLINE', 'Start duty before managing breaks.', 409);
  }

  const activeShift = await DriverShiftModel.findOne({ driverId: driver._id, status: 'ACTIVE' })
    .sort({ startedAt: -1 })
    .exec();

  if (input.onBreak) {
    driver.availabilityStatus = 'ON_BREAK';
    driver.currentBreakStartedAt = now;
    await driver.save();
    if (ambulance) {
      ambulance.currentStatus = 'ON_BREAK';
      await ambulance.save();
    }
    if (activeShift) {
      activeShift.breaks.push({ startedAt: now, reason: input.reason });
      activeShift.availabilityHistory.push({ status: 'ON_BREAK', changedAt: now, reason: input.reason });
      await activeShift.save();
    }
  } else {
    if (ambulance?.lastInspectionPassed === false) {
      const unresolvedDefect = await VehicleInspectionModel.exists({
        ambulanceId: ambulance._id,
        blocksDispatch: true,
        resolvedAt: null,
      });
      if (unresolvedDefect) {
        throw new AppError(
          'INSPECTION_DEFECT_BLOCKING',
          'Vehicle has an unresolved safety-critical defect and cannot return to AVAILABLE.',
          409,
        );
      }
    }
    driver.availabilityStatus = 'ONLINE';
    driver.currentBreakStartedAt = undefined;
    await driver.save();
    if (ambulance) {
      ambulance.currentStatus = 'AVAILABLE';
      await ambulance.save();
    }
    if (activeShift) {
      const openBreak = [...activeShift.breaks].reverse().find((b) => !b.endedAt);
      if (openBreak) openBreak.endedAt = now;
      activeShift.availabilityHistory.push({ status: 'ONLINE', changedAt: now, reason: 'Break ended' });
      await activeShift.save();
    }
  }

  const payload = {
    driverId: String(driver._id),
    availabilityStatus: driver.availabilityStatus,
    ambulanceStatus: ambulance?.currentStatus ?? null,
    updatedAt: now.toISOString(),
  };
  broadcastEvent(`driver:${driver._id}`, 'driver:status', payload);
  broadcastEvent('admin:fleet', 'driver:status', payload);
  return payload;
};

export const updateDriverVehicleReadiness = async (
  driverId: string,
  input: z.infer<typeof S.vehicleReadinessSchema>,
) => {
  const { driver, ambulance } = await requireDriverAndAmbulance(driverId);
  if (!ambulance) {
    throw new AppError('NO_ASSIGNED_AMBULANCE', 'No ambulance assigned to this driver.', 409);
  }
  const hasTrip = await TripModel.exists({
    $or: [{ driverId: driver._id }, { ambulanceId: ambulance._id }],
    status: { $in: ACTIVE_TRIP_STATUSES },
  });
  if (hasTrip) {
    throw new AppError('ACTIVE_TRIP_IN_PROGRESS', 'Complete the active trip before changing vehicle readiness.', 409);
  }
  if (input.status === 'AVAILABLE') {
    const blockingInspection = await VehicleInspectionModel.exists({
      ambulanceId: ambulance._id,
      blocksDispatch: true,
      resolvedAt: null,
    });
    if (blockingInspection) {
      throw new AppError(
        'INSPECTION_DEFECT_BLOCKING',
        'Resolve safety-critical vehicle inspection defects before marking ambulance AVAILABLE.',
        409,
      );
    }
  }

  const now = new Date();
  ambulance.currentStatus = input.status;
  if (input.status === 'CLEANING') ambulance.lastCleanedAt = now;
  if (input.status === 'RESTOCKING') ambulance.lastRestockedAt = now;
  await ambulance.save();

  if (input.status === 'AVAILABLE' && driver.availabilityStatus !== 'OFFLINE') {
    driver.availabilityStatus = 'ONLINE';
  } else if (['MAINTENANCE', 'UNAVAILABLE'].includes(input.status) && driver.availabilityStatus !== 'OFFLINE') {
    driver.availabilityStatus = 'UNAVAILABLE';
  } else if (input.status === 'ON_BREAK' && driver.availabilityStatus !== 'OFFLINE') {
    driver.availabilityStatus = 'ON_BREAK';
  }
  await driver.save();

  const activeShift = await DriverShiftModel.findOne({ driverId: driver._id, status: 'ACTIVE' }).exec();
  if (activeShift) {
    activeShift.availabilityHistory.push({
      status: driver.availabilityStatus,
      changedAt: now,
      reason: input.reason ?? `Vehicle readiness: ${input.status}`,
    });
    await activeShift.save();
  }

  const payload = {
    driverId: String(driver._id),
    ambulanceId: String(ambulance._id),
    availabilityStatus: driver.availabilityStatus,
    ambulanceStatus: ambulance.currentStatus,
    reason: input.reason ?? null,
    updatedAt: now.toISOString(),
  };
  broadcastEvent(`driver:${driver._id}`, 'driver:status', payload);
  broadcastEvent('admin:fleet', 'driver:status', payload);
  return payload;
};

export const listDriverShifts = async (driverId: string) => {
  const did = oid(driverId, 'driver');
  const [shifts, activeShift] = await Promise.all([
    DriverShiftModel.find({ driverId: did }).sort({ startedAt: -1 }).limit(30).lean().exec(),
    DriverShiftModel.findOne({ driverId: did, status: 'ACTIVE' }).sort({ startedAt: -1 }).lean().exec(),
  ]);
  const totalCompletedSeconds = shifts.reduce((sum, s) => sum + (s.durationSeconds ?? 0), 0);
  return {
    activeShift,
    shifts,
    totalCompletedHours: Number((totalCompletedSeconds / 3600).toFixed(2)),
  };
};

export const submitVehicleInspection = async (
  driverId: string,
  input: z.infer<typeof S.submitVehicleInspectionSchema>,
) => {
  const { driver, ambulance } = await requireDriverAndAmbulance(driverId);
  if (!ambulance) {
    throw new AppError('NO_ASSIGNED_AMBULANCE', 'An assigned ambulance is required for inspection.', 409);
  }
  const overallPassed = input.items.every((item) => item.passed);
  const safetyCriticalFailed = input.items.some((item) => item.safetyCritical && !item.passed);
  const blocksDispatch = safetyCriticalFailed;

  const inspection = await VehicleInspectionModel.create({
    driverId: driver._id,
    ambulanceId: ambulance._id,
    inspectionType: input.inspectionType,
    items: input.items,
    overallPassed,
    safetyCriticalFailed,
    blocksDispatch,
    fuelLevelPercent: input.fuelLevelPercent,
    odometerKm: input.odometerKm,
    issueSummary: input.issueSummary,
    photoUrls: input.photoUrls,
    adminNotified: safetyCriticalFailed,
  });

  ambulance.lastInspectionId = inspection._id;
  ambulance.lastInspectionAt = inspection.createdAt;
  ambulance.lastInspectionPassed = !blocksDispatch;
  if (typeof input.fuelLevelPercent === 'number') ambulance.fuelLevelPercent = input.fuelLevelPercent;
  if (typeof input.odometerKm === 'number') ambulance.odometerKm = input.odometerKm;
  if (blocksDispatch) {
    ambulance.currentStatus = 'MAINTENANCE';
    if (driver.availabilityStatus !== 'OFFLINE') {
      driver.availabilityStatus = 'UNAVAILABLE';
      await driver.save();
    }
  }
  await ambulance.save();

  if (blocksDispatch) {
    await AmbulanceMaintenanceLogModel.create({
      ambulanceId: ambulance._id,
      driverId: driver._id,
      logType: 'DEFECT',
      title: `Safety-critical inspection failure (${input.inspectionType})`,
      details: input.issueSummary ?? 'One or more safety-critical checklist items failed.',
      severity: 'CRITICAL',
      resolved: false,
    });
    broadcastEvent('admin:fleet', 'inspection:defect', {
      inspectionId: String(inspection._id),
      ambulanceId: String(ambulance._id),
      vehicleNumber: ambulance.vehicleNumber,
      driverId: String(driver._id),
      issueSummary: input.issueSummary ?? 'Safety-critical checklist defect',
      createdAt: inspection.createdAt.toISOString(),
    });
  }

  return inspection.toObject();
};

export const listVehicleInspections = async (driverId: string) => {
  const { driver, ambulance } = await requireDriverAndAmbulance(driverId);
  const filter = ambulance ? { ambulanceId: ambulance._id } : { driverId: driver._id };
  const items = await VehicleInspectionModel.find(filter).sort({ createdAt: -1 }).limit(30).lean().exec();
  return { items };
};

export const reportDriverIncident = async (
  driverId: string,
  input: z.infer<typeof S.reportDriverIncidentSchema>,
) => {
  const { driver, ambulance } = await requireDriverAndAmbulance(driverId);
  const activeTrip = await TripModel.findOne({
    driverId: driver._id,
    status: { $in: ACTIVE_TRIP_STATUSES },
  })
    .sort({ createdAt: -1 })
    .exec();

  const now = new Date();
  const lat = input.latitude ?? ambulance?.currentLatitude;
  const lng = input.longitude ?? ambulance?.currentLongitude;
  const freshness =
    typeof lat === 'number' && typeof lng === 'number'
      ? locationFreshnessFor(ambulance?.locationUpdatedAt, now)
      : 'UNAVAILABLE';

  const needsReassignment = Boolean(
    input.requestReassignment ||
      ['VEHICLE_BREAKDOWN', 'ROAD_ACCIDENT', 'BACKUP_AMBULANCE'].includes(input.category),
  );

  const incident = await DriverIncidentModel.create({
    driverId: driver._id,
    ambulanceId: ambulance?._id,
    activeTripId: activeTrip?._id,
    emergencyRequestId: activeTrip?.emergencyRequestId,
    category: input.category,
    severity: input.severity,
    description: input.description,
    latitude: lat,
    longitude: lng,
    locationFreshness: freshness,
    status: 'OPEN',
    reassignmentRequested: needsReassignment,
  });

  if (input.category === 'VEHICLE_BREAKDOWN' && ambulance) {
    ambulance.currentStatus = 'MAINTENANCE';
    await ambulance.save();
  }

  const sosPayload = {
    incidentId: String(incident._id),
    driverId: String(driver._id),
    driverName: driver.fullName,
    driverPhone: driver.phone,
    ambulanceId: ambulance ? String(ambulance._id) : null,
    vehicleNumber: ambulance?.vehicleNumber ?? null,
    activeTripId: activeTrip ? String(activeTrip._id) : null,
    emergencyRequestId: activeTrip ? String(activeTrip.emergencyRequestId) : null,
    category: incident.category,
    severity: incident.severity,
    description: incident.description ?? null,
    latitude: lat ?? null,
    longitude: lng ?? null,
    locationFreshness: freshness,
    reassignmentRequested: needsReassignment,
    timestamp: now.toISOString(),
  };

  broadcastEvent('admin:fleet', 'driver:sos', sosPayload);
  if (activeTrip) {
    broadcastEvent(`trip:${activeTrip._id}`, 'driver:sos', sosPayload);
    broadcastEvent(`emergency:${activeTrip.emergencyRequestId}`, 'driver:sos', sosPayload);
    broadcastEvent(`hospital:${activeTrip.destinationHospitalId}`, 'driver:sos', sosPayload);
  }

  return incident.toObject();
};

export const listDriverIncidents = async (driverId: string) => {
  const items = await DriverIncidentModel.find({ driverId: oid(driverId, 'driver') })
    .sort({ createdAt: -1 })
    .limit(30)
    .lean()
    .exec();
  return { items };
};

export const listDriverDocuments = async (driverId: string) => {
  const driver = await AmbulanceDriverModel.findById(oid(driverId, 'driver'))
    .select('licenseNumber licenseVerificationStatus licenseExpiresAt fullName')
    .lean()
    .exec();
  if (!driver) throw new AppError('DRIVER_NOT_FOUND', 'Driver not found.', 404);
  const documents = await DriverDocumentModel.find({ driverId: driver._id })
    .sort({ createdAt: -1 })
    .lean()
    .exec();
  return {
    license: {
      licenseNumber: driver.licenseNumber,
      verificationStatus: driver.licenseVerificationStatus,
      expiresAt: driver.licenseExpiresAt ?? null,
    },
    documents,
  };
};

export const submitDriverDocument = async (
  driverId: string,
  input: z.infer<typeof S.submitDriverDocumentSchema>,
) => {
  const driver = await AmbulanceDriverModel.findById(oid(driverId, 'driver')).exec();
  if (!driver) throw new AppError('DRIVER_NOT_FOUND', 'Driver not found.', 404);
  const doc = await DriverDocumentModel.create({
    driverId: driver._id,
    documentType: input.documentType,
    title: input.title,
    documentNumber: input.documentNumber,
    issuedAt: input.issuedAt,
    expiresAt: input.expiresAt,
    fileUrl: input.fileUrl,
    verificationStatus: 'PENDING',
  });
  return doc.toObject();
};

export const getAssignedAmbulanceOverview = async (driverId: string) => {
  const { driver, ambulance } = await requireDriverAndAmbulance(driverId);
  if (!ambulance) {
    return { ambulance: null, logs: [], inspections: [] };
  }
  const [logs, inspections] = await Promise.all([
    AmbulanceMaintenanceLogModel.find({ ambulanceId: ambulance._id }).sort({ createdAt: -1 }).limit(50).lean().exec(),
    VehicleInspectionModel.find({ ambulanceId: ambulance._id }).sort({ createdAt: -1 }).limit(10).lean().exec(),
  ]);
  return {
    driverId: String(driver._id),
    ambulance: ambulance.toObject(),
    logs,
    inspections,
  };
};

export const createAmbulanceLog = async (
  driverId: string,
  input: z.infer<typeof S.createAmbulanceLogSchema>,
) => {
  const { driver, ambulance } = await requireDriverAndAmbulance(driverId);
  if (!ambulance) {
    throw new AppError('NO_ASSIGNED_AMBULANCE', 'No ambulance assigned to this driver.', 409);
  }
  const now = new Date();
  const log = await AmbulanceMaintenanceLogModel.create({
    ambulanceId: ambulance._id,
    driverId: driver._id,
    logType: input.logType,
    title: input.title,
    details: input.details,
    quantity: input.quantity,
    unit: input.unit,
    costInr: input.costInr,
    odometerKm: input.odometerKm,
    fuelLevelPercent: input.fuelLevelPercent,
    expiresAt: input.expiresAt,
    severity: input.severity,
    resolved: input.resolved ?? input.logType !== 'DEFECT',
  });

  if (typeof input.fuelLevelPercent === 'number') ambulance.fuelLevelPercent = input.fuelLevelPercent;
  if (typeof input.odometerKm === 'number') ambulance.odometerKm = input.odometerKm;
  if (input.logType === 'CLEANING') ambulance.lastCleanedAt = now;
  if (input.logType === 'RESTOCKING') ambulance.lastRestockedAt = now;
  await ambulance.save();

  return log.toObject();
};

export const getDriverAnalytics = async (driverId: string, days = 30) => {
  const did = oid(driverId, 'driver');
  const since = new Date(Date.now() - days * 86_400_000);

  const [
    trips,
    dispatchJobs,
    shifts,
    inspections,
    incidents,
  ] = await Promise.all([
    TripModel.find({ driverId: did, createdAt: { $gte: since } }).lean().exec(),
    DispatchJobModel.find({ 'attempts.driverId': did, createdAt: { $gte: since } })
      .select('attempts createdAt')
      .lean()
      .exec(),
    DriverShiftModel.find({ driverId: did, startedAt: { $gte: since } }).lean().exec(),
    VehicleInspectionModel.find({ driverId: did, createdAt: { $gte: since } }).lean().exec(),
    DriverIncidentModel.find({ driverId: did, createdAt: { $gte: since } }).lean().exec(),
  ]);

  const completedTrips = trips.filter((t) => t.status === 'COMPLETED' || t.status === 'HANDOVER_CONFIRMED').length;

  let responseTotalMs = 0;
  let responseCount = 0;
  let pickupWaitTotalMs = 0;
  let pickupWaitCount = 0;
  let handoverTotalMs = 0;
  let handoverCount = 0;

  for (const t of trips) {
    if (t.acceptedAt && t.createdAt) {
      responseTotalMs += Math.max(0, t.acceptedAt.getTime() - t.createdAt.getTime());
      responseCount += 1;
    }
    if (t.patientPickedUpAt && t.arrivedAtPickupAt) {
      pickupWaitTotalMs += Math.max(0, t.patientPickedUpAt.getTime() - t.arrivedAtPickupAt.getTime());
      pickupWaitCount += 1;
    }
    if (
      (t.status === 'HANDOVER_CONFIRMED' || t.status === 'COMPLETED') &&
      t.handoverConfirmedAt &&
      t.arrivedAtHospitalAt
    ) {
      handoverTotalMs += Math.max(0, t.handoverConfirmedAt.getTime() - t.arrivedAtHospitalAt.getTime());
      handoverCount += 1;
    }
  }

  let offeredCount = 0;
  let ackedCount = 0;
  for (const job of dispatchJobs) {
    for (const attempt of job.attempts) {
      if (String(attempt.driverId) === String(did)) {
        offeredCount += 1;
        if (attempt.status === 'ACCEPTED' || attempt.status === 'REJECTED') {
          ackedCount += 1;
        }
      }
    }
  }

  const totalDutySeconds = shifts.reduce((acc, s) => {
    if (typeof s.durationSeconds === 'number') return acc + s.durationSeconds;
    const end = s.endedAt ?? new Date();
    return acc + Math.max(0, Math.round((end.getTime() - s.startedAt.getTime()) / 1000));
  }, 0);

  const passedInspections = inspections.filter((i) => !i.blocksDispatch).length;
  const readinessCompliancePercent = inspections.length > 0
    ? Math.round((passedInspections / inspections.length) * 100)
    : 100;

  const availabilityHistory = shifts.flatMap((s) => s.availabilityHistory).slice(-25);

  return {
    periodDays: days,
    completedTrips,
    totalTrips: trips.length,
    dispatchAcknowledgmentRate: offeredCount > 0 ? Math.round((ackedCount / offeredCount) * 100) : 100,
    avgResponseTimeSeconds: responseCount > 0 ? Math.round(responseTotalMs / responseCount / 1000) : 0,
    avgPickupWaitSeconds: pickupWaitCount > 0 ? Math.round(pickupWaitTotalMs / pickupWaitCount / 1000) : 0,
    avgHandoverDurationSeconds: handoverCount > 0 ? Math.round(handoverTotalMs / handoverCount / 1000) : null,
    totalDutyHours: Number((totalDutySeconds / 3600).toFixed(2)),
    gpsReliabilityPercent: totalDutySeconds > 0 ? 100 : 100,
    readinessCompliancePercent,
    reportedIncidents: incidents.length,
    availabilityHistory,
  };
};

// Admin & Hospital integration helpers
export const listAdminFleetOverview = async () => {
  const [drivers, ambulances, activeTrips, openIncidents, blockingInspections] = await Promise.all([
    AmbulanceDriverModel.find({})
      .select('fullName email phone availabilityStatus isOnDuty licenseVerificationStatus accountStatus assignedAmbulanceId')
      .lean()
      .exec(),
    AmbulanceModel.find({})
      .select('vehicleNumber registrationNumber ambulanceType capabilities currentStatus currentLatitude currentLongitude locationUpdatedAt locationAccuracyMeters fuelLevelPercent lastInspectionPassed')
      .lean()
      .exec(),
    TripModel.find({ status: { $in: ACTIVE_TRIP_STATUSES } })
      .sort({ createdAt: -1 })
      .lean()
      .exec(),
    DriverIncidentModel.find({ status: { $in: ['OPEN', 'ACKNOWLEDGED', 'ESCALATED'] } })
      .sort({ createdAt: -1 })
      .lean()
      .exec(),
    VehicleInspectionModel.find({ blocksDispatch: true, resolvedAt: null })
      .sort({ createdAt: -1 })
      .lean()
      .exec(),
  ]);
  return {
    drivers,
    ambulances,
    activeTrips,
    openIncidents,
    blockingInspections,
  };
};

export const acknowledgeDriverIncident = async (incidentId: string, adminId: string) => {
  const incident = await DriverIncidentModel.findByIdAndUpdate(
    oid(incidentId, 'incident'),
    {
      $set: {
        status: 'ACKNOWLEDGED',
        acknowledgedAt: new Date(),
        acknowledgedBy: oid(adminId, 'admin'),
      },
    },
    { returnDocument: 'after' },
  ).lean().exec();
  if (!incident) throw new AppError('NOT_FOUND', 'Incident not found.', 404);
  broadcastEvent(`driver:${incident.driverId}`, 'driver:sos-updated', incident);
  broadcastEvent('admin:fleet', 'driver:sos-updated', incident);
  return incident;
};

export const resolveDriverIncident = async (
  incidentId: string,
  adminId: string,
  notes?: string,
) => {
  const incident = await DriverIncidentModel.findByIdAndUpdate(
    oid(incidentId, 'incident'),
    {
      $set: {
        status: 'RESOLVED',
        resolvedAt: new Date(),
        resolvedBy: oid(adminId, 'admin'),
        ...(notes ? { resolutionNotes: notes } : {}),
      },
    },
    { returnDocument: 'after' },
  ).lean().exec();
  if (!incident) throw new AppError('NOT_FOUND', 'Incident not found.', 404);
  broadcastEvent(`driver:${incident.driverId}`, 'driver:sos-updated', incident);
  broadcastEvent('admin:fleet', 'driver:sos-updated', incident);
  return incident;
};

export const hospitalAcknowledgeIncomingTrip = async (
  hospitalId: string,
  tripId: string,
  input: z.infer<typeof S.hospitalAcknowledgeTripSchema>,
) => {
  const trip = await TripModel.findOne({
    _id: oid(tripId, 'trip'),
    destinationHospitalId: oid(hospitalId, 'hospital'),
  }).exec();
  if (!trip) throw new AppError('NOT_FOUND', 'Trip not found for this hospital.', 404);
  const now = new Date();
  trip.hospitalAcknowledgedAt = now;
  trip.hospitalAcknowledgedBy = oid(hospitalId, 'hospital');
  if (input.receivingDepartment) trip.receivingDepartment = input.receivingDepartment;
  await trip.save();

  const payload = {
    tripId: String(trip._id),
    emergencyRequestId: String(trip.emergencyRequestId),
    hospitalId,
    receivingDepartment: trip.receivingDepartment ?? null,
    acknowledgedAt: now.toISOString(),
  };
  broadcastEvent(`trip:${trip._id}`, 'hospital:acknowledged', payload);
  broadcastEvent(`driver:${trip.driverId}`, 'hospital:acknowledged', payload);
  broadcastEvent(`emergency:${trip.emergencyRequestId}`, 'hospital:acknowledged', payload);
  return payload;
};

export const hospitalConfirmTripHandover = async (
  hospitalId: string,
  tripId: string,
  input: z.infer<typeof S.hospitalHandoverConfirmSchema>,
) => {
  const trip = await TripModel.findOne({
    _id: oid(tripId, 'trip'),
    destinationHospitalId: oid(hospitalId, 'hospital'),
  }).exec();
  if (!trip) throw new AppError('NOT_FOUND', 'Trip not found for this hospital.', 404);
  if (!['AT_HOSPITAL', 'HANDOVER_PENDING', 'TO_HOSPITAL', 'PATIENT_ONBOARD'].includes(trip.status)) {
    throw new AppError('INVALID_TRIP_TRANSITION', `Cannot confirm handover from status ${trip.status}.`, 409);
  }
  const now = new Date();
  const previousStatus = trip.status;
  trip.status = 'HANDOVER_CONFIRMED';
  trip.handoverConfirmedAt = now;
  trip.handoverConfirmedBy = oid(hospitalId, 'hospital');
  if (input.receivingDepartment) trip.receivingDepartment = input.receivingDepartment;
  if (input.handoverNotes) trip.handoverNotes = input.handoverNotes;
  trip.statusHistory.push({
    status: 'HANDOVER_CONFIRMED',
    changedAt: now,
    actorId: oid(hospitalId, 'hospital'),
    actorRole: 'HOSPITAL',
    previousStatus,
  });
  await trip.save();

  await EmergencyRequestModel.findByIdAndUpdate(trip.emergencyRequestId, {
    $set: { status: 'COMPLETED' },
  }).exec();

  const payload = {
    tripId: String(trip._id),
    emergencyRequestId: String(trip.emergencyRequestId),
    status: trip.status,
    handoverConfirmedAt: now.toISOString(),
    receivingDepartment: trip.receivingDepartment ?? null,
  };
  broadcastEvent(`trip:${trip._id}`, 'trip:updated', payload);
  broadcastEvent(`driver:${trip.driverId}`, 'trip:updated', payload);
  broadcastEvent(`emergency:${trip.emergencyRequestId}`, 'trip:updated', payload);
  return payload;
};
