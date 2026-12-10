import { randomBytes } from 'node:crypto';
import { Types } from 'mongoose';
import { HospitalModel } from '../models/Hospital.js';
import { HospitalBedModel } from '../models/HospitalBed.js';
import { HospitalDepartmentModel } from '../models/HospitalDepartment.js';
import { HospitalResourceItemModel } from '../models/HospitalResourceItem.js';
import { HospitalTriageRecordModel } from '../models/HospitalTriageRecord.js';
import { HospitalDiversionModel } from '../models/HospitalDiversion.js';
import { InterHospitalTransferModel } from '../models/InterHospitalTransfer.js';
import { HospitalStaffMemberModel } from '../models/HospitalStaffMember.js';
import { inviteHospitalStaff } from './hospitalStaffAuthService.js';
import { HospitalDocumentModel } from '../models/HospitalDocument.js';
import { MassCasualtyIncidentModel } from '../models/MassCasualtyIncident.js';
import { EmergencyRequestModel } from '../models/EmergencyRequest.js';
import { TripModel } from '../models/Trip.js';
import { broadcastEvent } from './realtimeService.js';
import { AppError } from '../utils/AppError.js';
import type { z } from 'zod';
import type * as S from '../schemas/hospitalCommand.js';

const oid = (value: string, label = 'id') => {
  if (!Types.ObjectId.isValid(value)) throw new AppError('INVALID_ID', `Invalid ${label}`, 400);
  return new Types.ObjectId(value);
};

export {
  listHospitalBeds,
  getHospitalBedSummary,
  getHospitalBedById,
  resolveHospitalBedByQr,
  createHospitalBed,
  bulkCreateHospitalBeds,
  updateHospitalBed,
  reserveHospitalBed,
  extendBedReservation,
  cancelBedReservation,
  allocateHospitalBed,
  transferHospitalBedPatient,
  releaseHospitalBed,
  updateHospitalBedStatus,
  regenerateBedQr,
  revokeBedQr,
  retireHospitalBed,
} from './hospitalBedService.js';

// ─── Departments ────────────────────────────────────────────────────────────
export const listHospitalDepartments = async (hospitalId: string) => ({
  items: await HospitalDepartmentModel.find({ hospitalId: oid(hospitalId, 'hospital') }).sort({ name: 1 }).lean().exec(),
});

export const upsertHospitalDepartment = async (hospitalId: string, input: z.infer<typeof S.departmentUpsertSchema>) => {
  const hid = oid(hospitalId, 'hospital');
  const code = input.code.toUpperCase();
  const doc = await HospitalDepartmentModel.findOneAndUpdate(
    { hospitalId: hid, code },
    { $set: { ...input, code, lastVerifiedAt: new Date() } },
    { upsert: true, returnDocument: 'after' },
  ).lean().exec();
  broadcastEvent(`hospital:${hospitalId}`, 'hospital:department-updated', doc);
  return doc;
};

// ─── Equipment & Resources ──────────────────────────────────────────────────
export const listHospitalResourceItems = async (hospitalId: string) => ({
  items: await HospitalResourceItemModel.find({ hospitalId: oid(hospitalId, 'hospital') }).sort({ resourceType: 1, name: 1 }).lean().exec(),
});

export const upsertHospitalResourceItem = async (hospitalId: string, input: z.infer<typeof S.resourceItemUpsertSchema>) => {
  const hid = oid(hospitalId, 'hospital');
  const now = new Date();
  const doc = await HospitalResourceItemModel.findOneAndUpdate(
    { hospitalId: hid, resourceType: input.resourceType, name: input.name },
    {
      $set: { ...input, lastVerifiedAt: now },
      $push: { history: { action: `Updated status=${input.status} available=${input.availableUnits}`, changedAt: now, actorId: hid } },
    },
    { upsert: true, returnDocument: 'after' },
  ).lean().exec();
  broadcastEvent(`hospital:${hospitalId}`, 'hospital:resource-updated', doc);
  return doc;
};

// ─── Authorized Clinical Triage ─────────────────────────────────────────────
export const submitClinicalTriage = async (
  hospitalId: string,
  input: z.infer<typeof S.clinicalTriageSchema>,
  staffMemberId?: string,
) => {
  const hid = oid(hospitalId, 'hospital');
  const eid = oid(input.emergencyRequestId, 'emergency');
  const emergency = await EmergencyRequestModel.findOne({ _id: eid, hospitalId: hid }).lean().exec();
  if (!emergency) throw new AppError('NOT_FOUND', 'Emergency request not found for this hospital.', 404);

  let assessedByStaffId = hid;
  let assessedByName = input.assessedByName;
  let assessedByRole = input.assessedByRole;
  if (staffMemberId && Types.ObjectId.isValid(staffMemberId)) {
    const staff = await HospitalStaffMemberModel.findOne({ _id: new Types.ObjectId(staffMemberId), hospitalId: hid })
      .select('name staffRole')
      .lean()
      .exec();
    if (staff) {
      assessedByStaffId = new Types.ObjectId(staffMemberId);
      assessedByName = staff.name;
      if (['DOCTOR', 'TRIAGE_NURSE', 'EMERGENCY_COORDINATOR', 'HOSPITAL_ADMIN'].includes(staff.staffRole)) {
        assessedByRole = staff.staffRole as typeof input.assessedByRole;
      }
    }
  }

  const existing = await HospitalTriageRecordModel.exists({ hospitalId: hid, emergencyRequestId: eid });
  const record = await HospitalTriageRecordModel.create({
    hospitalId: hid,
    emergencyRequestId: eid,
    userReportedCategory: emergency.category ?? emergency.situationType,
    userReportedUrgency: emergency.severity ?? 'STANDARD',
    clinicalAssessmentStatus: existing ? 'REASSESSED' : 'ASSESSED',
    clinicianAssignedUrgency: input.clinicianAssignedUrgency,
    operationalPriority: input.operationalPriority,
    protocol: input.protocol,
    patientIdentityUnknown: input.patientIdentityUnknown,
    temporaryIdentifier: input.temporaryIdentifier,
    assessedByStaffId,
    assessedByName,
    assessedByRole,
    notes: input.notes,
    assessedAt: new Date(),
  });

  broadcastEvent(`hospital:${hospitalId}`, 'hospital:emergency-updated', {
    emergencyRequestId: String(eid),
    triageRecordId: String(record._id),
    clinicianAssignedUrgency: record.clinicianAssignedUrgency,
  });
  return record.toObject();
};

export const listHospitalTriageRecords = async (hospitalId: string, emergencyRequestId?: string) => {
  const filter: Record<string, unknown> = { hospitalId: oid(hospitalId, 'hospital') };
  if (emergencyRequestId) filter.emergencyRequestId = oid(emergencyRequestId, 'emergency');
  return { items: await HospitalTriageRecordModel.find(filter).sort({ assessedAt: -1 }).limit(100).lean().exec() };
};

// ─── Controlled Hospital Diversion ──────────────────────────────────────────
export const requestHospitalDiversion = async (hospitalId: string, input: z.infer<typeof S.diversionRequestSchema>) => {
  const hid = oid(hospitalId, 'hospital');
  const eid = oid(input.emergencyRequestId, 'emergency');
  const emergency = await EmergencyRequestModel.findOne({ _id: eid, hospitalId: hid }).lean().exec();
  if (!emergency) throw new AppError('NOT_FOUND', 'Emergency request not found for this hospital.', 404);

  const now = new Date();
  const diversion = await HospitalDiversionModel.create({
    hospitalId: hid,
    emergencyRequestId: eid,
    reason: input.reason,
    unavailableDepartment: input.unavailableDepartment,
    unavailableResource: input.unavailableResource,
    ...(input.proposedTargetHospitalId ? { proposedTargetHospitalId: oid(input.proposedTargetHospitalId, 'targetHospital') } : {}),
    status: 'DISPATCH_NOTIFIED',
    requestedById: hid,
    history: [{ status: 'DISPATCH_NOTIFIED', changedAt: now, actorId: hid, notes: input.reason }],
  });

  broadcastEvent('admin:fleet', 'hospital:diversion-requested', diversion.toObject());
  broadcastEvent(`emergency:${eid}`, 'hospital:diversion-requested', {
    diversionId: String(diversion._id),
    emergencyRequestId: String(eid),
    status: diversion.status,
  });
  if (emergency.driverId) {
    broadcastEvent(`driver:${emergency.driverId}`, 'hospital:diversion-requested', diversion.toObject());
  }
  return diversion.toObject();
};

export const listHospitalDiversions = async (hospitalId: string) => ({
  items: await HospitalDiversionModel.find({ hospitalId: oid(hospitalId, 'hospital') }).sort({ createdAt: -1 }).limit(50).lean().exec(),
});

// ─── Inter-Hospital Transfers ───────────────────────────────────────────────
export const listHospitalTransfers = async (hospitalId: string) => {
  const hid = oid(hospitalId, 'hospital');
  const items = await InterHospitalTransferModel.find({
    $or: [{ sendingHospitalId: hid }, { receivingHospitalId: hid }],
  }).sort({ createdAt: -1 }).limit(50).lean().exec();
  return { items };
};

export const createHospitalTransfer = async (sendingHospitalId: string, input: z.infer<typeof S.transferCreateSchema>) => {
  const shid = oid(sendingHospitalId, 'sendingHospital');
  const rhid = oid(input.receivingHospitalId, 'receivingHospital');
  if (String(shid) === String(rhid)) {
    throw new AppError('INVALID_TRANSFER', 'Sending and receiving hospitals must be different.', 400);
  }
  const receiving = await HospitalModel.findOne({ _id: rhid, accountStatus: 'ACTIVE', verificationStatus: 'VERIFIED' }).lean().exec();
  if (!receiving) throw new AppError('HOSPITAL_NOT_ELIGIBLE', 'Receiving hospital is not active and verified.', 404);

  const doc = await InterHospitalTransferModel.create({
    sendingHospitalId: shid,
    receivingHospitalId: rhid,
    ...(input.emergencyRequestId ? { emergencyRequestId: oid(input.emergencyRequestId, 'emergency') } : {}),
    patientName: input.patientIdentityUnknown ? 'Unknown patient' : input.patientName,
    patientIdentityUnknown: input.patientIdentityUnknown,
    reason: input.reason,
    requiredCapabilities: input.requiredCapabilities,
    status: 'REQUESTED',
  });
  broadcastEvent(`hospital:${rhid}`, 'hospital:transfer-updated', doc.toObject());
  return doc.toObject();
};

export const respondToHospitalTransfer = async (hospitalId: string, transferId: string, input: z.infer<typeof S.transferRespondSchema>) => {
  const hid = oid(hospitalId, 'hospital');
  const tid = oid(transferId, 'transfer');
  const transfer = await InterHospitalTransferModel.findOne({
    _id: tid,
    $or: [{ sendingHospitalId: hid }, { receivingHospitalId: hid }],
  }).exec();
  if (!transfer) throw new AppError('NOT_FOUND', 'Transfer request not found.', 404);

  const now = new Date();
  if (input.action === 'ACKNOWLEDGE') {
    if (String(transfer.receivingHospitalId) !== String(hid)) throw new AppError('FORBIDDEN', 'Only receiving hospital can acknowledge.', 403);
    transfer.status = 'RECEIVING_ACKNOWLEDGED';
    transfer.acknowledgedAt = now;
  } else if (input.action === 'REJECT') {
    if (String(transfer.receivingHospitalId) !== String(hid)) throw new AppError('FORBIDDEN', 'Only receiving hospital can reject.', 403);
    transfer.status = 'REJECTED';
    transfer.rejectionReason = input.rejectionReason;
  } else if (input.action === 'IN_TRANSIT') {
    transfer.status = 'IN_TRANSIT';
  } else if (input.action === 'ARRIVED') {
    transfer.status = 'ARRIVED';
    transfer.arrivedAt = now;
  } else if (input.action === 'HANDOVER_CONFIRMED') {
    transfer.status = 'HANDOVER_CONFIRMED';
    transfer.handoverConfirmedAt = now;
  } else if (input.action === 'CANCEL') {
    transfer.status = 'CANCELLED';
  }
  await transfer.save();
  broadcastEvent(`hospital:${transfer.sendingHospitalId}`, 'hospital:transfer-updated', transfer.toObject());
  broadcastEvent(`hospital:${transfer.receivingHospitalId}`, 'hospital:transfer-updated', transfer.toObject());
  return transfer.toObject();
};

// ─── Staff & Shifts ─────────────────────────────────────────────────────────
export const listHospitalStaff = async (hospitalId: string) => ({
  items: (await HospitalStaffMemberModel.find({ hospitalId: oid(hospitalId, 'hospital') })
    .select('+passwordHash')
    .sort({ createdAt: -1 })
    .lean()
    .exec())
    .map(({ passwordHash, ...staff }) => ({
      ...staff,
      requiresActivation: staff.status === 'INVITED' || !passwordHash,
    })),
});

export const createHospitalStaff = async (
  hospitalId: string,
  input: z.infer<typeof S.staffCreateSchema>,
  deliver?: (email: string, activationUrl: string) => Promise<void>,
) => inviteHospitalStaff(hospitalId, hospitalId, input, deliver);

export const toggleHospitalStaffShift = async (hospitalId: string, staffId: string, onDuty: boolean) => {
  const now = new Date();
  const doc = await HospitalStaffMemberModel.findOneAndUpdate(
    { _id: oid(staffId, 'staff'), hospitalId: oid(hospitalId, 'hospital'), status: 'ACTIVE' },
    { $set: { onDuty, ...(onDuty ? { lastShiftStartedAt: now } : { lastShiftEndedAt: now }) } },
    { returnDocument: 'after' },
  ).lean().exec();
  if (!doc) throw new AppError('NOT_FOUND', 'Staff member not found.', 404);
  return doc;
};

// ─── Documents & Mass Casualty Incident Mode ────────────────────────────────
export const listHospitalDocuments = async (hospitalId: string) => ({
  items: await HospitalDocumentModel.find({ hospitalId: oid(hospitalId, 'hospital') }).sort({ createdAt: -1 }).lean().exec(),
});

export const submitHospitalDocument = async (hospitalId: string, input: z.infer<typeof S.hospitalDocumentSchema>) => {
  const doc = await HospitalDocumentModel.create({
    hospitalId: oid(hospitalId, 'hospital'),
    ...input,
    verificationStatus: 'PENDING',
  });
  return doc.toObject();
};

export const listMciIncidents = async (hospitalId: string) => ({
  items: await MassCasualtyIncidentModel.find({ hospitalId: oid(hospitalId, 'hospital') }).sort({ createdAt: -1 }).lean().exec(),
});

export const createMciIncident = async (hospitalId: string, input: z.infer<typeof S.mciCreateSchema>) => {
  const now = new Date();
  const doc = await MassCasualtyIncidentModel.create({
    hospitalId: oid(hospitalId, 'hospital'),
    incidentCode: `MCI-${randomBytes(3).toString('hex').toUpperCase()}`,
    title: input.title,
    mobilizedDepartments: input.mobilizedDepartments,
    notes: input.notes,
    status: input.activateNow ? 'ACTIVE' : 'CONFIGURED',
    ...(input.activateNow ? { activatedAt: now } : {}),
  });
  broadcastEvent(`hospital:${hospitalId}`, 'hospital:incident-updated', doc.toObject());
  return doc.toObject();
};

export const closeMciIncident = async (hospitalId: string, incidentId: string) => {
  const doc = await MassCasualtyIncidentModel.findOneAndUpdate(
    { _id: oid(incidentId, 'incident'), hospitalId: oid(hospitalId, 'hospital') },
    { $set: { status: 'CLOSED', closedAt: new Date() } },
    { returnDocument: 'after' },
  ).lean().exec();
  if (!doc) throw new AppError('NOT_FOUND', 'MCI record not found.', 404);
  broadcastEvent(`hospital:${hospitalId}`, 'hospital:incident-updated', doc);
  return doc;
};

// ─── Persistent Hospital Settings ───────────────────────────────────────────
export const getHospitalSettings = async (hospitalId: string) => {
  const hospital = await HospitalModel.findById(oid(hospitalId, 'hospital'))
    .select('settings emergencyEntranceLabel')
    .lean()
    .exec();
  if (!hospital) throw new AppError('NOT_FOUND', 'Hospital not found.', 404);
  return {
    ...(hospital.settings ?? {
      audioAlerts: true,
      traumaPreAlertNotification: true,
      autoAcknowledgeNotification: false,
      capacityThresholdPercent: 90,
      escalationMinutes: 5,
      language: 'en',
      highContrast: false,
      theme: 'dark',
    }),
    emergencyEntranceLabel: hospital.emergencyEntranceLabel ?? '',
  };
};

export const updateHospitalSettings = async (hospitalId: string, input: z.infer<typeof S.hospitalSettingsUpdateSchema>) => {
  const setFields: Record<string, unknown> = {};
  const { emergencyEntranceLabel, ...settingsFields } = input;
  if (emergencyEntranceLabel !== undefined) {
    setFields.emergencyEntranceLabel = emergencyEntranceLabel;
  }
  for (const [k, v] of Object.entries(settingsFields)) {
    if (v !== undefined) setFields[`settings.${k}`] = v;
  }
  const updated = await HospitalModel.findByIdAndUpdate(
    oid(hospitalId, 'hospital'),
    { $set: setFields },
    { returnDocument: 'after' },
  ).select('settings emergencyEntranceLabel').lean().exec();
  if (!updated) throw new AppError('NOT_FOUND', 'Hospital not found.', 404);
  return {
    ...(updated.settings ?? {}),
    emergencyEntranceLabel: updated.emergencyEntranceLabel ?? '',
  };
};

// ─── Real Aggregation Analytics ─────────────────────────────────────────────
export const getHospitalCommandAnalytics = async (hospitalId: string, days = 30) => {
  const hid = oid(hospitalId, 'hospital');
  const since = new Date(Date.now() - days * 86_400_000);

  const [emergencies, trips, beds, diversions, resources] = await Promise.all([
    EmergencyRequestModel.find({ hospitalId: hid, reportedAt: { $gte: since } }).lean().exec(),
    TripModel.find({ destinationHospitalId: hid, createdAt: { $gte: since } }).lean().exec(),
    HospitalBedModel.find({ hospitalId: hid }).lean().exec(),
    HospitalDiversionModel.countDocuments({ hospitalId: hid, createdAt: { $gte: since } }).exec(),
    HospitalResourceItemModel.find({ hospitalId: hid }).lean().exec(),
  ]);

  let handoverTotalMs = 0;
  let handoverCount = 0;
  for (const t of trips) {
    if (t.handoverConfirmedAt && t.arrivedAtHospitalAt) {
      handoverTotalMs += Math.max(0, t.handoverConfirmedAt.getTime() - t.arrivedAtHospitalAt.getTime());
      handoverCount += 1;
    }
  }

  const totalBeds = beds.length;
  const occupiedBeds = beds.filter((b) => b.status === 'OCCUPIED' || b.status === 'RESERVED').length;
  const resourceShortages = resources.filter((r) => r.availableUnits <= r.minimumThreshold).length;

  return {
    periodDays: days,
    totalEmergencies: emergencies.length,
    activeEmergencies: emergencies.filter((e) => ['RECEIVED', 'REVIEWING', 'PREPARING', 'AMBULANCE_COORDINATION'].includes(e.status)).length,
    resolvedEmergencies: emergencies.filter((e) => e.status === 'RESOLVED').length,
    totalTrips: trips.length,
    avgHandoverDurationSeconds: handoverCount > 0 ? Math.round(handoverTotalMs / handoverCount / 1000) : 0,
    totalBeds,
    occupiedBeds,
    bedOccupancyPercent: totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0,
    diversionCount: diversions,
    resourceShortages,
  };
};
