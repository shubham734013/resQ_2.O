import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import { EmergencyRequestModel } from '../models/EmergencyRequest.js';
import { HospitalModel } from '../models/Hospital.js';
import { DispatchJobModel } from '../models/DispatchJob.js';
import { recordHospitalCoordinationEvent } from './hospitalCoordinationService.js';
import { TripModel } from '../models/Trip.js';
import { AmbulanceModel } from '../models/Ambulance.js';
import { GuestEmergencySessionModel } from '../models/GuestEmergencySession.js';
import { TrackingShareTokenModel } from '../models/TrackingShareToken.js';
import { FamilyProfileModel } from '../models/FamilyProfile.js';
import { EmergencyContactModel } from '../models/EmergencyContact.js';
import { MedicalIdModel } from '../models/MedicalId.js';
import { ScheduledTransportModel } from '../models/ScheduledTransport.js';
import { MedicalDocumentModel } from '../models/MedicalDocument.js';
import { SupportTicketModel } from '../models/SupportTicket.js';
import { UserModel, type UserDocument } from '../models/User.js';
import { broadcastEvent } from './realtimeService.js';
import { appCache } from '../utils/ttlCache.js';
import { encryptSecret, decryptSecret } from '../utils/secretEncryption.js';
import { AuthSessionModel } from '../models/AuthSession.js';
import { AppError } from '../utils/AppError.js';
import type { z } from 'zod';
import type * as S from '../schemas/userModules.js';
import type { quickSosSchema, updateEmergencyDetailsSchema } from '../schemas/emergency.js';

const oid = (value: string, label = 'id') => {
  if (!Types.ObjectId.isValid(value)) throw new AppError('INVALID_ID', `Invalid ${label}`, 400);
  return new Types.ObjectId(value);
};

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

const guestIpRequests = new Map<string, number[]>();
export const resetGuestSosRateLimits = () => guestIpRequests.clear();

const haversineMeters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const rad = (v: number) => (v * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
};

const selectNearestEligibleHospital = async (latitude: number, longitude: number, preferredHospitalId?: string) => {
  if (preferredHospitalId) {
    const preferred = await HospitalModel.findOne({
      _id: oid(preferredHospitalId, 'hospital'),
      accountStatus: 'ACTIVE',
      verificationStatus: 'VERIFIED',
    }).lean().exec();
    if (preferred) return preferred;
  }

  const hospitals = await HospitalModel.find({
    accountStatus: 'ACTIVE',
    verificationStatus: 'VERIFIED',
    emergencyAvailability: { $in: ['AVAILABLE', 'LIMITED'] },
  }).lean().exec();

  if (!hospitals.length) {
    throw new AppError('NO_HOSPITAL_AVAILABLE', 'No active verified emergency hospital is currently available.', 503);
  }

  const ranked = hospitals
    .map((h) => {
      const coords = h.location?.coordinates;
      const hLat = h.latitude ?? (Array.isArray(coords) ? coords[1] : undefined);
      const hLng = h.longitude ?? (Array.isArray(coords) ? coords[0] : undefined);
      const dist = typeof hLat === 'number' && typeof hLng === 'number'
        ? haversineMeters(latitude, longitude, hLat, hLng)
        : Number.MAX_SAFE_INTEGER;
      return { hospital: h, dist };
    })
    .sort((a, b) => a.dist - b.dist);

  return ranked[0]!.hospital;
};

export const createQuickSos = async (
  input: z.infer<typeof quickSosSchema>,
  context: { userId?: string; isGuest?: boolean; ip?: string },
) => {
  if (context.isGuest && context.ip) {
    const nowMs = Date.now();
    if (guestIpRequests.size > 10_000) {
      for (const [k, stamps] of guestIpRequests.entries()) {
        if (!stamps.some((t) => nowMs - t < 15 * 60_000)) guestIpRequests.delete(k);
      }
      if (guestIpRequests.size > 10_000) guestIpRequests.clear();
    }
    const recent = (guestIpRequests.get(context.ip) ?? []).filter((t) => nowMs - t < 15 * 60_000);
    if (recent.length >= 5) {
      guestIpRequests.set(context.ip, recent);
      throw new AppError('RATE_LIMITED', 'Too many guest SOS requests from this network. Call 112 directly for immediate assistance.', 429);
    }
    recent.push(nowMs);
    guestIpRequests.set(context.ip, recent);
  }

  if (input.idempotencyKey) {
    const idempotencyScope: Record<string, unknown> = context.userId
      ? { idempotencyKey: input.idempotencyKey, userId: oid(context.userId, 'user') }
      : { idempotencyKey: input.idempotencyKey, isGuest: true };
    const existing = await EmergencyRequestModel.findOne(idempotencyScope).lean().exec();
    if (existing) {
      return {
        id: String(existing._id),
        requestCode: existing.requestCode,
        status: existing.status,
        hospitalId: String(existing.hospitalId),
        ...(context.userId ? { pickupOtp: existing.pickupOtp } : {}),
        duplicate: true,
      };
    }
  }

  const hospital = await selectNearestEligibleHospital(input.latitude, input.longitude, input.hospitalId);
  let resolvedName = input.patientName;
  let resolvedPhone = input.patientPhone ?? input.callbackPhone;
  let resolvedAge = input.patientAge;

  if (input.familyProfileId && context.userId) {
    const family = await FamilyProfileModel.findOne({
      _id: oid(input.familyProfileId, 'familyProfile'),
      userId: oid(context.userId, 'user'),
    }).lean().exec();
    if (family) {
      resolvedName = resolvedName ?? family.name;
      resolvedPhone = resolvedPhone ?? family.emergencyContactPhone;
      resolvedAge = resolvedAge ?? family.age;
    }
  } else if (input.patientIdentityUnknown) {
    resolvedName = resolvedName ?? 'Unknown patient';
  } else if (!input.isForSomeoneElse && context.userId) {
    const user = await UserModel.findById(oid(context.userId, 'user')).select('name phone').lean().exec();
    if (user) {
      resolvedName = resolvedName ?? user.name;
      resolvedPhone = resolvedPhone ?? user.phone;
    }
  }

  const now = new Date();
  const requestCode = `SOS-${randomBytes(3).toString('hex').toUpperCase()}`;
  const pickupOtp = String(randomInt(100000, 1000000));

  const created = await EmergencyRequestModel.create({
    requestCode,
    ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
    ...(context.userId ? { userId: oid(context.userId, 'user') } : {}),
    isGuest: Boolean(context.isGuest),
    ...(input.callbackPhone ? { guestCallbackPhone: input.callbackPhone } : {}),
    hospitalId: hospital._id,
    situationType: input.situationType ?? 'Other Acute Situation',
    category: input.category ?? 'other',
    reportedAt: now,
    location: input.location ?? 'GPS coordinates shared',
    ...(input.landmark ? { landmark: input.landmark } : {}),
    latitude: input.latitude,
    longitude: input.longitude,
    ...(typeof input.requesterLatitude === 'number' ? { requesterLatitude: input.requesterLatitude } : {}),
    ...(typeof input.requesterLongitude === 'number' ? { requesterLongitude: input.requesterLongitude } : {}),
    isForSomeoneElse: input.isForSomeoneElse,
    patientIdentityUnknown: input.patientIdentityUnknown,
    ...(input.familyProfileId ? { familyProfileId: oid(input.familyProfileId, 'familyProfile') } : {}),
    ...(resolvedName ? { patientName: resolvedName } : {}),
    ...(resolvedPhone ? { patientPhone: resolvedPhone } : {}),
    ...(resolvedAge !== undefined ? { patientAge: resolvedAge } : {}),
    ...(input.accessibilityNeeds ? { accessibilityNeeds: input.accessibilityNeeds } : {}),
    ...(input.symptomsSummary ? { symptomsSummary: input.symptomsSummary } : {}),
    quickSos: true,
    acknowledgedAt: now,
    pickupOtp,
    status: 'AMBULANCE_COORDINATION',
    statusHistory: [
      {
        status: 'AMBULANCE_COORDINATION',
        changedAt: now,
        ...(context.userId ? { actorId: oid(context.userId, 'user') } : {}),
        actorRole: context.userId ? 'USER' : 'SYSTEM',
      },
    ],
  });

  await Promise.all([
    DispatchJobModel.create({
      emergencyRequestId: created._id,
      hospitalId: hospital._id,
      userId: context.userId ? oid(context.userId, 'user') : hospital._id,
      category: created.category ?? 'other',
      pickupLatitude: input.latitude,
      pickupLongitude: input.longitude,
      status: 'PENDING',
      generation: 1,
      attempts: [],
      events: [{ event: 'QUICK_SOS_CREATED', at: now, actorRole: context.userId ? 'USER' : 'SYSTEM' }],
    }),
    recordHospitalCoordinationEvent({
      emergencyId: String(created._id),
      type: 'EMERGENCY_RECEIVED',
    }),
  ]);

  let guestToken: string | undefined;
  if (context.isGuest) {
    guestToken = randomBytes(32).toString('hex');
    await GuestEmergencySessionModel.create({
      tokenHash: hashToken(guestToken),
      emergencyRequestId: created._id,
      callbackPhone: input.callbackPhone,
      requestIp: context.ip,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
  }

  broadcastEvent(`hospital:${hospital._id}`, 'hospital:incoming-patient', {
    emergencyRequestId: String(created._id),
    requestCode,
    status: created.status,
  });

  return {
    id: String(created._id),
    requestCode,
    status: created.status,
    hospitalId: String(hospital._id),
    hospitalName: hospital.name,
    pickupOtp,
    acknowledgedAt: now.toISOString(),
    ...(guestToken ? { guestToken } : {}),
  };
};

export const getGuestEmergencyStatus = async (guestToken: string) => {
  const session = await GuestEmergencySessionModel.findOne({
    tokenHash: hashToken(guestToken),
    expiresAt: { $gt: new Date() },
  }).lean().exec();
  if (!session) throw new AppError('INVALID_GUEST_SESSION', 'Guest emergency session is invalid or expired.', 404);
  const emergency = await EmergencyRequestModel.findById(session.emergencyRequestId).lean().exec();
  if (!emergency) throw new AppError('NOT_FOUND', 'Emergency request not found.', 404);
  const [hospital, trip] = await Promise.all([
    HospitalModel.findById(emergency.hospitalId).select('name address city phone').lean().exec(),
    TripModel.findOne({ emergencyRequestId: emergency._id }).sort({ createdAt: -1 }).lean().exec(),
  ]);
  const ambulance = trip?.ambulanceId
    ? await AmbulanceModel.findById(trip.ambulanceId).select('vehicleNumber ambulanceType currentLatitude currentLongitude locationUpdatedAt').lean().exec()
    : null;
  return {
    id: String(emergency._id),
    requestCode: emergency.requestCode,
    status: emergency.status,
    tripStatus: trip?.status ?? null,
    pickupOtp: emergency.pickupOtp,
    hospital: hospital ? { id: String(hospital._id), name: hospital.name, address: hospital.address, phone: hospital.phone } : null,
    ambulance: ambulance ? {
      vehicleNumber: ambulance.vehicleNumber,
      ambulanceType: ambulance.ambulanceType,
      latitude: ambulance.currentLatitude ?? null,
      longitude: ambulance.currentLongitude ?? null,
      locationUpdatedAt: ambulance.locationUpdatedAt ?? null,
    } : null,
  };
};

export const updateEmergencyDetails = async (
  userId: string,
  emergencyId: string,
  input: z.infer<typeof updateEmergencyDetailsSchema>,
) => {
  const updated = await EmergencyRequestModel.findOneAndUpdate(
    { _id: oid(emergencyId, 'emergency'), userId: oid(userId, 'user') },
    { $set: input },
    { returnDocument: 'after' },
  ).lean().exec();
  if (!updated) throw new AppError('NOT_FOUND', 'Emergency request not found.', 404);
  return updated;
};

// Live Tracking Share Tokens
export const createTrackingShareToken = async (
  userId: string,
  emergencyId: string,
  input: z.infer<typeof S.createTrackingShareSchema>,
) => {
  const emergency = await EmergencyRequestModel.findOne({
    _id: oid(emergencyId, 'emergency'),
    userId: oid(userId, 'user'),
  }).lean().exec();
  if (!emergency) throw new AppError('NOT_FOUND', 'Emergency request not found.', 404);

  const rawToken = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + input.expiresInMinutes * 60_000);
  const record = await TrackingShareTokenModel.create({
    tokenHash: hashToken(rawToken),
    emergencyRequestId: emergency._id,
    userId: oid(userId, 'user'),
    recipientLabel: input.recipientLabel,
    expiresAt,
  });

  return {
    id: String(record._id),
    shareToken: rawToken,
    expiresAt: expiresAt.toISOString(),
    recipientLabel: record.recipientLabel ?? null,
  };
};

export const listTrackingShareTokens = async (userId: string, emergencyId: string) => {
  const items = await TrackingShareTokenModel.find({
    userId: oid(userId, 'user'),
    emergencyRequestId: oid(emergencyId, 'emergency'),
  }).select('-tokenHash').sort({ createdAt: -1 }).lean().exec();
  return { items };
};

export const revokeTrackingShareToken = async (userId: string, tokenId: string) => {
  const updated = await TrackingShareTokenModel.findOneAndUpdate(
    { _id: oid(tokenId, 'shareToken'), userId: oid(userId, 'user') },
    { $set: { revokedAt: new Date() } },
    { returnDocument: 'after' },
  ).select('-tokenHash').lean().exec();
  if (!updated) throw new AppError('NOT_FOUND', 'Share token not found.', 404);
  return updated;
};

export const getPublicSharedTrackingSnapshot = async (rawToken: string) => {
  if (!rawToken || rawToken.length < 32) {
    throw new AppError('INVALID_SHARE_TOKEN', 'Tracking link is invalid or expired.', 404);
  }
  const tokenRecord = await TrackingShareTokenModel.findOne({
    tokenHash: hashToken(rawToken),
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  }).lean().exec();
  if (!tokenRecord) {
    throw new AppError('INVALID_SHARE_TOKEN', 'Tracking link has expired or been revoked.', 404);
  }

  const emergency = await EmergencyRequestModel.findById(tokenRecord.emergencyRequestId).lean().exec();
  if (!emergency) throw new AppError('NOT_FOUND', 'Emergency request not found.', 404);

  const [hospital, trip] = await Promise.all([
    HospitalModel.findById(emergency.hospitalId).select('name address city').lean().exec(),
    TripModel.findOne({ emergencyRequestId: emergency._id }).sort({ createdAt: -1 }).lean().exec(),
  ]);
  const ambulance = trip?.ambulanceId
    ? await AmbulanceModel.findById(trip.ambulanceId).select('vehicleNumber ambulanceType currentLatitude currentLongitude locationUpdatedAt').lean().exec()
    : null;

  // Strictly minimize data: no patient medical records, phone numbers, or account info exposed
  return {
    requestCode: emergency.requestCode,
    emergencyStatus: emergency.status,
    tripStatus: trip?.status ?? null,
    hospitalName: hospital?.name ?? null,
    hospitalAddress: hospital?.address ?? null,
    etaMinutes: emergency.etaMinutes ?? null,
    ambulance: ambulance ? {
      vehicleNumber: ambulance.vehicleNumber,
      ambulanceType: ambulance.ambulanceType,
      latitude: ambulance.currentLatitude ?? null,
      longitude: ambulance.currentLongitude ?? null,
      locationUpdatedAt: ambulance.locationUpdatedAt ?? null,
    } : null,
    expiresAt: tokenRecord.expiresAt.toISOString(),
  };
};

// Family Profiles
export const listFamilyProfiles = async (userId: string) => ({
  items: await FamilyProfileModel.find({ userId: oid(userId, 'user') }).sort({ createdAt: -1 }).lean().exec(),
});

export const createFamilyProfile = async (userId: string, input: z.infer<typeof S.familyProfileSchema>) => {
  const doc = await FamilyProfileModel.create({
    userId: oid(userId, 'user'),
    ...input,
    ...(input.preferredHospitalId ? { preferredHospitalId: oid(input.preferredHospitalId, 'hospital') } : {}),
    isSelfReported: true,
    isVerifiedRecord: false,
  });
  return doc.toObject();
};

export const updateFamilyProfile = async (userId: string, id: string, input: Partial<z.infer<typeof S.familyProfileSchema>>) => {
  const doc = await FamilyProfileModel.findOneAndUpdate(
    { _id: oid(id, 'familyProfile'), userId: oid(userId, 'user') },
    { $set: input },
    { returnDocument: 'after' },
  ).lean().exec();
  if (!doc) throw new AppError('NOT_FOUND', 'Family profile not found.', 404);
  return doc;
};

export const deleteFamilyProfile = async (userId: string, id: string) => {
  const deleted = await FamilyProfileModel.findOneAndDelete({
    _id: oid(id, 'familyProfile'),
    userId: oid(userId, 'user'),
  }).lean().exec();
  if (!deleted) throw new AppError('NOT_FOUND', 'Family profile not found.', 404);
  return { deleted: true };
};

// Emergency Contacts
export const listEmergencyContacts = async (userId: string) => ({
  items: await EmergencyContactModel.find({ userId: oid(userId, 'user') }).sort({ isPrimary: -1, createdAt: -1 }).lean().exec(),
});

export const createEmergencyContact = async (userId: string, input: z.infer<typeof S.emergencyContactSchema>) => {
  const uid = oid(userId, 'user');
  if (input.isPrimary) {
    await EmergencyContactModel.updateMany({ userId: uid }, { $set: { isPrimary: false } }).exec();
  }
  const doc = await EmergencyContactModel.create({ userId: uid, ...input });
  return doc.toObject();
};

export const updateEmergencyContact = async (userId: string, id: string, input: Partial<z.infer<typeof S.emergencyContactSchema>>) => {
  const uid = oid(userId, 'user');
  if (input.isPrimary) {
    await EmergencyContactModel.updateMany({ userId: uid }, { $set: { isPrimary: false } }).exec();
  }
  const doc = await EmergencyContactModel.findOneAndUpdate(
    { _id: oid(id, 'contact'), userId: uid },
    { $set: input },
    { returnDocument: 'after' },
  ).lean().exec();
  if (!doc) throw new AppError('NOT_FOUND', 'Emergency contact not found.', 404);
  return doc;
};

export const deleteEmergencyContact = async (userId: string, id: string) => {
  const deleted = await EmergencyContactModel.findOneAndDelete({
    _id: oid(id, 'contact'),
    userId: oid(userId, 'user'),
  }).lean().exec();
  if (!deleted) throw new AppError('NOT_FOUND', 'Emergency contact not found.', 404);
  return { deleted: true };
};

// Medical ID
export const getMedicalId = async (userId: string) => {
  const doc = await MedicalIdModel.findOne({ userId: oid(userId, 'user') }).select('-shareTokenHash').lean().exec();
  return doc;
};

export const upsertMedicalId = async (userId: string, input: z.infer<typeof S.medicalIdSchema>) => {
  const doc = await MedicalIdModel.findOneAndUpdate(
    { userId: oid(userId, 'user') },
    { $set: { ...input, selfReported: true } },
    { upsert: true, returnDocument: 'after' },
  ).select('-shareTokenHash').lean().exec();
  return doc;
};

export const generateMedicalIdShareToken = async (userId: string) => {
  const rawToken = randomUUID().replace(/-/g, '') + randomBytes(16).toString('hex');
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const doc = await MedicalIdModel.findOneAndUpdate(
    { userId: oid(userId, 'user') },
    { $set: { shareTokenHash: hashToken(rawToken), shareExpiresAt: expiresAt, shareRevokedAt: null } },
    { returnDocument: 'after' },
  ).lean().exec();
  if (!doc) throw new AppError('NOT_FOUND', 'Save your Medical ID before creating a share link.', 404);
  return { shareToken: rawToken, expiresAt: expiresAt.toISOString() };
};

export const revokeMedicalIdShareToken = async (userId: string) => {
  await MedicalIdModel.findOneAndUpdate(
    { userId: oid(userId, 'user') },
    { $set: { shareRevokedAt: new Date() }, $unset: { shareTokenHash: 1 } },
  ).exec();
  return { revoked: true };
};

export const getPublicMedicalId = async (rawToken: string) => {
  const doc = await MedicalIdModel.findOne({
    shareTokenHash: hashToken(rawToken),
    shareRevokedAt: null,
    consentToShare: true,
    shareExpiresAt: { $gt: new Date() },
  }).select('fullName bloodGroup allergies medicalConditions currentMedications emergencyContactName emergencyContactPhone selfReported shareExpiresAt').lean().exec();
  if (!doc) throw new AppError('INVALID_SHARE_TOKEN', 'Medical ID link is invalid, expired, or revoked.', 404);
  return doc;
};

// Scheduled Transport
export const listScheduledTransports = async (userId: string) => ({
  items: await ScheduledTransportModel.find({ userId: oid(userId, 'user') }).sort({ scheduledFor: 1 }).lean().exec(),
});

export const createScheduledTransport = async (userId: string, input: z.infer<typeof S.scheduledTransportCreateSchema>) => {
  if (input.scheduledFor.getTime() <= Date.now()) {
    throw new AppError('INVALID_SCHEDULE_TIME', 'Scheduled transport must be in the future.', 400);
  }
  const doc = await ScheduledTransportModel.create({
    userId: oid(userId, 'user'),
    ...input,
    ...(input.familyProfileId ? { familyProfileId: oid(input.familyProfileId, 'familyProfile') } : {}),
    ...(input.destinationHospitalId ? { destinationHospitalId: oid(input.destinationHospitalId, 'hospital') } : {}),
    status: 'SCHEDULED',
  });
  return doc.toObject();
};

export const rescheduleScheduledTransport = async (userId: string, id: string, scheduledFor: Date) => {
  if (scheduledFor.getTime() <= Date.now()) {
    throw new AppError('INVALID_SCHEDULE_TIME', 'New time must be in the future.', 400);
  }
  const doc = await ScheduledTransportModel.findOneAndUpdate(
    { _id: oid(id, 'transport'), userId: oid(userId, 'user'), status: { $in: ['SCHEDULED', 'CONFIRMED', 'RESCHEDULED'] } },
    { $set: { scheduledFor, status: 'RESCHEDULED' } },
    { returnDocument: 'after' },
  ).lean().exec();
  if (!doc) throw new AppError('NOT_FOUND', 'Eligible scheduled transport not found.', 404);
  return doc;
};

export const cancelScheduledTransport = async (userId: string, id: string, reason?: string) => {
  const doc = await ScheduledTransportModel.findOneAndUpdate(
    { _id: oid(id, 'transport'), userId: oid(userId, 'user'), status: { $ne: 'COMPLETED' } },
    { $set: { status: 'CANCELLED', ...(reason ? { cancellationReason: reason } : {}) } },
    { returnDocument: 'after' },
  ).lean().exec();
  if (!doc) throw new AppError('NOT_FOUND', 'Scheduled transport not found.', 404);
  return doc;
};

// Medical Documents
export const listMedicalDocuments = async (userId: string) => ({
  items: await MedicalDocumentModel.find({ userId: oid(userId, 'user') }).sort({ createdAt: -1 }).lean().exec(),
});

export const uploadMedicalDocument = async (userId: string, input: z.infer<typeof S.medicalDocumentUploadSchema>) => {
  const sizeBytes = Buffer.byteLength(input.contentBase64, 'base64');
  if (sizeBytes <= 0 || sizeBytes > 2_000_000) {
    throw new AppError('FILE_TOO_LARGE', 'Document must be under 2 MB.', 400);
  }
  const encryptedContent = encryptSecret(input.contentBase64);
  const doc = await MedicalDocumentModel.create({
    userId: oid(userId, 'user'),
    ...input,
    contentBase64: encryptedContent,
    ...(input.familyProfileId ? { familyProfileId: oid(input.familyProfileId, 'familyProfile') } : {}),
    sizeBytes,
  });
  const obj = doc.toObject();
  return { ...obj, contentBase64: undefined };
};

export const downloadMedicalDocument = async (userId: string, id: string) => {
  const doc = await MedicalDocumentModel.findOne({ _id: oid(id, 'document'), userId: oid(userId, 'user') })
    .select('+contentBase64')
    .lean()
    .exec();
  if (!doc) throw new AppError('NOT_FOUND', 'Medical document not found.', 404);
  let plainContent = doc.contentBase64;
  try {
    plainContent = decryptSecret(doc.contentBase64);
  } catch {
    // Backward compatibility for legacy unencrypted documents
  }
  return { ...doc, contentBase64: plainContent };
};

export const deleteMedicalDocument = async (userId: string, id: string) => {
  const deleted = await MedicalDocumentModel.findOneAndDelete({
    _id: oid(id, 'document'),
    userId: oid(userId, 'user'),
  }).lean().exec();
  if (!deleted) throw new AppError('NOT_FOUND', 'Medical document not found.', 404);
  return { deleted: true };
};

// Support Tickets
export const listSupportTickets = async (userId: string) => ({
  items: await SupportTicketModel.find({ userId: oid(userId, 'user') }).sort({ createdAt: -1 }).lean().exec(),
});

export const createSupportTicket = async (userId: string, input: z.infer<typeof S.supportTicketCreateSchema>) => {
  const doc = await SupportTicketModel.create({
    userId: oid(userId, 'user'),
    ...input,
    ...(input.emergencyRequestId ? { emergencyRequestId: oid(input.emergencyRequestId, 'emergency') } : {}),
  });
  return doc.toObject();
};

// User Preferences (scoped TTL cache with write invalidation)
const userPrefsCacheKey = (userId: string) => `user:prefs:${userId}`;

export const getUserPreferences = async (userId: string) => {
  const cacheKey = userPrefsCacheKey(userId);
  const cached = appCache.get<NonNullable<UserDocument['preferences']>>(cacheKey);
  if (cached) return cached;

  const user = await UserModel.findById(oid(userId, 'user')).select('preferences').lean().exec();
  if (!user) throw new AppError('NOT_FOUND', 'User not found.', 404);
  const resolved = user.preferences ?? {
    language: 'en' as const,
    textSize: 'normal' as const,
    highContrast: false,
    reducedMotion: false,
    simplifiedMode: false,
    locationSharingEnabled: false,
    medicalSharingEnabled: false,
    smsAlertsEnabled: false,
    pushAlertsEnabled: false,
  };
  return appCache.set(cacheKey, resolved, 60_000);
};

export const withdrawUserConsent = async (userId: string) => {
  const uid = oid(userId, 'user');
  const now = new Date();
  await Promise.all([
    UserModel.findByIdAndUpdate(uid, {
      $set: {
        consentWithdrawnAt: now,
        'preferences.locationSharingEnabled': false,
        'preferences.medicalSharingEnabled': false,
        'preferences.smsAlertsEnabled': false,
        'preferences.pushAlertsEnabled': false,
      },
    }).exec(),
    MedicalIdModel.updateMany(
      { userId: uid },
      { $set: { consentToShare: false, shareRevokedAt: now }, $unset: { shareTokenHash: 1, shareExpiresAt: 1 } },
    ).exec(),
    FamilyProfileModel.updateMany({ userId: uid }, { $set: { consentToShareInEmergency: false } }).exec(),
    TrackingShareTokenModel.updateMany({ userId: uid, revokedAt: null }, { $set: { revokedAt: now } }).exec(),
  ]);
  appCache.invalidate(userPrefsCacheKey(userId));
  return { withdrawn: true, withdrawnAt: now.toISOString() };
};

export const eraseUserAccount = async (userId: string) => {
  const uid = oid(userId, 'user');
  const activeEmergency = await EmergencyRequestModel.exists({
    userId: uid,
    status: { $nin: ['RESOLVED', 'CANCELLED'] },
  }).exec();
  if (activeEmergency) {
    throw new AppError('ACTIVE_EMERGENCY', 'Cannot delete account while an emergency request is active.', 409);
  }
  await Promise.all([
    FamilyProfileModel.deleteMany({ userId: uid }).exec(),
    MedicalIdModel.deleteMany({ userId: uid }).exec(),
    MedicalDocumentModel.deleteMany({ userId: uid }).exec(),
    EmergencyContactModel.deleteMany({ userId: uid }).exec(),
    TrackingShareTokenModel.deleteMany({ userId: uid }).exec(),
    AuthSessionModel.deleteMany({ accountId: userId }).exec(),
    UserModel.findByIdAndDelete(uid).exec(),
  ]);
  appCache.invalidate(userPrefsCacheKey(userId));
  return { erased: true };
};

export const createPublicGrievance = async (input: {
  contactName: string;
  contactEmail: string;
  category?: 'PRIVACY_GRIEVANCE' | 'GENERAL';
  subject: string;
  description: string;
}) => {
  const doc = await SupportTicketModel.create({
    contactName: input.contactName,
    contactEmail: input.contactEmail,
    category: input.category ?? 'GENERAL',
    subject: input.subject,
    description: input.description,
    status: 'OPEN',
  });
  return { id: String(doc._id), reference: `GRV-${String(doc._id).slice(-6).toUpperCase()}`, status: doc.status };
};

export const updateUserPreferences = async (userId: string, input: z.infer<typeof S.userPreferencesUpdateSchema>) => {
  const setFields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (v !== undefined) setFields[`preferences.${k}`] = v;
  }
  const user = await UserModel.findByIdAndUpdate(
    oid(userId, 'user'),
    { $set: setFields },
    { returnDocument: 'after' },
  ).select('preferences').lean().exec();
  if (!user) throw new AppError('NOT_FOUND', 'User not found.', 404);
  appCache.invalidate(userPrefsCacheKey(userId));
  return user.preferences;
};
