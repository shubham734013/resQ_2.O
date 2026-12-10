import { randomBytes, randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import type { z } from 'zod';
import { HospitalModel } from '../models/Hospital.js';
import {
  HospitalBedModel,
  HospitalBedCounterModel,
  type BedStatus,
  type BedType,
} from '../models/HospitalBed.js';
import { broadcastEvent } from './realtimeService.js';
import { AppError } from '../utils/AppError.js';
import type * as S from '../schemas/hospitalCommand.js';

const oid = (value: string, label = 'id') => {
  if (!Types.ObjectId.isValid(value)) throw new AppError('INVALID_ID', `Invalid ${label}`, 400);
  return new Types.ObjectId(value);
};

const generateQrToken = () => `rsq_bed_${randomBytes(18).toString('hex')}`;

const CATEGORY_SHORT_CODES: Record<BedType, string> = {
  EMERGENCY: 'ER',
  ICU: 'ICU',
  GENERAL_WARD: 'GW',
  PRIVATE: 'PRV',
  PRIVATE_ROOM: 'PRM',
  SEMI_PRIVATE_ROOM: 'SPR',
  ISOLATION: 'ISO',
  PEDIATRIC: 'PED',
  NICU: 'NICU',
  PICU: 'PICU',
  HDU: 'HDU',
  RECOVERY: 'REC',
  OXYGEN_SUPPORTED: 'O2',
  CUSTOM: 'CUST',
};

export const VALID_BED_TRANSITIONS: Record<BedStatus, readonly BedStatus[]> = {
  AVAILABLE: ['RESERVED', 'OCCUPIED', 'CLEANING', 'MAINTENANCE', 'UNAVAILABLE'],
  RESERVED: ['OCCUPIED', 'AVAILABLE', 'CLEANING', 'MAINTENANCE', 'UNAVAILABLE'],
  OCCUPIED: ['CLEANING', 'MAINTENANCE', 'UNAVAILABLE'],
  CLEANING: ['AVAILABLE', 'MAINTENANCE', 'UNAVAILABLE'],
  MAINTENANCE: ['AVAILABLE', 'CLEANING', 'UNAVAILABLE'],
  UNAVAILABLE: ['AVAILABLE', 'CLEANING', 'MAINTENANCE'],
};

const deriveHospitalShortCode = async (hospitalId: Types.ObjectId): Promise<string> => {
  const hospital = await HospitalModel.findById(hospitalId)
    .select('registrationNumber name')
    .lean()
    .exec();
  const raw = (hospital?.registrationNumber ?? String(hospitalId))
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  const suffix = raw.slice(-4) || String(hospitalId).slice(-4).toUpperCase();
  return `H${suffix}`;
};

const allocateNextSequence = async (
  hospitalId: Types.ObjectId,
  categoryKey: string,
  count = 1,
  minStart?: number,
): Promise<number> => {
  const updated = await HospitalBedCounterModel.findOneAndUpdate(
    { hospitalId, categoryKey },
    { $inc: { seq: count } },
    { upsert: true, returnDocument: 'after' },
  ).exec();

  if (minStart && updated.seq - count + 1 < minStart) {
    const bumped = await HospitalBedCounterModel.findOneAndUpdate(
      { hospitalId, categoryKey, seq: { $lt: minStart + count - 1 } },
      { $set: { seq: minStart + count - 1 } },
      { returnDocument: 'after' },
    ).exec();
    if (bumped) return bumped.seq - count + 1;
  }
  return updated.seq - count + 1;
};

export const reclaimExpiredReservations = async (hospitalId: Types.ObjectId) => {
  const now = new Date();
  await HospitalBedModel.updateMany(
    {
      hospitalId,
      isRetired: { $ne: true },
      status: 'RESERVED',
      reservationExpiresAt: { $lte: now },
    },
    {
      $set: { status: 'AVAILABLE', lastVerifiedAt: now },
      $unset: { reservedByEmergencyId: 1, reservationExpiresAt: 1 },
      $push: {
        history: {
          status: 'AVAILABLE',
          previousStatus: 'RESERVED',
          action: 'RESERVATION_EXPIRED',
          changedAt: now,
          reason: 'Reservation expired automatically',
        },
      },
    },
  ).exec();
};

export const syncResourceSummaryFromBeds = async (hospitalId: Types.ObjectId) => {
  const now = new Date();
  const beds = await HospitalBedModel.find({
    hospitalId,
    isRetired: { $ne: true },
  })
    .select('bedType status reservationExpiresAt oxygenSupport ventilatorCompatible')
    .lean()
    .exec();

  const summary: Record<string, number> = {
    total_beds: beds.length,
    available_beds: 0,
    occupied_beds: 0,
    reserved_beds: 0,
    cleaning_beds: 0,
    maintenance_beds: 0,
    unavailable_beds: 0,
    oxygen_supported_beds: 0,
    ventilator_compatible_beds: 0,
  };

  for (const bed of beds) {
    const effectiveStatus: BedStatus =
      bed.status === 'RESERVED' && bed.reservationExpiresAt && bed.reservationExpiresAt <= now
        ? 'AVAILABLE'
        : bed.status;

    if (effectiveStatus === 'AVAILABLE') {
      summary.available_beds = (summary.available_beds ?? 0) + 1;
      const typeKey = `available_${bed.bedType.toLowerCase()}_beds`;
      summary[typeKey] = (summary[typeKey] ?? 0) + 1;
      if (bed.oxygenSupport) summary.oxygen_supported_beds = (summary.oxygen_supported_beds ?? 0) + 1;
      if (bed.ventilatorCompatible) summary.ventilator_compatible_beds = (summary.ventilator_compatible_beds ?? 0) + 1;
    } else if (effectiveStatus === 'OCCUPIED') {
      summary.occupied_beds = (summary.occupied_beds ?? 0) + 1;
    } else if (effectiveStatus === 'RESERVED') {
      summary.reserved_beds = (summary.reserved_beds ?? 0) + 1;
    } else if (effectiveStatus === 'CLEANING') {
      summary.cleaning_beds = (summary.cleaning_beds ?? 0) + 1;
    } else if (effectiveStatus === 'MAINTENANCE') {
      summary.maintenance_beds = (summary.maintenance_beds ?? 0) + 1;
    } else if (effectiveStatus === 'UNAVAILABLE') {
      summary.unavailable_beds = (summary.unavailable_beds ?? 0) + 1;
    }
  }

  await HospitalModel.findByIdAndUpdate(hospitalId, {
    $set: { resourceSummary: summary },
  }).exec();

  return summary;
};

export const getHospitalBedSummary = async (hospitalId: string) => {
  const hid = oid(hospitalId, 'hospital');
  await reclaimExpiredReservations(hid);

  const beds = await HospitalBedModel.find({
    hospitalId: hid,
    isRetired: { $ne: true },
  })
    .select('bedType status oxygenSupport ventilatorCompatible updatedAt')
    .lean()
    .exec();

  const byCategory: Record<string, {
    total: number;
    available: number;
    reserved: number;
    occupied: number;
    cleaning: number;
    maintenance: number;
    unavailable: number;
  }> = {};

  let available = 0;
  let reserved = 0;
  let occupied = 0;
  let cleaning = 0;
  let maintenance = 0;
  let unavailable = 0;
  let lastUpdatedAt: Date | null = null;

  for (const bed of beds) {
    let bucket = byCategory[bed.bedType];
    if (!bucket) {
      bucket = {
        total: 0,
        available: 0,
        reserved: 0,
        occupied: 0,
        cleaning: 0,
        maintenance: 0,
        unavailable: 0,
      };
      byCategory[bed.bedType] = bucket;
    }
    bucket.total += 1;
    if (bed.status === 'AVAILABLE') { available += 1; bucket.available += 1; }
    else if (bed.status === 'RESERVED') { reserved += 1; bucket.reserved += 1; }
    else if (bed.status === 'OCCUPIED') { occupied += 1; bucket.occupied += 1; }
    else if (bed.status === 'CLEANING') { cleaning += 1; bucket.cleaning += 1; }
    else if (bed.status === 'MAINTENANCE') { maintenance += 1; bucket.maintenance += 1; }
    else { unavailable += 1; bucket.unavailable += 1; }

    if (bed.updatedAt && (!lastUpdatedAt || bed.updatedAt > lastUpdatedAt)) {
      lastUpdatedAt = bed.updatedAt;
    }
  }

  const total = beds.length;
  const occupancyPercent = total > 0 ? Math.round(((occupied + reserved) / total) * 100) : 0;

  return {
    total,
    available,
    reserved,
    occupied,
    cleaning,
    maintenance,
    unavailable,
    occupancyPercent,
    byCategory,
    updatedAt: (lastUpdatedAt ?? new Date()).toISOString(),
  };
};

export interface ListBedFilters {
  search?: string;
  departmentId?: string;
  bedType?: string;
  floor?: string;
  ward?: string;
  status?: string;
  oxygenSupport?: boolean;
  ventilatorCompatible?: boolean;
  includeRetired?: boolean;
}

export const listHospitalBeds = async (hospitalId: string, filters: ListBedFilters = {}) => {
  const hid = oid(hospitalId, 'hospital');
  await reclaimExpiredReservations(hid);

  const query: Record<string, unknown> = { hospitalId: hid };
  if (!filters.includeRetired) query.isRetired = { $ne: true };
  if (filters.departmentId && Types.ObjectId.isValid(filters.departmentId)) {
    query.departmentId = new Types.ObjectId(filters.departmentId);
  }
  if (filters.bedType) query.bedType = filters.bedType;
  if (filters.status) query.status = filters.status;
  if (filters.floor) query.floor = filters.floor;
  if (filters.ward) query.ward = filters.ward;
  if (typeof filters.oxygenSupport === 'boolean') query.oxygenSupport = filters.oxygenSupport;
  if (typeof filters.ventilatorCompatible === 'boolean') query.ventilatorCompatible = filters.ventilatorCompatible;
  if (filters.search?.trim()) {
    const escaped = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    query.$or = [
      { bedCode: regex },
      { bedUid: regex },
      { displayName: regex },
      { ward: regex },
      { roomNumber: regex },
      { departmentName: regex },
    ];
  }

  const [items, summary] = await Promise.all([
    HospitalBedModel.find(query).sort({ bedType: 1, bedCode: 1 }).lean().exec(),
    getHospitalBedSummary(hospitalId),
  ]);

  return { items, summary };
};

export const getHospitalBedById = async (hospitalId: string, bedId: string) => {
  const hid = oid(hospitalId, 'hospital');
  const bid = oid(bedId, 'bed');
  await reclaimExpiredReservations(hid);

  const bed = await HospitalBedModel.findOne({ _id: bid, hospitalId: hid }).lean().exec();
  if (!bed) throw new AppError('NOT_FOUND', 'Bed not found.', 404);
  return bed;
};

export const resolveHospitalBedByQr = async (
  hospitalId: string,
  tokenOrCode: string,
  actorId?: string,
) => {
  const hid = oid(hospitalId, 'hospital');
  await reclaimExpiredReservations(hid);

  const trimmed = tokenOrCode.trim();
  if (!trimmed) throw new AppError('INVALID_QR', 'Invalid or empty QR identifier.', 400);

  // Extract token if a full URL was passed
  let lookup = trimmed;
  const qrParamMatch = trimmed.match(/[?&]qr=([^&]+)/i);
  if (qrParamMatch?.[1]) {
    lookup = decodeURIComponent(qrParamMatch[1]);
  } else if (trimmed.includes('/')) {
    const lastSegment = trimmed.split('/').filter(Boolean).pop();
    if (lastSegment) lookup = lastSegment;
  }

  const bed = await HospitalBedModel.findOne({
    $or: [{ qrToken: lookup }, { bedUid: lookup }, { hospitalId: hid, bedCode: lookup }],
  }).lean().exec();

  if (!bed) {
    throw new AppError('INVALID_QR', 'No bed matches this QR code or bed identifier.', 404);
  }
  if (String(bed.hospitalId) !== String(hid)) {
    throw new AppError('FORBIDDEN', 'This bed belongs to another hospital.', 403);
  }
  if (bed.isRetired) {
    throw new AppError('BED_RETIRED', `Bed ${bed.bedCode} has been retired.`, 410);
  }
  if (bed.qrToken === lookup && bed.qrStatus === 'REVOKED') {
    throw new AppError('QR_REVOKED', 'This QR code has been revoked. Generate a new label.', 410);
  }

  // Record audit scan without mutating bed status
  await HospitalBedModel.updateOne(
    { _id: bed._id, hospitalId: hid },
    {
      $push: {
        history: {
          status: bed.status,
          previousStatus: bed.status,
          action: 'QR_SCANNED',
          changedAt: new Date(),
          actorId: actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : hid,
          reason: 'Bed QR scanned for inspection',
        },
      },
    },
  ).exec();

  return bed;
};

export const createHospitalBed = async (
  hospitalId: string,
  input: z.infer<typeof S.bedCreateSchema>,
  actorId?: string,
) => {
  const hid = oid(hospitalId, 'hospital');
  const actor = actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : hid;
  const now = new Date();
  const initialStatus = input.status ?? 'AVAILABLE';

  let bedCode = input.bedCode?.trim().toUpperCase();
  if (!bedCode) {
    const shortCode = await deriveHospitalShortCode(hid);
    const catCode = CATEGORY_SHORT_CODES[input.bedType] ?? 'BED';
    const seq = await allocateNextSequence(hid, catCode, 1);
    bedCode = `RSQ-${shortCode}-${catCode}-${String(seq).padStart(3, '0')}`;
  }

  const qrToken = generateQrToken();
  const bedUid = `bed_${randomUUID()}`;

  try {
    const bed = await HospitalBedModel.create({
      hospitalId: hid,
      bedUid,
      bedCode,
      displayName: input.displayName ?? bedCode,
      bedType: input.bedType,
      customCategory: input.customCategory,
      ...(input.departmentId ? { departmentId: oid(input.departmentId, 'department') } : {}),
      departmentName: input.departmentName,
      building: input.building,
      floor: input.floor,
      ward: input.ward,
      roomNumber: input.roomNumber,
      status: initialStatus,
      oxygenSupport: input.oxygenSupport ?? input.bedType === 'OXYGEN_SUPPORTED',
      ventilatorCompatible: input.ventilatorCompatible ?? false,
      equipment: input.equipment ?? [],
      accessibilityFeatures: input.accessibilityFeatures ?? [],
      notes: input.notes,
      qrToken,
      qrStatus: 'ACTIVE',
      qrVersion: 1,
      qrGeneratedAt: now,
      qrHistory: [{
        qrToken,
        version: 1,
        action: 'GENERATED',
        changedAt: now,
        actorId: actor,
        reason: 'Initial QR code generated at bed creation',
      }],
      identificationHistory: [{
        bedCode,
        displayName: input.displayName ?? bedCode,
        changedAt: now,
        actorId: actor,
        reason: 'Initial bed identification',
      }],
      lastVerifiedAt: now,
      history: [{
        status: initialStatus,
        action: 'CREATED',
        changedAt: now,
        actorId: actor,
        reason: 'Bed created',
      }],
    });

    await syncResourceSummaryFromBeds(hid);
    broadcastEvent(`hospital:${hospitalId}`, 'hospital:capacity-updated', { bedId: String(bed._id) });
    return bed.toObject();
  } catch (err: unknown) {
    if (typeof err === 'object' && err !== null && 'code' in err && err.code === 11000) {
      throw new AppError('DUPLICATE_BED', `Bed ${bedCode} already exists.`, 409);
    }
    throw err;
  }
};

export const bulkCreateHospitalBeds = async (
  hospitalId: string,
  input: z.infer<typeof S.bedBulkCreateSchema>,
  actorId?: string,
) => {
  const hid = oid(hospitalId, 'hospital');
  const actor = actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : hid;
  const now = new Date();
  const shortCode = await deriveHospitalShortCode(hid);
  const catCode = CATEGORY_SHORT_CODES[input.bedType] ?? 'BED';
  const startSeq = await allocateNextSequence(hid, catCode, input.count, input.startNumber);

  const docs = Array.from({ length: input.count }, (_, idx) => {
    const num = startSeq + idx;
    const padded = String(num).padStart(3, '0');
    const bedCode = input.prefix?.trim()
      ? `${input.prefix.trim().toUpperCase()}-${padded}`
      : `RSQ-${shortCode}-${catCode}-${padded}`;
    const qrToken = generateQrToken();

    return {
      hospitalId: hid,
      bedUid: `bed_${randomUUID()}`,
      bedCode,
      displayName: bedCode,
      bedType: input.bedType,
      customCategory: input.customCategory,
      ...(input.departmentId ? { departmentId: oid(input.departmentId, 'department') } : {}),
      departmentName: input.departmentName,
      building: input.building,
      floor: input.floor,
      ward: input.ward,
      roomNumber: input.roomNumber,
      status: 'AVAILABLE' as const,
      oxygenSupport: input.oxygenSupport ?? input.bedType === 'OXYGEN_SUPPORTED',
      ventilatorCompatible: input.ventilatorCompatible ?? false,
      equipment: input.equipment ?? [],
      accessibilityFeatures: input.accessibilityFeatures ?? [],
      notes: input.notes,
      qrToken,
      qrStatus: 'ACTIVE' as const,
      qrVersion: 1,
      qrGeneratedAt: now,
      qrHistory: [{
        qrToken,
        version: 1,
        action: 'GENERATED' as const,
        changedAt: now,
        actorId: actor,
        reason: 'Generated during bulk bed creation',
      }],
      identificationHistory: [{
        bedCode,
        displayName: bedCode,
        changedAt: now,
        actorId: actor,
        reason: 'Bulk bed creation',
      }],
      lastVerifiedAt: now,
      history: [{
        status: 'AVAILABLE' as const,
        action: 'CREATED',
        changedAt: now,
        actorId: actor,
        reason: 'Bulk bed creation',
      }],
    };
  });

  try {
    const created = await HospitalBedModel.insertMany(docs, { ordered: true });
    await syncResourceSummaryFromBeds(hid);
    broadcastEvent(`hospital:${hospitalId}`, 'hospital:capacity-updated', { createdCount: created.length });
    return { items: created.map((b) => b.toObject()), count: created.length };
  } catch (err: unknown) {
    if (typeof err === 'object' && err !== null && 'code' in err && err.code === 11000) {
      throw new AppError('DUPLICATE_BED', 'One or more generated bed codes already exist in this hospital.', 409);
    }
    throw err;
  }
};

export const updateHospitalBed = async (
  hospitalId: string,
  bedId: string,
  input: z.infer<typeof S.bedUpdateSchema>,
  actorId?: string,
) => {
  const hid = oid(hospitalId, 'hospital');
  const bid = oid(bedId, 'bed');
  const actor = actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : hid;
  const now = new Date();

  const existing = await HospitalBedModel.findOne({ _id: bid, hospitalId: hid, isRetired: { $ne: true } }).lean().exec();
  if (!existing) throw new AppError('NOT_FOUND', 'Bed not found.', 404);

  const setFields: Record<string, unknown> = { lastVerifiedAt: now };
  const unsetFields: Record<string, unknown> = {};

  if (input.displayName !== undefined) setFields.displayName = input.displayName;
  if (input.bedType !== undefined) setFields.bedType = input.bedType;
  if (input.customCategory !== undefined) setFields.customCategory = input.customCategory;
  if (input.departmentId === null) unsetFields.departmentId = 1;
  else if (input.departmentId !== undefined) setFields.departmentId = oid(input.departmentId, 'department');
  if (input.departmentName !== undefined) setFields.departmentName = input.departmentName;
  if (input.building !== undefined) setFields.building = input.building;
  if (input.floor !== undefined) setFields.floor = input.floor;
  if (input.ward !== undefined) setFields.ward = input.ward;
  if (input.roomNumber !== undefined) setFields.roomNumber = input.roomNumber;
  if (input.oxygenSupport !== undefined) setFields.oxygenSupport = input.oxygenSupport;
  if (input.ventilatorCompatible !== undefined) setFields.ventilatorCompatible = input.ventilatorCompatible;
  if (input.equipment !== undefined) setFields.equipment = input.equipment;
  if (input.accessibilityFeatures !== undefined) setFields.accessibilityFeatures = input.accessibilityFeatures;
  if (input.notes !== undefined) setFields.notes = input.notes;

  const pushFields: Record<string, unknown> = {
    history: {
      status: existing.status,
      previousStatus: existing.status,
      action: 'EDITED',
      changedAt: now,
      actorId: actor,
      reason: input.reason ?? 'Bed configuration updated',
    },
  };

  if (input.displayName !== undefined && input.displayName !== existing.displayName) {
    pushFields.identificationHistory = {
      bedCode: existing.bedCode,
      displayName: input.displayName,
      changedAt: now,
      actorId: actor,
      reason: input.reason ?? 'Display label updated',
    };
  }

  const updated = await HospitalBedModel.findOneAndUpdate(
    { _id: bid, hospitalId: hid, isRetired: { $ne: true } },
    {
      $set: setFields,
      ...(Object.keys(unsetFields).length ? { $unset: unsetFields } : {}),
      $push: pushFields,
    },
    { returnDocument: 'after' },
  ).lean().exec();

  await syncResourceSummaryFromBeds(hid);
  broadcastEvent(`hospital:${hospitalId}`, 'hospital:bed-updated', updated);
  return updated;
};

export const reserveHospitalBed = async (
  hospitalId: string,
  bedId: string,
  input: z.infer<typeof S.bedReserveSchema>,
  actorId?: string,
) => {
  const hid = oid(hospitalId, 'hospital');
  const bid = oid(bedId, 'bed');
  const eid = oid(input.emergencyRequestId, 'emergency');
  const actor = actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : hid;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + input.expiresInMinutes * 60_000);

  const reserved = await HospitalBedModel.findOneAndUpdate(
    {
      _id: bid,
      hospitalId: hid,
      isRetired: { $ne: true },
      $or: [
        { status: 'AVAILABLE' },
        { status: 'RESERVED', reservationExpiresAt: { $lte: now } },
      ],
    },
    {
      $set: {
        status: 'RESERVED',
        reservedByEmergencyId: eid,
        reservationExpiresAt: expiresAt,
        lastVerifiedAt: now,
      },
      $push: {
        history: {
          status: 'RESERVED',
          previousStatus: 'AVAILABLE',
          action: 'RESERVED',
          changedAt: now,
          actorId: actor,
          emergencyRequestId: eid,
          reason: input.reason ?? `Reserved for emergency ${eid}`,
        },
      },
    },
    { returnDocument: 'after' },
  ).lean().exec();

  if (!reserved) {
    throw new AppError('BED_UNAVAILABLE', 'Bed is already reserved, occupied, or unavailable.', 409);
  }
  await syncResourceSummaryFromBeds(hid);
  broadcastEvent(`hospital:${hospitalId}`, 'hospital:bed-reserved', reserved);
  return reserved;
};

export const extendBedReservation = async (
  hospitalId: string,
  bedId: string,
  input: z.infer<typeof S.bedReservationExtendSchema>,
  actorId?: string,
) => {
  const hid = oid(hospitalId, 'hospital');
  const bid = oid(bedId, 'bed');
  const actor = actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : hid;
  const now = new Date();

  const existing = await HospitalBedModel.findOne({
    _id: bid,
    hospitalId: hid,
    isRetired: { $ne: true },
    status: 'RESERVED',
  }).lean().exec();

  if (!existing) {
    throw new AppError('INVALID_BED_STATE', 'Only an actively reserved bed can be extended.', 409);
  }
  const baseTime = existing.reservationExpiresAt && existing.reservationExpiresAt > now
    ? existing.reservationExpiresAt.getTime()
    : now.getTime();
  const nextExpiry = new Date(baseTime + input.additionalMinutes * 60_000);

  const updated = await HospitalBedModel.findOneAndUpdate(
    { _id: bid, hospitalId: hid, status: 'RESERVED', isRetired: { $ne: true } },
    {
      $set: { reservationExpiresAt: nextExpiry, lastVerifiedAt: now },
      $push: {
        history: {
          status: 'RESERVED',
          previousStatus: 'RESERVED',
          action: 'RESERVATION_EXTENDED',
          changedAt: now,
          actorId: actor,
          reason: input.reason ?? `Extended by ${input.additionalMinutes} minutes`,
        },
      },
    },
    { returnDocument: 'after' },
  ).lean().exec();

  if (!updated) throw new AppError('INVALID_BED_STATE', 'Bed reservation could not be extended.', 409);
  broadcastEvent(`hospital:${hospitalId}`, 'hospital:bed-updated', updated);
  return updated;
};

export const cancelBedReservation = async (
  hospitalId: string,
  bedId: string,
  reason?: string,
  actorId?: string,
) => {
  const hid = oid(hospitalId, 'hospital');
  const bid = oid(bedId, 'bed');
  const actor = actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : hid;
  const now = new Date();

  const updated = await HospitalBedModel.findOneAndUpdate(
    { _id: bid, hospitalId: hid, status: 'RESERVED', isRetired: { $ne: true } },
    {
      $set: { status: 'AVAILABLE', lastVerifiedAt: now },
      $unset: { reservedByEmergencyId: 1, reservationExpiresAt: 1 },
      $push: {
        history: {
          status: 'AVAILABLE',
          previousStatus: 'RESERVED',
          action: 'RESERVATION_CANCELLED',
          changedAt: now,
          actorId: actor,
          reason: reason ?? 'Reservation cancelled',
        },
      },
    },
    { returnDocument: 'after' },
  ).lean().exec();

  if (!updated) throw new AppError('INVALID_BED_STATE', 'Bed is not currently reserved.', 409);
  await syncResourceSummaryFromBeds(hid);
  broadcastEvent(`hospital:${hospitalId}`, 'hospital:capacity-updated', updated);
  return updated;
};

export const allocateHospitalBed = async (
  hospitalId: string,
  bedId: string,
  input: z.infer<typeof S.bedAllocateSchema>,
  actorId?: string,
) => {
  const hid = oid(hospitalId, 'hospital');
  const bid = oid(bedId, 'bed');
  const actor = actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : hid;
  const now = new Date();
  const eid = input.emergencyRequestId ? oid(input.emergencyRequestId, 'emergency') : undefined;

  const updated = await HospitalBedModel.findOneAndUpdate(
    {
      _id: bid,
      hospitalId: hid,
      isRetired: { $ne: true },
      status: { $in: ['AVAILABLE', 'RESERVED'] },
    },
    {
      $set: {
        status: 'OCCUPIED',
        allocatedPatientLabel: input.patientLabel,
        allocatedTemporaryPatientId: input.temporaryPatientId,
        allocatedAt: now,
        lastVerifiedAt: now,
        ...(eid ? { allocatedEmergencyId: eid } : {}),
      },
      $unset: { reservedByEmergencyId: 1, reservationExpiresAt: 1 },
      $push: {
        history: {
          status: 'OCCUPIED',
          action: 'ALLOCATED',
          changedAt: now,
          actorId: actor,
          emergencyRequestId: eid,
          patientLabel: input.patientLabel,
          reason: input.reason ?? `Patient allocated: ${input.patientLabel}`,
        },
      },
    },
    { returnDocument: 'after' },
  ).lean().exec();

  if (!updated) {
    throw new AppError('BED_UNAVAILABLE', 'Bed cannot be allocated because it is already occupied, cleaning, or unavailable.', 409);
  }
  await syncResourceSummaryFromBeds(hid);
  broadcastEvent(`hospital:${hospitalId}`, 'hospital:capacity-updated', updated);
  return updated;
};

export const transferHospitalBedPatient = async (
  hospitalId: string,
  sourceBedId: string,
  input: z.infer<typeof S.bedTransferSchema>,
  actorId?: string,
) => {
  const hid = oid(hospitalId, 'hospital');
  const sourceId = oid(sourceBedId, 'source bed');
  const targetId = oid(input.targetBedId, 'target bed');
  if (String(sourceId) === String(targetId)) {
    throw new AppError('INVALID_TRANSFER', 'Source and target beds must be different.', 400);
  }
  const actor = actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : hid;
  const now = new Date();

  const source = await HospitalBedModel.findOne({
    _id: sourceId,
    hospitalId: hid,
    status: 'OCCUPIED',
    isRetired: { $ne: true },
  }).lean().exec();
  if (!source) {
    throw new AppError('INVALID_BED_STATE', 'Source bed must be occupied to transfer a patient.', 409);
  }

  // Atomically claim the target bed first
  const target = await HospitalBedModel.findOneAndUpdate(
    {
      _id: targetId,
      hospitalId: hid,
      isRetired: { $ne: true },
      status: { $in: ['AVAILABLE', 'RESERVED'] },
    },
    {
      $set: {
        status: 'OCCUPIED',
        allocatedPatientLabel: source.allocatedPatientLabel ?? 'Transferred Patient',
        allocatedTemporaryPatientId: source.allocatedTemporaryPatientId,
        allocatedAt: now,
        lastVerifiedAt: now,
        ...(source.allocatedEmergencyId ? { allocatedEmergencyId: source.allocatedEmergencyId } : {}),
      },
      $unset: { reservedByEmergencyId: 1, reservationExpiresAt: 1 },
      $push: {
        history: {
          status: 'OCCUPIED',
          action: 'TRANSFERRED_IN',
          changedAt: now,
          actorId: actor,
          emergencyRequestId: source.allocatedEmergencyId,
          patientLabel: source.allocatedPatientLabel,
          reason: input.reason ?? `Transferred from ${source.bedCode}`,
        },
      },
    },
    { returnDocument: 'after' },
  ).lean().exec();

  if (!target) {
    throw new AppError('BED_UNAVAILABLE', 'Target bed is not available for transfer.', 409);
  }

  // Transition source bed to CLEANING
  const releasedSource = await HospitalBedModel.findOneAndUpdate(
    { _id: sourceId, hospitalId: hid, status: 'OCCUPIED' },
    {
      $set: { status: 'CLEANING', lastVerifiedAt: now },
      $unset: {
        allocatedEmergencyId: 1,
        allocatedPatientLabel: 1,
        allocatedTemporaryPatientId: 1,
        allocatedAt: 1,
      },
      $push: {
        history: {
          status: 'CLEANING',
          previousStatus: 'OCCUPIED',
          action: 'TRANSFERRED_OUT',
          changedAt: now,
          actorId: actor,
          reason: input.reason ?? `Patient transferred to ${target.bedCode}`,
        },
      },
    },
    { returnDocument: 'after' },
  ).lean().exec();

  await syncResourceSummaryFromBeds(hid);
  broadcastEvent(`hospital:${hospitalId}`, 'hospital:capacity-updated', {
    sourceBed: releasedSource,
    targetBed: target,
  });

  return { sourceBed: releasedSource, targetBed: target };
};

export const releaseHospitalBed = async (
  hospitalId: string,
  bedId: string,
  input: z.infer<typeof S.bedReleaseSchema>,
  actorId?: string,
) => {
  const hid = oid(hospitalId, 'hospital');
  const bid = oid(bedId, 'bed');
  const actor = actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : hid;
  const now = new Date();

  const updated = await HospitalBedModel.findOneAndUpdate(
    { _id: bid, hospitalId: hid, status: 'OCCUPIED', isRetired: { $ne: true } },
    {
      $set: {
        status: input.nextStatus,
        lastVerifiedAt: now,
        ...(input.nextStatus === 'AVAILABLE' ? { lastCleanedAt: now } : {}),
      },
      $unset: {
        allocatedEmergencyId: 1,
        allocatedPatientLabel: 1,
        allocatedTemporaryPatientId: 1,
        allocatedAt: 1,
      },
      $push: {
        history: {
          status: input.nextStatus,
          previousStatus: 'OCCUPIED',
          action: 'RELEASED',
          changedAt: now,
          actorId: actor,
          reason: input.reason ?? `Bed released (${input.nextStatus.toLowerCase()})`,
        },
      },
    },
    { returnDocument: 'after' },
  ).lean().exec();

  if (!updated) throw new AppError('INVALID_BED_STATE', 'Only an occupied bed can be released.', 409);
  await syncResourceSummaryFromBeds(hid);
  broadcastEvent(`hospital:${hospitalId}`, 'hospital:capacity-updated', updated);
  return updated;
};

export const updateHospitalBedStatus = async (
  hospitalId: string,
  bedId: string,
  input: z.infer<typeof S.bedStatusUpdateSchema>,
  actorId?: string,
) => {
  const hid = oid(hospitalId, 'hospital');
  const bid = oid(bedId, 'bed');
  const actor = actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : hid;
  const now = new Date();

  const current = await HospitalBedModel.findOne({ _id: bid, hospitalId: hid, isRetired: { $ne: true } }).lean().exec();
  if (!current) throw new AppError('NOT_FOUND', 'Bed not found.', 404);

  if (current.status !== input.status && !VALID_BED_TRANSITIONS[current.status].includes(input.status)) {
    throw new AppError(
      'INVALID_BED_TRANSITION',
      `Cannot transition bed from ${current.status} to ${input.status}.`,
      400,
    );
  }

  const setFields: Record<string, unknown> = {
    status: input.status,
    lastVerifiedAt: now,
  };
  const unsetFields: Record<string, unknown> = {};
  if (input.status === 'OCCUPIED') {
    if (input.allocatedEmergencyId) setFields.allocatedEmergencyId = oid(input.allocatedEmergencyId, 'emergency');
    if (input.allocatedPatientLabel) setFields.allocatedPatientLabel = input.allocatedPatientLabel;
    if (input.allocatedTemporaryPatientId) setFields.allocatedTemporaryPatientId = input.allocatedTemporaryPatientId;
    setFields.allocatedAt = now;
    unsetFields.reservedByEmergencyId = 1;
    unsetFields.reservationExpiresAt = 1;
  } else if (input.status === 'AVAILABLE') {
    setFields.lastCleanedAt = now;
    unsetFields.reservedByEmergencyId = 1;
    unsetFields.reservationExpiresAt = 1;
    unsetFields.allocatedEmergencyId = 1;
    unsetFields.allocatedPatientLabel = 1;
    unsetFields.allocatedTemporaryPatientId = 1;
    unsetFields.allocatedAt = 1;
  } else if (input.status === 'CLEANING' || input.status === 'MAINTENANCE' || input.status === 'UNAVAILABLE') {
    unsetFields.reservedByEmergencyId = 1;
    unsetFields.reservationExpiresAt = 1;
    unsetFields.allocatedEmergencyId = 1;
    unsetFields.allocatedPatientLabel = 1;
    unsetFields.allocatedTemporaryPatientId = 1;
    unsetFields.allocatedAt = 1;
  }

  const updated = await HospitalBedModel.findOneAndUpdate(
    { _id: bid, hospitalId: hid, status: current.status, isRetired: { $ne: true } },
    {
      $set: setFields,
      ...(Object.keys(unsetFields).length ? { $unset: unsetFields } : {}),
      $push: {
        history: {
          status: input.status,
          previousStatus: current.status,
          action: 'STATUS_CHANGE',
          changedAt: now,
          actorId: actor,
          reason: input.reason ?? `Status updated from ${current.status} to ${input.status}`,
        },
      },
    },
    { returnDocument: 'after' },
  ).lean().exec();

  if (!updated) throw new AppError('CONFLICT', 'Bed status changed concurrently. Please refresh.', 409);
  await syncResourceSummaryFromBeds(hid);
  broadcastEvent(`hospital:${hospitalId}`, 'hospital:capacity-updated', updated);
  return updated;
};

export const regenerateBedQr = async (
  hospitalId: string,
  bedId: string,
  reason?: string,
  actorId?: string,
) => {
  const hid = oid(hospitalId, 'hospital');
  const bid = oid(bedId, 'bed');
  const actor = actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : hid;
  const now = new Date();
  const nextToken = generateQrToken();

  const existing = await HospitalBedModel.findOne({ _id: bid, hospitalId: hid, isRetired: { $ne: true } }).lean().exec();
  if (!existing) throw new AppError('NOT_FOUND', 'Bed not found.', 404);

  const nextVersion = (existing.qrVersion ?? 1) + 1;
  const updated = await HospitalBedModel.findOneAndUpdate(
    { _id: bid, hospitalId: hid, isRetired: { $ne: true } },
    {
      $set: {
        qrToken: nextToken,
        qrStatus: 'ACTIVE',
        qrVersion: nextVersion,
        qrGeneratedAt: now,
      },
      $push: {
        qrHistory: {
          qrToken: nextToken,
          version: nextVersion,
          action: 'REGENERATED',
          changedAt: now,
          actorId: actor,
          reason: reason ?? 'QR regenerated by hospital staff',
        },
        history: {
          status: existing.status,
          previousStatus: existing.status,
          action: 'QR_REGENERATED',
          changedAt: now,
          actorId: actor,
          reason: reason ?? 'QR regenerated',
        },
      },
    },
    { returnDocument: 'after' },
  ).lean().exec();

  broadcastEvent(`hospital:${hospitalId}`, 'hospital:bed-updated', updated);
  return updated;
};

export const revokeBedQr = async (
  hospitalId: string,
  bedId: string,
  reason?: string,
  actorId?: string,
) => {
  const hid = oid(hospitalId, 'hospital');
  const bid = oid(bedId, 'bed');
  const actor = actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : hid;
  const now = new Date();

  const existing = await HospitalBedModel.findOne({ _id: bid, hospitalId: hid, isRetired: { $ne: true } }).lean().exec();
  if (!existing) throw new AppError('NOT_FOUND', 'Bed not found.', 404);

  const updated = await HospitalBedModel.findOneAndUpdate(
    { _id: bid, hospitalId: hid, isRetired: { $ne: true } },
    {
      $set: { qrStatus: 'REVOKED' },
      $push: {
        qrHistory: {
          qrToken: existing.qrToken,
          version: existing.qrVersion ?? 1,
          action: 'REVOKED',
          changedAt: now,
          actorId: actor,
          reason: reason ?? 'QR revoked by hospital staff',
        },
        history: {
          status: existing.status,
          previousStatus: existing.status,
          action: 'QR_REVOKED',
          changedAt: now,
          actorId: actor,
          reason: reason ?? 'QR revoked',
        },
      },
    },
    { returnDocument: 'after' },
  ).lean().exec();

  broadcastEvent(`hospital:${hospitalId}`, 'hospital:bed-updated', updated);
  return updated;
};

export const retireHospitalBed = async (
  hospitalId: string,
  bedId: string,
  reason: string,
  actorId?: string,
) => {
  const hid = oid(hospitalId, 'hospital');
  const bid = oid(bedId, 'bed');
  const actor = actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : hid;
  const now = new Date();

  const existing = await HospitalBedModel.findOne({ _id: bid, hospitalId: hid, isRetired: { $ne: true } }).lean().exec();
  if (!existing) throw new AppError('NOT_FOUND', 'Bed not found.', 404);

  if (existing.status === 'OCCUPIED' || existing.status === 'RESERVED') {
    throw new AppError(
      'BED_ACTIVE_ALLOCATION',
      'Cannot retire an occupied or reserved bed. Release or cancel the allocation first.',
      409,
    );
  }

  const retired = await HospitalBedModel.findOneAndUpdate(
    {
      _id: bid,
      hospitalId: hid,
      isRetired: { $ne: true },
      status: { $nin: ['OCCUPIED', 'RESERVED'] },
    },
    {
      $set: {
        isRetired: true,
        status: 'UNAVAILABLE',
        qrStatus: 'REVOKED',
        retiredAt: now,
        retiredBy: actor,
        retirementReason: reason,
      },
      $push: {
        history: {
          status: 'UNAVAILABLE',
          previousStatus: existing.status,
          action: 'RETIRED',
          changedAt: now,
          actorId: actor,
          reason,
        },
      },
    },
    { returnDocument: 'after' },
  ).lean().exec();

  if (!retired) throw new AppError('BED_ACTIVE_ALLOCATION', 'Bed could not be retired.', 409);
  await syncResourceSummaryFromBeds(hid);
  broadcastEvent(`hospital:${hospitalId}`, 'hospital:bed-retired', { bedId: String(retired._id) });
  return retired;
};
