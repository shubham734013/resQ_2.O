import bcrypt from 'bcrypt';
import mongoose, { Types } from 'mongoose';
import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { recordAuditLog } from './auditLogService.js';
import { UserModel } from '../models/User.js';
import { AmbulanceDriverModel } from '../models/AmbulanceDriver.js';
import { AuthSessionModel } from '../models/AuthSession.js';
import { AuditLogModel } from '../models/AuditLog.js';
import { PlatformSettingsModel } from '../models/PlatformSettings.js';
import { FeatureFlagModel, type FeatureFlagScope } from '../models/FeatureFlag.js';
import { ServiceZoneModel, type ServiceZoneType } from '../models/ServiceZone.js';
import { SupportTicketModel, type SupportTicketDocument } from '../models/SupportTicket.js';
import { DispatchJobModel } from '../models/DispatchJob.js';
import { EmergencyRequestModel, type HospitalEmergencyStatus } from '../models/EmergencyRequest.js';
import { DriverIncidentModel } from '../models/DriverIncident.js';
import { HospitalModel } from '../models/Hospital.js';
import { AmbulanceModel } from '../models/Ambulance.js';
import { AmbulanceProviderModel } from '../models/AmbulanceProvider.js';
import { HospitalDiversionModel } from '../models/HospitalDiversion.js';
import { broadcastEvent } from './realtimeService.js';
import { getDispatchCandidateOptions } from './dispatchService.js';
import {
  ADMIN_PERMISSIONS,
  ADMIN_PROFILE_ROLES,
  hasAdminPermission,
  resolveAdminPermissions,
  type AdminPermission,
  type AdminProfileRole,
} from '../constants/adminRbac.js';

export interface GovernanceActor {
  id: string;
  role: 'ADMIN';
  adminRole: AdminProfileRole;
  permissions: AdminPermission[];
  assignedRegions: string[];
  ip?: string;
  userAgent?: string;
}

const BCRYPT_ROUNDS = 10;

const oid = (value: string, label: string) => {
  if (!Types.ObjectId.isValid(value)) {
    throw new AppError('INVALID_ID', `Invalid ${label} identifier.`, 400);
  }
  return new Types.ObjectId(value);
};

const requireSuperAdmin = (actor: GovernanceActor): void => {
  if (actor.adminRole !== 'SUPER_ADMIN') {
    throw new AppError('INSUFFICIENT_ADMIN_PERMISSION', 'Only a Super Admin can manage administrator accounts.', 403);
  }
};

const withAdminGovernanceLock = async <T>(operation: () => Promise<T>): Promise<T> => {
  await getPlatformSettings();
  const token = randomUUID();
  const now = new Date();
  const lock = await PlatformSettingsModel.findOneAndUpdate(
    {
      key: 'GLOBAL',
      $or: [
        { adminGovernanceLockUntil: { $exists: false } },
        { adminGovernanceLockUntil: { $lt: now } },
      ],
    },
    {
      $set: {
        adminGovernanceLockToken: token,
        adminGovernanceLockUntil: new Date(now.getTime() + 120_000),
      },
    },
    { returnDocument: 'after' },
  ).exec();
  if (!lock) {
    throw new AppError('ADMIN_GOVERNANCE_BUSY', 'Another administrator update is in progress. Please retry shortly.', 409);
  }

  const releaseLock = async () => {
    const released = await PlatformSettingsModel.updateOne(
      { key: 'GLOBAL', adminGovernanceLockToken: token },
      { $unset: { adminGovernanceLockToken: 1, adminGovernanceLockUntil: 1 } },
    ).exec();
    if (released.matchedCount !== 1) {
      throw new AppError('ADMIN_GOVERNANCE_LOCK_LOST', 'The administrator update lock could not be released safely.', 500);
    }
  };

  let result: T;
  try {
    result = await operation();
  } catch (operationError) {
    try {
      await releaseLock();
    } catch (releaseError) {
      throw new AggregateError([operationError, releaseError], 'The administrator update and lock release both failed.');
    }
    throw operationError;
  }

  await releaseLock();
  return result;
};

// ─── 1. Admin Accounts & RBAC ─────────────────────────────────────────────────
export const listAdminAccounts = async () => {
  const admins = await UserModel.find({ role: 'ADMIN' })
    .select('name email phone accountStatus mfaEnabled lastLoginAt adminProfile createdAt updatedAt')
    .sort({ createdAt: -1 })
    .lean()
    .exec();

  return admins.map((a) => {
    const adminRole: AdminProfileRole = a.adminProfile?.adminRole ?? 'SUPER_ADMIN';
    const permissions = resolveAdminPermissions(adminRole, a.adminProfile?.permissions ?? []);
    return {
      id: a._id.toString(),
      name: a.name,
      email: a.email,
      phone: a.phone ?? null,
      accountStatus: a.accountStatus,
      mfaEnabled: Boolean(a.mfaEnabled),
      lastLoginAt: a.lastLoginAt ?? null,
      adminProfile: {
        adminRole,
        permissions,
        assignedRegions: a.adminProfile?.assignedRegions ?? [],
        department: a.adminProfile?.department ?? null,
        invitedAt: a.adminProfile?.invitedAt ?? null,
      },
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    };
  });
};

export const createAdminAccount = async (
  actor: GovernanceActor,
  input: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    adminRole: AdminProfileRole;
    permissions?: string[];
    assignedRegions?: string[];
    department?: string;
  },
) => {
  requireSuperAdmin(actor);
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await UserModel.findOne({ email: normalizedEmail }).lean().exec();
  if (existing) {
    throw new AppError('EMAIL_IN_USE', 'An account with this email already exists.', 409);
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const validPerms = (input.permissions ?? []).filter((p) =>
    (ADMIN_PERMISSIONS as readonly string[]).includes(p),
  );

  const created = await UserModel.create({
    name: input.name.trim(),
    email: normalizedEmail,
    phone: input.phone?.trim(),
    passwordHash,
    authProvider: 'LOCAL',
    role: 'ADMIN',
    accountStatus: 'ACTIVE',
    emailVerified: true,
    phoneVerified: Boolean(input.phone),
    adminProfile: {
      adminRole: input.adminRole,
      permissions: validPerms,
      assignedRegions: input.assignedRegions ?? [],
      department: input.department?.trim(),
      invitedBy: oid(actor.id, 'actor'),
      invitedAt: new Date(),
    },
  });

  await recordAuditLog({
    actorId: actor.id,
    actorRole: 'ADMIN',
    action: 'CREATE_ADMIN_ACCOUNT',
    entityType: 'ADMIN_ACCOUNT',
    entityId: created._id.toString(),
    newState: {
      email: created.email,
      adminRole: input.adminRole,
      assignedRegions: input.assignedRegions ?? [],
    },
    requestMetadata: { ip: actor.ip, userAgent: actor.userAgent },
  });

  return {
    id: created._id.toString(),
    name: created.name,
    email: created.email,
    accountStatus: created.accountStatus,
    mfaEnabled: false,
    adminProfile: {
      adminRole: input.adminRole,
      permissions: resolveAdminPermissions(input.adminRole, validPerms),
      assignedRegions: input.assignedRegions ?? [],
      department: input.department?.trim() ?? null,
    },
  };
};

export const updateAdminAccount = async (
  actor: GovernanceActor,
  targetId: string,
  input: {
    adminRole?: AdminProfileRole;
    permissions?: string[];
    assignedRegions?: string[];
    department?: string;
    accountStatus?: 'ACTIVE' | 'SUSPENDED';
    reason?: string;
  },
) => {
  requireSuperAdmin(actor);
  const targetOid = oid(targetId, 'admin');
  const { target, previousState, newState } = await withAdminGovernanceLock(async () => {
    const target = await UserModel.findOne({ _id: targetOid, role: 'ADMIN' }).exec();
    if (!target) {
      throw new AppError('NOT_FOUND', 'Administrator account not found.', 404);
    }

    const currentRole: AdminProfileRole = target.adminProfile?.adminRole ?? 'SUPER_ADMIN';
    const isDemotingSuperAdmin =
      currentRole === 'SUPER_ADMIN' &&
      ((input.adminRole !== undefined && input.adminRole !== 'SUPER_ADMIN') || input.accountStatus === 'SUSPENDED');

    if (isDemotingSuperAdmin) {
      const activeSuperAdmins = await UserModel.countDocuments({
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
        $or: [
          { 'adminProfile.adminRole': 'SUPER_ADMIN' },
          { 'adminProfile.adminRole': { $exists: false } },
        ],
      }).exec();

      if (activeSuperAdmins <= 1) {
        throw new AppError(
          'LAST_SUPER_ADMIN_PROTECTED',
          'Cannot suspend or demote the last active Super Admin account.',
          409,
        );
      }
    }

    const previousState = {
      adminRole: currentRole,
      accountStatus: target.accountStatus,
      permissions: target.adminProfile?.permissions ?? [],
      assignedRegions: target.adminProfile?.assignedRegions ?? [],
    };

    if (input.adminRole !== undefined) {
      target.adminProfile = {
        adminRole: input.adminRole,
        permissions: input.permissions ?? target.adminProfile?.permissions ?? [],
        assignedRegions: input.assignedRegions ?? target.adminProfile?.assignedRegions ?? [],
        department: input.department ?? target.adminProfile?.department,
        invitedBy: target.adminProfile?.invitedBy,
        invitedAt: target.adminProfile?.invitedAt,
      };
    } else if (target.adminProfile) {
      if (input.permissions !== undefined) target.adminProfile.permissions = input.permissions;
      if (input.assignedRegions !== undefined) target.adminProfile.assignedRegions = input.assignedRegions;
      if (input.department !== undefined) target.adminProfile.department = input.department;
    }

    if (input.accountStatus !== undefined) target.accountStatus = input.accountStatus;
    await target.save();
    return {
      target,
      previousState,
      newState: {
        adminRole: target.adminProfile?.adminRole ?? 'SUPER_ADMIN',
        accountStatus: target.accountStatus,
        permissions: target.adminProfile?.permissions ?? [],
        assignedRegions: target.adminProfile?.assignedRegions ?? [],
      },
    };
  });

  await recordAuditLog({
    actorId: actor.id,
    actorRole: 'ADMIN',
    action: 'UPDATE_ADMIN_ACCOUNT',
    entityType: 'ADMIN_ACCOUNT',
    entityId: target._id.toString(),
    previousState,
    newState,
    reason: input.reason,
    requestMetadata: { ip: actor.ip, userAgent: actor.userAgent },
  });

  const nextRole: AdminProfileRole = target.adminProfile?.adminRole ?? 'SUPER_ADMIN';
  return {
    id: target._id.toString(),
    name: target.name,
    email: target.email,
    accountStatus: target.accountStatus,
    adminProfile: {
      adminRole: nextRole,
      permissions: resolveAdminPermissions(nextRole, target.adminProfile?.permissions ?? []),
      assignedRegions: target.adminProfile?.assignedRegions ?? [],
      department: target.adminProfile?.department ?? null,
    },
  };
};

// ─── 2. Security Operations & Sessions ────────────────────────────────────────
export const getSecurityOverview = async () => {
  const now = new Date();
  const [sessions, adminUsers, recentSecurityLogs] = await Promise.all([
    AuthSessionModel.find({ role: 'ADMIN', revokedAt: { $exists: false }, expiresAt: { $gt: now } })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec(),
    UserModel.find({ role: 'ADMIN' })
      .select('name email accountStatus mfaEnabled failedLoginAttempts lockedUntil lastLoginAt')
      .lean()
      .exec(),
    AuditLogModel.find({
      $or: [
        { entityType: 'ADMIN_ACCOUNT' },
        { action: { $regex: /LOGIN|MFA|SESSION|SUSPEND|SECURITY/i } },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean()
      .exec(),
  ]);

  const mfaEnrolledCount = adminUsers.filter((u) => Boolean(u.mfaEnabled)).length;
  const lockedAccounts = adminUsers.filter((u) => u.lockedUntil && u.lockedUntil.getTime() > Date.now()).length;

  return {
    summary: {
      activeSessions: sessions.length,
      adminAccounts: adminUsers.length,
      mfaEnrolledCount,
      lockedAccounts,
      environment: env.NODE_ENV,
      mfaEnforcedInProduction: env.NODE_ENV === 'production',
    },
    sessions: sessions.map((s) => ({
      id: s._id.toString(),
      accountId: s.accountId,
      role: s.role,
      ipAddress: s.ipAddress ?? null,
      userAgent: s.userAgent ?? null,
      deviceLabel: s.deviceLabel ?? null,
      lastActiveAt: s.lastActiveAt ?? s.updatedAt,
      expiresAt: s.expiresAt,
      createdAt: s.createdAt,
    })),
    adminAccounts: adminUsers.map((u) => ({
      id: u._id.toString(),
      name: u.name,
      email: u.email,
      accountStatus: u.accountStatus,
      mfaEnabled: Boolean(u.mfaEnabled),
      failedLoginAttempts: u.failedLoginAttempts ?? 0,
      lockedUntil: u.lockedUntil ?? null,
      lastLoginAt: u.lastLoginAt ?? null,
    })),
    recentSecurityLogs: recentSecurityLogs.map((l) => ({
      id: l._id.toString(),
      action: l.action,
      entityType: l.entityType,
      entityId: l.entityId.toString(),
      actorRole: l.actorRole,
      reason: l.reason ?? null,
      createdAt: l.createdAt,
    })),
  };
};

export const revokeAuthSession = async (actor: GovernanceActor, sessionId: string, reason?: string) => {
  const sid = oid(sessionId, 'session');
  const session = await AuthSessionModel.findByIdAndUpdate(
    { _id: sid, role: 'ADMIN', revokedAt: { $exists: false }, expiresAt: { $gt: new Date() } },
    { $set: { revokedAt: new Date(), revokedBy: actor.id } },
    { new: true },
  ).exec();
  if (!session) {
    throw new AppError('NOT_FOUND', 'Active session not found.', 404);
  }
  await recordAuditLog({
    actorId: actor.id,
    actorRole: 'ADMIN',
    action: 'REVOKE_AUTH_SESSION',
    entityType: 'ADMIN_ACCOUNT',
    entityId: actor.id,
    newState: { revokedSessionId: sessionId, targetAccountId: session.accountId, role: session.role },
    reason: reason ?? 'Administrative session revocation',
    requestMetadata: { ip: actor.ip, userAgent: actor.userAgent },
  });
  return { revoked: true, sessionId };
};

// ─── 3. Interactive Dispatch Candidates & Emergency Intervention ───────────────
export const getDispatchCandidates = async (_actor: GovernanceActor, dispatchJobId: string) =>
  getDispatchCandidateOptions(dispatchJobId);

const VALID_ADMIN_EMERGENCY_TRANSITIONS: Record<HospitalEmergencyStatus, HospitalEmergencyStatus[]> = {
  RECEIVED: ['REVIEWING', 'PREPARING', 'AMBULANCE_COORDINATION', 'CANCELLED'],
  REVIEWING: ['PREPARING', 'AMBULANCE_COORDINATION', 'CANCELLED'],
  PREPARING: ['AMBULANCE_COORDINATION', 'RESOLVED', 'CANCELLED'],
  AMBULANCE_COORDINATION: ['RESOLVED', 'CANCELLED'],
  RESOLVED: [],
  CANCELLED: [],
};

export const interveneEmergency = async (
  actor: GovernanceActor,
  emergencyId: string,
  input: { targetStatus: HospitalEmergencyStatus; reason: string },
) => {
  const reqDoc = await EmergencyRequestModel.findById(oid(emergencyId, 'emergency')).exec();
  if (!reqDoc) {
    throw new AppError('NOT_FOUND', 'Emergency request not found.', 404);
  }
  const allowed = VALID_ADMIN_EMERGENCY_TRANSITIONS[reqDoc.status] ?? [];
  if (!allowed.includes(input.targetStatus)) {
    throw new AppError(
      'INVALID_STATE_TRANSITION',
      `Cannot transition emergency from ${reqDoc.status} to ${input.targetStatus}.`,
      409,
    );
  }

  if (
    (input.targetStatus === 'RESOLVED' || input.targetStatus === 'CANCELLED') &&
    !hasAdminPermission(actor.permissions, 'emergencies:close')
  ) {
    throw new AppError('INSUFFICIENT_ADMIN_PERMISSION', 'Only an operations administrator can close or cancel an emergency.', 403);
  }

  const prevStatus = reqDoc.status;
  const updated = await EmergencyRequestModel.findOneAndUpdate(
    { _id: reqDoc._id, status: prevStatus },
    {
      $set: { status: input.targetStatus },
      $push: {
        statusHistory: {
          status: input.targetStatus,
          previousStatus: prevStatus,
          changedAt: new Date(),
          actorId: oid(actor.id, 'actor'),
          actorRole: 'ADMIN',
        },
      },
    },
    { returnDocument: 'after', runValidators: true },
  ).exec();
  if (!updated) {
    throw new AppError('EMERGENCY_STATE_CONFLICT', 'Emergency status changed before the intervention could be applied.', 409);
  }

  await recordAuditLog({
    actorId: actor.id,
    actorRole: 'ADMIN',
    action: 'EMERGENCY_ADMIN_INTERVENTION',
    entityType: 'EMERGENCY',
    entityId: updated._id.toString(),
    previousState: { status: prevStatus },
    newState: { status: input.targetStatus },
    reason: input.reason,
    requestMetadata: { ip: actor.ip, userAgent: actor.userAgent },
  });

  return {
    id: updated._id.toString(),
    requestCode: updated.requestCode,
    previousStatus: prevStatus,
    status: updated.status,
  };
};

// ─── 4. Persistent Platform Settings ──────────────────────────────────────────
export const getPlatformSettings = async () => {
  let doc = await PlatformSettingsModel.findOne({ key: 'GLOBAL' }).lean().exec();
  if (!doc) {
    const created = await PlatformSettingsModel.create({ key: 'GLOBAL' });
    doc = created.toObject();
  }
  return doc;
};

export const updatePlatformSettings = async (
  actor: GovernanceActor,
  input: Partial<{
    dispatchOfferExpirySeconds: number;
    dispatchMaxRetries: number;
    escalationThresholdMinutes: number;
    gpsFreshnessThresholdSeconds: number;
    hospitalCapacityFreshnessMinutes: number;
    sessionIdleTimeoutMinutes: number;
    requireMfaForAdmins: boolean;
    maintenanceMode: boolean;
    maintenanceMessage: string;
    supportedLanguages: string[];
    vehicleClassifications: string[];
    hospitalCapabilityCategories: string[];
    auditRetentionDays: number;
    backupRetentionDays: number;
    notifications: {
      inAppEnabled: boolean;
      socketIoEnabled: boolean;
      brevoEmailEnabled: boolean;
      smsEnabled: boolean;
      whatsappEnabled: boolean;
    };
  }>,
  reason?: string,
) => {
  let doc = await PlatformSettingsModel.findOne({ key: 'GLOBAL' }).exec();
  if (!doc) {
    doc = await PlatformSettingsModel.create({ key: 'GLOBAL' });
  }

  const prev = doc.toObject();
  const nextVersion = (doc.version ?? 1) + 1;

  Object.assign(doc, input);
  doc.version = nextVersion;
  doc.updatedBy = oid(actor.id, 'actor');
  doc.history.push({
    version: nextVersion,
    updatedBy: oid(actor.id, 'actor'),
    updatedAt: new Date(),
    reason: reason ?? 'Updated platform settings',
    changes: input,
  });

  await doc.save();

  await recordAuditLog({
    actorId: actor.id,
    actorRole: 'ADMIN',
    action: 'UPDATE_PLATFORM_SETTINGS',
    entityType: 'PLATFORM_SETTINGS',
    entityId: doc._id.toString(),
    previousState: { version: prev.version, maintenanceMode: prev.maintenanceMode },
    newState: { version: doc.version, ...input },
    reason,
    requestMetadata: { ip: actor.ip, userAgent: actor.userAgent },
  });

  return doc.toObject();
};

// ─── 5. Feature Flags ─────────────────────────────────────────────────────────
export const listFeatureFlags = async () =>
  FeatureFlagModel.find().sort({ key: 1 }).lean().exec();

export const upsertFeatureFlag = async (
  actor: GovernanceActor,
  input: {
    key: string;
    name: string;
    description?: string;
    enabled: boolean;
    scope?: FeatureFlagScope;
    targetRoles?: string[];
    targetRegions?: string[];
    environment?: 'ALL' | 'DEVELOPMENT' | 'PRODUCTION';
    reason?: string;
  },
) => {
  const key = input.key.trim().toLowerCase();
  const existing = await FeatureFlagModel.findOne({ key }).exec();
  const actorOid = oid(actor.id, 'actor');

  if (existing) {
    const prevEnabled = existing.enabled;
    existing.name = input.name.trim();
    if (input.description !== undefined) existing.description = input.description.trim();
    existing.enabled = input.enabled;
    if (input.scope) existing.scope = input.scope;
    if (input.targetRoles) existing.targetRoles = input.targetRoles;
    if (input.targetRegions) existing.targetRegions = input.targetRegions;
    if (input.environment) existing.environment = input.environment;
    existing.updatedBy = actorOid;
    existing.history.push({
      enabled: input.enabled,
      changedBy: actorOid,
      changedAt: new Date(),
      reason: input.reason,
    });
    await existing.save();

    await recordAuditLog({
      actorId: actor.id,
      actorRole: 'ADMIN',
      action: 'UPDATE_FEATURE_FLAG',
      entityType: 'FEATURE_FLAG',
      entityId: existing._id.toString(),
      previousState: { key, enabled: prevEnabled },
      newState: { key, enabled: input.enabled, scope: existing.scope },
      reason: input.reason,
      requestMetadata: { ip: actor.ip, userAgent: actor.userAgent },
    });

    return existing.toObject();
  }

  const created = await FeatureFlagModel.create({
    key,
    name: input.name.trim(),
    description: input.description?.trim(),
    enabled: input.enabled,
    scope: input.scope ?? 'GLOBAL',
    targetRoles: input.targetRoles ?? [],
    targetRegions: input.targetRegions ?? [],
    environment: input.environment ?? 'ALL',
    updatedBy: actorOid,
    history: [{ enabled: input.enabled, changedBy: actorOid, changedAt: new Date(), reason: input.reason }],
  });

  await recordAuditLog({
    actorId: actor.id,
    actorRole: 'ADMIN',
    action: 'CREATE_FEATURE_FLAG',
    entityType: 'FEATURE_FLAG',
    entityId: created._id.toString(),
    newState: { key, enabled: input.enabled, scope: created.scope },
    reason: input.reason,
    requestMetadata: { ip: actor.ip, userAgent: actor.userAgent },
  });

  return created.toObject();
};

// ─── 6. Regional Service Zones ────────────────────────────────────────────────
export const listServiceZones = async () =>
  ServiceZoneModel.find().sort({ name: 1 }).lean().exec();

export const createServiceZone = async (
  actor: GovernanceActor,
  input: {
    name: string;
    code: string;
    city?: string;
    state?: string;
    zoneType?: ServiceZoneType;
    coordinates: number[][][];
    isActive?: boolean;
    notes?: string;
  },
) => {
  const created = await ServiceZoneModel.create({
    name: input.name.trim(),
    code: input.code.trim().toUpperCase(),
    city: input.city?.trim(),
    state: input.state?.trim(),
    zoneType: input.zoneType ?? 'CITY',
    geometry: { type: 'Polygon', coordinates: input.coordinates },
    isActive: input.isActive ?? true,
    notes: input.notes?.trim(),
    createdBy: oid(actor.id, 'actor'),
  });

  await recordAuditLog({
    actorId: actor.id,
    actorRole: 'ADMIN',
    action: 'CREATE_SERVICE_ZONE',
    entityType: 'SERVICE_ZONE',
    entityId: created._id.toString(),
    newState: { name: created.name, code: created.code, isActive: created.isActive },
    requestMetadata: { ip: actor.ip, userAgent: actor.userAgent },
  });

  return created.toObject();
};

export const updateServiceZone = async (
  actor: GovernanceActor,
  zoneId: string,
  input: Partial<{ name: string; city: string; state: string; isActive: boolean; notes: string }>,
) => {
  const updated = await ServiceZoneModel.findByIdAndUpdate(
    oid(zoneId, 'service zone'),
    { $set: input },
    { new: true },
  )
    .lean()
    .exec();
  if (!updated) throw new AppError('NOT_FOUND', 'Service zone not found.', 404);

  await recordAuditLog({
    actorId: actor.id,
    actorRole: 'ADMIN',
    action: 'UPDATE_SERVICE_ZONE',
    entityType: 'SERVICE_ZONE',
    entityId: zoneId,
    newState: input,
    requestMetadata: { ip: actor.ip, userAgent: actor.userAgent },
  });

  return updated;
};

// ─── 7. Admin Support & Grievances ────────────────────────────────────────────
export const listAdminSupportTickets = async (query: {
  status?: SupportTicketDocument['status'];
  category?: SupportTicketDocument['category'];
  page: number;
  limit: number;
}) => {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(100, Math.max(1, query.limit ?? 25));
  const filter = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.category ? { category: query.category } : {}),
  };

  const [items, total] = await Promise.all([
    SupportTicketModel.find(filter)
      .populate('userId', 'name email phone')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean()
      .exec(),
    SupportTicketModel.countDocuments(filter).exec(),
  ]);

  return {
    items: items.map((t) => ({
      id: t._id.toString(),
      user:
        typeof t.userId === 'object' && t.userId && 'email' in t.userId
          ? {
              id: (t.userId as { _id: Types.ObjectId })._id.toString(),
              name: (t.userId as { name?: string }).name ?? 'User',
              email: (t.userId as { email?: string }).email ?? '',
            }
          : null,
      category: t.category,
      subject: t.subject,
      description: t.description,
      status: t.status,
      rating: t.rating ?? null,
      resolutionNotes: t.resolutionNotes ?? null,
      resolvedAt: t.resolvedAt ?? null,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

export const updateAdminSupportTicket = async (
  actor: GovernanceActor,
  ticketId: string,
  input: { status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED'; resolutionNotes?: string },
) => {
  const ticket = await SupportTicketModel.findById(oid(ticketId, 'support ticket')).exec();
  if (!ticket) throw new AppError('NOT_FOUND', 'Support ticket not found.', 404);

  const prevStatus = ticket.status;
  ticket.status = input.status;
  if (input.resolutionNotes !== undefined) ticket.resolutionNotes = input.resolutionNotes.trim();
  if (input.status === 'RESOLVED') ticket.resolvedAt = new Date();
  await ticket.save();

  await recordAuditLog({
    actorId: actor.id,
    actorRole: 'ADMIN',
    action: 'UPDATE_SUPPORT_TICKET',
    entityType: 'SUPPORT_TICKET',
    entityId: ticket._id.toString(),
    previousState: { status: prevStatus },
    newState: { status: ticket.status, resolutionNotes: ticket.resolutionNotes },
    requestMetadata: { ip: actor.ip, userAgent: actor.userAgent },
  });

  return ticket.toObject();
};

// ─── 8. Real System Health & Integration Monitoring ───────────────────────────
export type HealthStatus = 'OPERATIONAL' | 'DEGRADED' | 'UNAVAILABLE' | 'NOT_CONFIGURED' | 'UNKNOWN';

export const getSystemHealthAndIntegrations = async () => {
  let dbStatus: HealthStatus = 'UNAVAILABLE';
  let dbLatencyMs: number | null = null;

  try {
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
      const start = Date.now();
      await mongoose.connection.db.admin().ping();
      dbLatencyMs = Date.now() - start;
      dbStatus = dbLatencyMs > 500 ? 'DEGRADED' : 'OPERATIONAL';
    }
  } catch {
    dbStatus = 'UNAVAILABLE';
  }

  const [openIncidents, exhaustedJobs, staleDriverCount] = await Promise.all([
    DriverIncidentModel.countDocuments({ status: { $in: ['OPEN', 'ACKNOWLEDGED', 'ESCALATED'] } }).exec(),
    DispatchJobModel.countDocuments({ status: { $in: ['EXHAUSTED', 'ESCALATED'] } }).exec(),
    AmbulanceDriverModel.countDocuments({
      isOnDuty: true,
      updatedAt: { $lt: new Date(Date.now() - 5 * 60 * 1000) },
    }).exec(),
  ]);

  const mem = process.memoryUsage();
  const integrations: Array<{
    key: string;
    name: string;
    category: string;
    status: HealthStatus;
    details: string;
  }> = [
    {
      key: 'brevo',
      name: 'Brevo Transactional Email',
      category: 'Notifications',
      status: env.BREVO_API_KEY && env.MAIL_FROM ? 'OPERATIONAL' : 'NOT_CONFIGURED',
      details: env.BREVO_API_KEY && env.MAIL_FROM ? `Sender: ${env.MAIL_FROM}` : 'BREVO_API_KEY or MAIL_FROM missing',
    },
    {
      key: 'tomtom',
      name: 'TomTom Routing and Maps',
      category: 'Mapping & Routing',
      status: env.TOMTOM_API_KEY ? 'OPERATIONAL' : 'NOT_CONFIGURED',
      details: env.TOMTOM_API_KEY ? 'Routing and map key configured' : 'Not configured',
    },
    {
      key: 'google-oauth',
      name: 'Google OAuth 2.0',
      category: 'Authentication',
      status: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? 'OPERATIONAL' : 'NOT_CONFIGURED',
      details: env.GOOGLE_CLIENT_ID ? 'OAuth client configured' : 'Missing client credentials',
    },
    {
      key: 'microsoft-oauth',
      name: 'Microsoft Entra OAuth',
      category: 'Authentication',
      status:
        env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_ID !== 'your_microsoft_client_id' && env.MICROSOFT_CLIENT_SECRET
          ? 'OPERATIONAL'
          : 'NOT_CONFIGURED',
      details: 'Placeholder or unconfigured client ID',
    },
  ];

  return {
    checkedAt: new Date().toISOString(),
    environment: env.NODE_ENV,
    uptimeSeconds: Math.round(process.uptime()),
    memoryMb: {
      rss: Math.round(mem.rss / 1024 / 1024),
      heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
      heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
    },
    services: [
      { key: 'express-api', name: 'Express 5 REST API', status: 'OPERATIONAL' as HealthStatus, latencyMs: 1 },
      { key: 'mongodb', name: 'MongoDB Atlas / Mongoose 9', status: dbStatus, latencyMs: dbLatencyMs },
      { key: 'socketio', name: 'Socket.IO Realtime Gateway', status: 'OPERATIONAL' as HealthStatus, latencyMs: null },
    ],
    operationalSignals: {
      openIncidents,
      exhaustedJobs,
      staleDriverCount,
    },
    integrations,
  };
};

// ─── 9. Statistical Demand Forecasting & Anomaly Detection ────────────────────
export const getOperationalForecasting = async () => {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [dailyVolume, hourlyDistribution, hospitalCapacity] = await Promise.all([
    EmergencyRequestModel.aggregate<{ _id: string; count: number }>([
      { $match: { reportedAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$reportedAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]).exec(),
    EmergencyRequestModel.aggregate<{ _id: number; count: number }>([
      { $match: { reportedAt: { $gte: since } } },
      { $group: { _id: { $hour: '$reportedAt' }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]).exec(),
    HospitalModel.find({ accountStatus: 'ACTIVE', verificationStatus: 'VERIFIED' })
      .select('name city emergencyAvailability')
      .lean()
      .exec(),
  ]);

  const counts = dailyVolume.map((d) => d.count);
  const mean = counts.length ? counts.reduce((a, b) => a + b, 0) / counts.length : 0;
  const variance = counts.length
    ? counts.reduce((sum, c) => sum + (c - mean) ** 2, 0) / counts.length
    : 0;
  const stdDev = Math.sqrt(variance);

  const trailing7 = counts.slice(-7);
  const movingAvg7 = trailing7.length
    ? Math.round((trailing7.reduce((a, b) => a + b, 0) / trailing7.length) * 10) / 10
    : 0;

  const anomalies = dailyVolume
    .filter((d) => stdDev > 0 && d.count > mean + 1.5 * stdDev)
    .map((d) => ({
      date: d._id,
      observed: d.count,
      baselineMean: Math.round(mean * 10) / 10,
      zScore: Math.round(((d.count - mean) / stdDev) * 100) / 100,
    }));

  const unavailableHospitals = hospitalCapacity.filter((h) => h.emergencyAvailability !== 'AVAILABLE').length;

  return {
    generatedAt: new Date().toISOString(),
    methodology: '30-day trailing statistical baseline (7-day moving average & 1.5σ anomaly threshold)',
    advisoryNotice:
      'Forecasts are statistical decision-support estimates only and do not automate clinical triage or dispatch overrides.',
    metrics: {
      trailing30DayMean: Math.round(mean * 10) / 10,
      sevenDayMovingAvg: movingAvg7,
      stdDev: Math.round(stdDev * 10) / 10,
      activeVerifiedHospitals: hospitalCapacity.length,
      hospitalsNotAvailable: unavailableHospitals,
    },
    dailyVolume: dailyVolume.map((d) => ({ date: d._id, count: d.count })),
    hourlyDistribution: hourlyDistribution.map((h) => ({ hourUtc: h._id, count: h.count })),
    anomalies,
  };
};

export const getRbacMetadata = () => ({
  roles: ADMIN_PROFILE_ROLES,
  permissions: ADMIN_PERMISSIONS,
});

// ─── 10. Unified Incidents, Verification Queue & Notification Broadcasts ─────
export const listOperationalIncidents = async () => {
  const [driverIncidents, diversions, escalatedDispatches] = await Promise.all([
    DriverIncidentModel.find({}).sort({ createdAt: -1 }).limit(50).lean().exec(),
    HospitalDiversionModel.find({}).sort({ createdAt: -1 }).limit(50).lean().exec(),
    DispatchJobModel.find({ status: { $in: ['EXHAUSTED', 'ESCALATED'] } })
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean()
      .exec(),
  ]);

  return {
    driverIncidents: driverIncidents.map((i) => ({
      id: String(i._id),
      source: 'DRIVER_INCIDENT',
      category: i.category,
      severity: i.severity,
      status: i.status,
      description: i.description,
      driverId: String(i.driverId),
      ambulanceId: i.ambulanceId ? String(i.ambulanceId) : null,
      tripId: i.activeTripId ? String(i.activeTripId) : null,
      createdAt: i.createdAt,
    })),
    diversions: diversions.map((d) => ({
      id: String(d._id),
      source: 'HOSPITAL_DIVERSION',
      hospitalId: String(d.hospitalId),
      emergencyRequestId: String(d.emergencyRequestId),
      reason: d.reason,
      unavailableDepartment: d.unavailableDepartment ?? null,
      status: d.status,
      createdAt: d.createdAt,
    })),
    escalatedDispatches: escalatedDispatches.map((j) => ({
      id: String(j._id),
      source: 'DISPATCH_ESCALATION',
      emergencyRequestId: String(j.emergencyRequestId),
      status: j.status,
      escalationReason: j.escalationReason ?? null,
      updatedAt: j.updatedAt,
    })),
  };
};

export const listVerificationQueue = async () => {
  const pendingStatuses = ['PENDING'] as const;
  const [hospitals, providers, ambulances, drivers] = await Promise.all([
    HospitalModel.find({ verificationStatus: { $in: [...pendingStatuses] } })
      .select('name email registrationNumber city state verificationStatus accountStatus createdAt')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec(),
    AmbulanceProviderModel.find({ verificationStatus: { $in: [...pendingStatuses] } })
      .select('name email registrationNumber city state verificationStatus accountStatus createdAt')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec(),
    AmbulanceModel.find({ verificationStatus: { $in: [...pendingStatuses] } })
      .select('registrationNumber vehicleNumber ambulanceType verificationStatus accountStatus createdAt')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec(),
    AmbulanceDriverModel.find({ licenseVerificationStatus: { $in: [...pendingStatuses] } })
      .select('fullName email licenseNumber licenseVerificationStatus accountStatus createdAt')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec(),
  ]);

  return {
    hospitals: hospitals.map((h) => ({ id: String(h._id), name: h.name, email: h.email, registrationNumber: h.registrationNumber, verificationStatus: h.verificationStatus, accountStatus: h.accountStatus, createdAt: h.createdAt })),
    providers: providers.map((p) => ({ id: String(p._id), name: p.name, email: p.email, registrationNumber: p.registrationNumber, verificationStatus: p.verificationStatus, accountStatus: p.accountStatus, createdAt: p.createdAt })),
    ambulances: ambulances.map((a) => ({ id: String(a._id), registrationNumber: a.registrationNumber, vehicleNumber: a.vehicleNumber, ambulanceType: a.ambulanceType, verificationStatus: a.verificationStatus, accountStatus: a.accountStatus, createdAt: a.createdAt })),
    drivers: drivers.map((d) => ({ id: String(d._id), fullName: d.fullName, email: d.email, licenseNumber: d.licenseNumber, verificationStatus: d.licenseVerificationStatus, accountStatus: d.accountStatus, createdAt: d.createdAt })),
  };
};

export const listNotificationDeliveries = async () => {
  const broadcasts = await AuditLogModel.find({ entityType: 'NOTIFICATION_BROADCAST' })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean()
    .exec();

  return {
    channels: {
      inApp: 'OPERATIONAL',
      socketIo: 'OPERATIONAL',
      brevoEmail: env.BREVO_API_KEY && env.MAIL_FROM ? 'OPERATIONAL' : 'NOT_CONFIGURED',
      webPush: 'NOT_CONFIGURED',
      sms: 'NOT_CONFIGURED',
      whatsapp: 'NOT_CONFIGURED',
    },
    broadcasts: broadcasts.map((b) => ({
      id: String(b._id),
      action: b.action,
      reason: b.reason ?? null,
      details: b.newState ?? {},
      createdAt: b.createdAt,
    })),
  };
};

export const sendAdminBroadcast = async (
  actor: GovernanceActor,
  input: { audience: 'ALL' | 'HOSPITALS' | 'DRIVERS' | 'USERS'; title: string; message: string; region?: string },
) => {
  const broadcastId = new Types.ObjectId();
  const payload = {
    id: String(broadcastId),
    audience: input.audience,
    title: input.title,
    message: input.message,
    region: input.region ?? null,
    sentAt: new Date().toISOString(),
  };

  if (input.audience === 'ALL' || input.audience === 'DRIVERS') {
    broadcastEvent('admin:fleet', 'admin:broadcast', payload);
  }

  await recordAuditLog({
    actorId: actor.id,
    actorRole: 'ADMIN',
    action: 'NOTIFICATION_BROADCAST_SENT',
    entityType: 'NOTIFICATION_BROADCAST',
    entityId: String(broadcastId),
    newState: payload,
    reason: `Broadcast to ${input.audience}: ${input.title}`,
    requestMetadata: { ip: actor.ip, userAgent: actor.userAgent },
  });

  return payload;
};
