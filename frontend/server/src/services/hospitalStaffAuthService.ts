import bcrypt from 'bcrypt';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { Types, type HydratedDocument } from 'mongoose';
import { env } from '../config/env.js';
import { HospitalModel } from '../models/Hospital.js';
import { HospitalDepartmentModel } from '../models/HospitalDepartment.js';
import { HospitalStaffActivityModel } from '../models/HospitalStaffActivity.js';
import {
  HospitalStaffMemberModel,
  HOSPITAL_STAFF_ROLES,
  type HospitalStaffMemberDocument,
} from '../models/HospitalStaffMember.js';
import { HospitalStaffSessionModel } from '../models/HospitalStaffSession.js';
import type { AuthenticatedIdentity, JwtClaims } from '../types/auth.js';
import type { StaffCreateInput, StaffUpdateInput } from '../schemas/hospitalCommand.js';
import { AppError } from '../utils/AppError.js';
import {
  buildOtpauthUri,
  generateBase32Secret,
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyTotpCode,
} from '../utils/totp.js';
import { decryptSecret, encryptSecret } from '../utils/secretEncryption.js';
import { permissionsForStaffRole, validateStaffPermissions } from './hospitalStaffPermissions.js';
import {
  sendHospitalStaffInvitationEmail,
  sendHospitalStaffPasswordResetEmail,
} from './mailer.js';
import { disconnectHospitalStaffSockets } from './trackingSocketService.js';

const BCRYPT_ROUNDS = 12;
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;
const INVITATION_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;
const INVALID_CREDENTIALS = new AppError('INVALID_CREDENTIALS', 'Invalid hospital, email, or password.', 401);
const normalizeEmail = (email: string) => email.trim().toLowerCase();
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export interface HospitalStaffAuthResult {
  user: AuthenticatedIdentity;
  accessToken: string;
  refreshToken: string;
}

export interface HospitalStaffMfaChallenge {
  mfaRequired: true;
  mfaToken: string;
  user: { email: string; name: string; role: 'HOSPITAL'; staffRole: string };
}

const publicStaff = (staff: HydratedDocument<HospitalStaffMemberDocument>) => ({
  id: staff._id.toString(),
  hospitalId: staff.hospitalId.toString(),
  name: staff.name,
  email: staff.email,
  staffRole: staff.staffRole,
  departmentId: staff.departmentId?.toString(),
  permissions: staff.permissions,
  mfaEnabled: staff.mfaEnabled,
  status: staff.status,
  onDuty: staff.onDuty,
  lastShiftStartedAt: staff.lastShiftStartedAt,
  lastShiftEndedAt: staff.lastShiftEndedAt,
  createdAt: staff.createdAt,
  updatedAt: staff.updatedAt,
});

const recordActivity = async (
  hospitalId: Types.ObjectId,
  actorId: Types.ObjectId,
  action: string,
  targetStaffId?: Types.ObjectId,
) => {
  await HospitalStaffActivityModel.create({
    hospitalId,
    actorId,
    action,
    ...(targetStaffId ? { targetStaffId } : {}),
  });
};

const assertHospitalActive = (accountStatus: string) => {
  if (accountStatus === 'SUSPENDED' || accountStatus === 'REJECTED' || accountStatus === 'PENDING') {
    throw new AppError('ACCOUNT_UNAVAILABLE', 'The hospital account is not active.', 403);
  }
  if (accountStatus !== 'ACTIVE') {
    throw new AppError('ACCOUNT_UNAVAILABLE', 'The hospital account is not active.', 403);
  }
};

const buildStaffIdentity = async (
  staffId: Types.ObjectId,
  hospitalId: Types.ObjectId,
): Promise<AuthenticatedIdentity> => {
  const [staff, hospital] = await Promise.all([
    HospitalStaffMemberModel.findOne({ _id: staffId, hospitalId, status: 'ACTIVE' }).exec(),
    HospitalModel.findById(hospitalId).select('accountStatus registrationNumber hospitalType').lean().exec(),
  ]);
  if (!staff || !hospital) throw new AppError('INVALID_TOKEN', 'Authentication token is invalid.', 401);
  assertHospitalActive(hospital.accountStatus);
  return {
    id: hospitalId.toString(),
    email: staff.email,
    name: staff.name,
    role: 'HOSPITAL',
    accountStatus: 'ACTIVE',
    registrationNumber: hospital.registrationNumber,
    hospitalType: hospital.hospitalType,
    staffMemberId: staff._id.toString(),
    staffRole: staff.staffRole,
    permissions: staff.permissions,
    mfaEnabled: staff.mfaEnabled,
  };
};

const issueStaffTokens = async (identity: AuthenticatedIdentity): Promise<HospitalStaffAuthResult> => {
  if (!identity.staffMemberId) throw new AppError('INVALID_TOKEN', 'Staff identity is required.', 401);
  const tokenId = randomUUID();
  const claims = {
    sub: identity.id,
    email: identity.email,
    name: identity.name,
    role: 'HOSPITAL',
    accountStatus: 'ACTIVE',
    staffMemberId: identity.staffMemberId,
    staffRole: identity.staffRole,
  };
  const accessToken = jwt.sign(
    { ...claims, type: 'access', jti: tokenId },
    env.JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_TTL_SECONDS },
  );
  const refreshToken = jwt.sign(
    { ...claims, type: 'refresh', jti: tokenId },
    env.JWT_REFRESH_SECRET,
    { expiresIn: REFRESH_TOKEN_TTL_SECONDS },
  );
  await HospitalStaffSessionModel.create({
    staffMemberId: new Types.ObjectId(identity.staffMemberId),
    hospitalId: new Types.ObjectId(identity.id),
    tokenId,
    refreshTokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000),
  });
  return { user: identity, accessToken, refreshToken };
};

export const inviteHospitalStaff = async (
  hospitalId: string,
  actorId: string,
  input: StaffCreateInput,
  deliver: (email: string, activationUrl: string) => Promise<void> = sendHospitalStaffInvitationEmail,
) => {
  if (!Types.ObjectId.isValid(hospitalId) || !Types.ObjectId.isValid(actorId)) {
    throw new AppError('INVALID_ID', 'Invalid hospital or actor id.', 400);
  }
  const hid = new Types.ObjectId(hospitalId);
  const actor = new Types.ObjectId(actorId);
  if (input.departmentId) {
    const departmentExists = await HospitalDepartmentModel.exists({
      _id: new Types.ObjectId(input.departmentId),
      hospitalId: hid,
    });
    if (!departmentExists) throw new AppError('INVALID_DEPARTMENT', 'Department does not belong to this hospital.', 400);
  }
  const permissions = input.permissions !== undefined
    ? validateStaffPermissions(input.staffRole, input.permissions)
    : permissionsForStaffRole(input.staffRole);
  const token = randomBytes(32).toString('base64url');
  const invitationExpiresAt = new Date(Date.now() + INVITATION_TTL_MS);
  let staff: HydratedDocument<HospitalStaffMemberDocument>;
  try {
    staff = await HospitalStaffMemberModel.create({
      hospitalId: hid,
      name: input.name,
      email: normalizeEmail(input.email),
      staffRole: input.staffRole,
      ...(input.departmentId ? { departmentId: new Types.ObjectId(input.departmentId) } : {}),
      permissions,
      status: 'INVITED',
      onDuty: false,
      invitationTokenHash: hashToken(token),
      invitationExpiresAt,
    });
  } catch (error: unknown) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
      throw new AppError('DUPLICATE_STAFF', 'Staff member with this email already exists in this hospital.', 409);
    }
    throw error;
  }

  const activationUrl = new URL('/hospital/staff/access', env.APP_BASE_URL);
  activationUrl.hash = new URLSearchParams({ activationToken: token }).toString();
  try {
    await deliver(staff.email, activationUrl.toString());
  } catch (error: unknown) {
    await HospitalStaffMemberModel.deleteOne({
      _id: staff._id,
      status: 'INVITED',
      invitationTokenHash: hashToken(token),
    }).exec();
    throw error;
  }
  try {
    await recordActivity(hid, actor, 'INVITATION_SENT', staff._id);
  } catch (error: unknown) {
    await HospitalStaffMemberModel.deleteOne({
      _id: staff._id,
      invitationTokenHash: hashToken(token),
    }).exec();
    throw error;
  }
  return publicStaff(staff);
};

export const resendHospitalStaffInvitation = async (
  hospitalId: string,
  actorId: string,
  staffId: string,
  deliver: (email: string, activationUrl: string) => Promise<void> = sendHospitalStaffInvitationEmail,
) => {
  if (![hospitalId, actorId, staffId].every(Types.ObjectId.isValid)) {
    throw new AppError('INVALID_ID', 'Invalid hospital, actor, or staff id.', 400);
  }
  const hid = new Types.ObjectId(hospitalId);
  const staff = await HospitalStaffMemberModel.findOne({
    _id: new Types.ObjectId(staffId),
    hospitalId: hid,
    $or: [
      { status: 'INVITED' },
      { status: 'ACTIVE', passwordHash: { $exists: false } },
    ],
  }).select('+passwordHash').exec();
  if (!staff) throw new AppError('NOT_FOUND', 'Pending staff invitation not found.', 404);
  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  staff.invitationTokenHash = tokenHash;
  staff.invitationExpiresAt = new Date(Date.now() + INVITATION_TTL_MS);
  staff.status = 'INVITED';
  staff.onDuty = false;
  await staff.save();
  const activationUrl = new URL('/hospital/staff/access', env.APP_BASE_URL);
  activationUrl.hash = new URLSearchParams({ activationToken: token }).toString();
  try {
    await deliver(staff.email, activationUrl.toString());
  } catch (error: unknown) {
    await HospitalStaffMemberModel.updateOne(
      { _id: staff._id, invitationTokenHash: tokenHash },
      { $unset: { invitationTokenHash: 1, invitationExpiresAt: 1 } },
    ).exec();
    throw error;
  }
  try {
    await recordActivity(hid, new Types.ObjectId(actorId), 'INVITATION_RESENT', staff._id);
  } catch (error: unknown) {
    await HospitalStaffMemberModel.updateOne(
      { _id: staff._id, invitationTokenHash: tokenHash },
      { $unset: { invitationTokenHash: 1, invitationExpiresAt: 1 } },
    ).exec();
    throw error;
  }
  return { sent: true };
};

export const activateHospitalStaff = async (input: { token: string; password: string }) => {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const now = new Date();
  const staff = await HospitalStaffMemberModel.findOneAndUpdate(
    {
      status: 'INVITED',
      invitationTokenHash: hashToken(input.token),
      invitationExpiresAt: { $gt: now },
    },
    {
      $set: { status: 'ACTIVE', passwordHash, onDuty: false },
      $unset: { invitationTokenHash: 1, invitationExpiresAt: 1 },
    },
    { returnDocument: 'after' },
  ).exec();
  if (!staff) throw new AppError('INVALID_INVITATION', 'This invitation is invalid, expired, or already used.', 400);
  await recordActivity(staff.hospitalId, staff._id, 'ACCOUNT_ACTIVATED', staff._id);
  return { activated: true };
};

export const loginHospitalStaff = async (input: {
  hospitalRegistrationNumber: string;
  email: string;
  password: string;
}): Promise<HospitalStaffAuthResult | HospitalStaffMfaChallenge> => {
  const hospital = await HospitalModel.findOne({
    registrationNumber: input.hospitalRegistrationNumber.trim(),
  }).select('accountStatus registrationNumber hospitalType').lean().exec();
  if (!hospital) throw INVALID_CREDENTIALS;
  const staff = await HospitalStaffMemberModel.findOne({
    hospitalId: hospital._id,
    email: normalizeEmail(input.email),
  }).select('+passwordHash +mfaSecretEncrypted').exec();
  if (!staff?.passwordHash || staff.status !== 'ACTIVE') throw INVALID_CREDENTIALS;
  if (!(await bcrypt.compare(input.password, staff.passwordHash))) throw INVALID_CREDENTIALS;
  assertHospitalActive(hospital.accountStatus);
  if (staff.mfaEnabled) {
    if (!staff.mfaSecretEncrypted) {
      throw new AppError('MFA_NOT_CONFIGURED', 'Staff MFA configuration is unavailable.', 500);
    }
    const challengeId = randomUUID();
    const mfaToken = jwt.sign(
      {
        sub: staff._id.toString(),
        hospitalId: hospital._id.toString(),
        email: staff.email,
        role: 'HOSPITAL',
        type: 'hospital_staff_mfa_pending',
        jti: challengeId,
      },
      env.JWT_SECRET,
      { expiresIn: 300 },
    );
    staff.mfaLoginChallengeHash = hashToken(challengeId);
    staff.mfaLoginChallengeExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    await staff.save();
    return {
      mfaRequired: true,
      mfaToken,
      user: { email: staff.email, name: staff.name, role: 'HOSPITAL', staffRole: staff.staffRole },
    };
  }
  const identity = await buildStaffIdentity(staff._id, hospital._id);
  await recordActivity(staff.hospitalId, staff._id, 'LOGIN', staff._id);
  return issueStaffTokens(identity);
};

export const verifyHospitalStaffMfaLogin = async (input: { mfaToken: string; code: string }): Promise<HospitalStaffAuthResult> => {
  let payload: jwt.JwtPayload;
  try {
    const verified = jwt.verify(input.mfaToken, env.JWT_SECRET);
    if (typeof verified === 'string') throw new Error();
    payload = verified;
    if (
      payload.type !== 'hospital_staff_mfa_pending'
      || payload.role !== 'HOSPITAL'
      || typeof payload.sub !== 'string'
      || typeof payload.hospitalId !== 'string'
      || typeof payload.jti !== 'string'
    ) throw new Error();
  } catch {
    throw new AppError('INVALID_MFA_TOKEN', 'MFA challenge is invalid or expired. Sign in again.', 401);
  }

  const staff = await HospitalStaffMemberModel.findOne({
    _id: payload.sub,
    hospitalId: payload.hospitalId,
    status: 'ACTIVE',
    mfaEnabled: true,
  }).select('+mfaSecretEncrypted +mfaRecoveryCodeHashes +mfaLoginChallengeHash +mfaLoginChallengeExpiresAt +mfaLastUsedWindow').exec();
  if (!staff?.mfaSecretEncrypted || staff.mfaLoginChallengeHash !== hashToken(payload.jti)) {
    throw new AppError('INVALID_MFA_TOKEN', 'MFA challenge is invalid or expired. Sign in again.', 401);
  }
  const hospital = await HospitalModel.findById(staff.hospitalId).select('accountStatus').lean().exec();
  if (!hospital) throw INVALID_CREDENTIALS;
  assertHospitalActive(hospital.accountStatus);

  const code = input.code.trim();
  if (/^\d{6}$/.test(code)) {
    const verification = verifyTotpCode(decryptSecret(staff.mfaSecretEncrypted), code, 1);
    if (!verification.valid || typeof verification.step !== 'number') {
      throw new AppError('INVALID_MFA_CODE', 'Invalid authenticator code or recovery code.', 400);
    }
    const claimed = await HospitalStaffMemberModel.findOneAndUpdate(
      {
        _id: staff._id,
        mfaEnabled: true,
        mfaLoginChallengeHash: hashToken(payload.jti),
        mfaLoginChallengeExpiresAt: { $gt: new Date() },
        $or: [
          { mfaLastUsedWindow: { $lt: verification.step } },
          { mfaLastUsedWindow: { $exists: false } },
          { mfaLastUsedWindow: null },
        ],
      },
      {
        $set: { mfaLastUsedWindow: verification.step },
        $unset: { mfaLoginChallengeHash: 1, mfaLoginChallengeExpiresAt: 1 },
      },
      { returnDocument: 'after' },
    ).exec();
    if (!claimed) {
      throw new AppError('MFA_CODE_REPLAYED', 'This authenticator code was already used. Wait for the next code.', 400);
    }
  } else {
    const recoveryCodeHash = hashRecoveryCode(code);
    const consumed = await HospitalStaffMemberModel.findOneAndUpdate(
      {
        _id: staff._id,
        mfaEnabled: true,
        mfaLoginChallengeHash: hashToken(payload.jti),
        mfaLoginChallengeExpiresAt: { $gt: new Date() },
        mfaRecoveryCodeHashes: recoveryCodeHash,
      },
      {
        $pull: { mfaRecoveryCodeHashes: recoveryCodeHash },
        $unset: { mfaLoginChallengeHash: 1, mfaLoginChallengeExpiresAt: 1 },
      },
      { returnDocument: 'after' },
    ).exec();
    if (!consumed) throw new AppError('INVALID_MFA_CODE', 'Invalid authenticator code or recovery code.', 400);
  }

  const identity = await buildStaffIdentity(staff._id, staff.hospitalId);
  await recordActivity(staff.hospitalId, staff._id, 'LOGIN_MFA', staff._id);
  return issueStaffTokens(identity);
};

export const setupHospitalStaffMfa = async (identity: AuthenticatedIdentity) => {
  if (!identity.staffMemberId) throw new AppError('FORBIDDEN', 'MFA setup requires a staff account.', 403);
  const staff = await HospitalStaffMemberModel.findOne({
    _id: identity.staffMemberId,
    hospitalId: identity.id,
    status: 'ACTIVE',
  }).exec();
  if (!staff) throw new AppError('UNAUTHORIZED', 'Hospital staff account was not found.', 401);
  if (staff.mfaEnabled) throw new AppError('MFA_ALREADY_ENABLED', 'MFA is already enabled.', 409);

  const secret = generateBase32Secret();
  const recoveryCodes = generateRecoveryCodes(8);
  staff.mfaPendingSecretEncrypted = encryptSecret(secret);
  staff.mfaPendingRecoveryCodeHashes = recoveryCodes.map(hashRecoveryCode);
  staff.mfaPendingExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await staff.save();
  return {
    secret,
    otpauthUri: buildOtpauthUri(secret, identity.email, 'ResQ Hospital Staff'),
    recoveryCodes,
  };
};

export const confirmHospitalStaffMfa = async (identity: AuthenticatedIdentity, code: string) => {
  if (!identity.staffMemberId) throw new AppError('FORBIDDEN', 'MFA setup requires a staff account.', 403);
  const staff = await HospitalStaffMemberModel.findOne({
    _id: identity.staffMemberId,
    hospitalId: identity.id,
    status: 'ACTIVE',
    mfaEnabled: false,
    mfaPendingExpiresAt: { $gt: new Date() },
  }).select('+mfaPendingSecretEncrypted +mfaPendingRecoveryCodeHashes +mfaPendingExpiresAt').exec();
  if (!staff?.mfaPendingSecretEncrypted) {
    throw new AppError('MFA_SETUP_NOT_INITIATED', 'MFA setup expired. Start setup again.', 400);
  }
  const verification = verifyTotpCode(decryptSecret(staff.mfaPendingSecretEncrypted), code, 1);
  if (!verification.valid || typeof verification.step !== 'number') {
    throw new AppError('INVALID_MFA_CODE', 'Authenticator code does not match the setup secret.', 400);
  }
  const recoveryCodesCount = staff.mfaPendingRecoveryCodeHashes?.length ?? 0;
  const updated = await HospitalStaffMemberModel.findOneAndUpdate(
    {
      _id: staff._id,
      status: 'ACTIVE',
      mfaEnabled: false,
      mfaPendingExpiresAt: { $gt: new Date() },
    },
    {
      $set: {
        mfaEnabled: true,
        mfaSecretEncrypted: staff.mfaPendingSecretEncrypted,
        mfaRecoveryCodeHashes: staff.mfaPendingRecoveryCodeHashes ?? [],
        mfaLastUsedWindow: verification.step,
      },
      $unset: {
        mfaPendingSecretEncrypted: 1,
        mfaPendingRecoveryCodeHashes: 1,
        mfaPendingExpiresAt: 1,
        mfaLoginChallengeHash: 1,
        mfaLoginChallengeExpiresAt: 1,
      },
    },
    { returnDocument: 'after' },
  ).exec();
  if (!updated) throw new AppError('MFA_SETUP_NOT_INITIATED', 'MFA setup expired. Start setup again.', 400);
  await HospitalStaffSessionModel.deleteMany({ staffMemberId: staff._id }).exec();
  disconnectHospitalStaffSockets(staff._id.toString());
  await recordActivity(staff.hospitalId, staff._id, 'MFA_ENABLED', staff._id);
  return { enabled: true, recoveryCodesCount };
};

export const disableHospitalStaffMfa = async (
  identity: AuthenticatedIdentity,
  input: { password: string; code: string },
) => {
  if (!identity.staffMemberId) throw new AppError('FORBIDDEN', 'MFA management requires a staff account.', 403);
  const staff = await HospitalStaffMemberModel.findOne({
    _id: identity.staffMemberId,
    hospitalId: identity.id,
    status: 'ACTIVE',
    mfaEnabled: true,
  }).select('+passwordHash +mfaSecretEncrypted +mfaRecoveryCodeHashes +mfaLastUsedWindow').exec();
  if (!staff?.passwordHash || !staff.mfaSecretEncrypted) {
    throw new AppError('MFA_NOT_CONFIGURED', 'MFA is not enabled for this account.', 400);
  }
  if (!(await bcrypt.compare(input.password, staff.passwordHash))) {
    throw new AppError('INVALID_CREDENTIALS', 'Incorrect password.', 401);
  }

  const code = input.code.trim();
  if (/^\d{6}$/.test(code)) {
    const verification = verifyTotpCode(decryptSecret(staff.mfaSecretEncrypted), code, 1);
    if (!verification.valid || typeof verification.step !== 'number') {
      throw new AppError('INVALID_MFA_CODE', 'Invalid authenticator code or recovery code.', 400);
    }
    const claimed = await HospitalStaffMemberModel.updateOne(
      {
        _id: staff._id,
        mfaEnabled: true,
        $or: [
          { mfaLastUsedWindow: { $lt: verification.step } },
          { mfaLastUsedWindow: { $exists: false } },
          { mfaLastUsedWindow: null },
        ],
      },
      { $set: { mfaLastUsedWindow: verification.step } },
    ).exec();
    if (!claimed.modifiedCount) {
      throw new AppError('MFA_CODE_REPLAYED', 'This authenticator code was already used.', 400);
    }
  } else {
    const recoveryCodeHash = hashRecoveryCode(code);
    const consumed = await HospitalStaffMemberModel.updateOne(
      { _id: staff._id, mfaEnabled: true, mfaRecoveryCodeHashes: recoveryCodeHash },
      { $pull: { mfaRecoveryCodeHashes: recoveryCodeHash } },
    ).exec();
    if (!consumed.modifiedCount) throw new AppError('INVALID_MFA_CODE', 'Invalid authenticator code or recovery code.', 400);
  }

  await HospitalStaffMemberModel.updateOne(
    { _id: staff._id, mfaEnabled: true },
    {
      $set: { mfaEnabled: false },
      $unset: {
        mfaSecretEncrypted: 1,
        mfaRecoveryCodeHashes: 1,
        mfaPendingSecretEncrypted: 1,
        mfaPendingRecoveryCodeHashes: 1,
        mfaPendingExpiresAt: 1,
        mfaLastUsedWindow: 1,
        mfaLoginChallengeHash: 1,
        mfaLoginChallengeExpiresAt: 1,
      },
    },
  ).exec();
  await HospitalStaffSessionModel.deleteMany({ staffMemberId: staff._id }).exec();
  disconnectHospitalStaffSockets(staff._id.toString());
  await recordActivity(staff.hospitalId, staff._id, 'MFA_DISABLED', staff._id);
  return { disabled: true };
};

export const resetHospitalStaffMfa = async (hospitalId: string, actorId: string, staffId: string) => {
  if (![hospitalId, actorId, staffId].every(Types.ObjectId.isValid)) {
    throw new AppError('INVALID_ID', 'Invalid hospital, actor, or staff id.', 400);
  }
  const hid = new Types.ObjectId(hospitalId);
  const targetId = new Types.ObjectId(staffId);
  const staff = await HospitalStaffMemberModel.findOneAndUpdate(
    { _id: targetId, hospitalId: hid },
    {
      $set: { mfaEnabled: false },
      $unset: {
        mfaSecretEncrypted: 1,
        mfaPendingSecretEncrypted: 1,
        mfaPendingExpiresAt: 1,
        mfaRecoveryCodeHashes: 1,
        mfaPendingRecoveryCodeHashes: 1,
        mfaLastUsedWindow: 1,
        mfaLoginChallengeHash: 1,
        mfaLoginChallengeExpiresAt: 1,
      },
    },
    { returnDocument: 'after' },
  ).exec();
  if (!staff) throw new AppError('NOT_FOUND', 'Staff member not found.', 404);
  await HospitalStaffSessionModel.deleteMany({ staffMemberId: staff._id }).exec();
  disconnectHospitalStaffSockets(staff._id.toString());
  await recordActivity(hid, new Types.ObjectId(actorId), 'MFA_RESET_BY_ADMIN', staff._id);
  return { reset: true };
};

export const authenticateHospitalStaffAccess = async (claims: JwtClaims): Promise<AuthenticatedIdentity> => {
  if (!claims.staffMemberId || !claims.jti) {
    throw new AppError('INVALID_TOKEN', 'Authentication token is invalid.', 401);
  }
  const session = await HospitalStaffSessionModel.exists({
    staffMemberId: claims.staffMemberId,
    hospitalId: claims.sub,
    tokenId: claims.jti,
    expiresAt: { $gt: new Date() },
  });
  if (!session) throw new AppError('INVALID_TOKEN', 'Authentication token is invalid.', 401);
  return buildStaffIdentity(new Types.ObjectId(claims.staffMemberId), new Types.ObjectId(claims.sub));
};

export const getHospitalStaffIdentity = async (identity: AuthenticatedIdentity): Promise<AuthenticatedIdentity> => {
  if (!identity.staffMemberId || !Types.ObjectId.isValid(identity.staffMemberId) || !Types.ObjectId.isValid(identity.id)) {
    throw new AppError('UNAUTHORIZED', 'Authenticated hospital staff account was not found.', 401);
  }
  return buildStaffIdentity(new Types.ObjectId(identity.staffMemberId), new Types.ObjectId(identity.id));
};

export const refreshHospitalStaffAuthentication = async (
  refreshToken: string,
  claims: JwtClaims,
): Promise<HospitalStaffAuthResult> => {
  if (!claims.staffMemberId || !claims.jti) {
    throw new AppError('INVALID_TOKEN', 'Refresh token is invalid.', 401);
  }
  const session = await HospitalStaffSessionModel.findOneAndDelete({
    staffMemberId: claims.staffMemberId,
    hospitalId: claims.sub,
    tokenId: claims.jti,
    refreshTokenHash: hashToken(refreshToken),
    expiresAt: { $gt: new Date() },
  }).exec();
  if (!session) {
    throw new AppError('INVALID_TOKEN', 'Refresh token is invalid.', 401);
  }
  const identity = await buildStaffIdentity(session.staffMemberId, session.hospitalId);
  return issueStaffTokens(identity);
};

export const revokeHospitalStaffSession = async (claims: JwtClaims) => {
  if (claims.staffMemberId && claims.jti) {
    await HospitalStaffSessionModel.deleteOne({
      staffMemberId: claims.staffMemberId,
      tokenId: claims.jti,
    }).exec();
  }
};

export const requestHospitalStaffPasswordReset = async (
  input: { hospitalRegistrationNumber: string; email: string },
  deliver: (email: string, resetUrl: string) => Promise<void> = sendHospitalStaffPasswordResetEmail,
) => {
  const hospital = await HospitalModel.findOne({
    registrationNumber: input.hospitalRegistrationNumber.trim(),
  }).select('_id').lean().exec();
  const staff = hospital
    ? await HospitalStaffMemberModel.findOne({
      hospitalId: hospital._id,
      email: normalizeEmail(input.email),
      status: 'ACTIVE',
    }).exec()
    : null;
  if (!staff) return { requested: true };

  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + RESET_TTL_MS);
  await HospitalStaffMemberModel.updateOne(
    { _id: staff._id, status: 'ACTIVE' },
    { $set: { passwordResetTokenHash: tokenHash, passwordResetExpiresAt: expiresAt } },
  ).exec();
  const resetUrl = new URL('/hospital/staff/access', env.APP_BASE_URL);
  resetUrl.hash = new URLSearchParams({ resetToken: token }).toString();
  try {
    await deliver(staff.email, resetUrl.toString());
  } catch (error: unknown) {
    await HospitalStaffMemberModel.updateOne(
      { _id: staff._id, passwordResetTokenHash: tokenHash },
      { $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 } },
    ).exec();
    throw error;
  }
  await recordActivity(staff.hospitalId, staff._id, 'PASSWORD_RESET_REQUESTED', staff._id);
  return { requested: true };
};

export const resetHospitalStaffPassword = async (input: { token: string; password: string }) => {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const now = new Date();
  const staff = await HospitalStaffMemberModel.findOneAndUpdate(
    {
      status: 'ACTIVE',
      passwordResetTokenHash: hashToken(input.token),
      passwordResetExpiresAt: { $gt: now },
    },
    {
      $set: { passwordHash },
      $unset: {
        passwordResetTokenHash: 1,
        passwordResetExpiresAt: 1,
        mfaLoginChallengeHash: 1,
        mfaLoginChallengeExpiresAt: 1,
      },
    },
    { returnDocument: 'after' },
  ).exec();
  if (!staff) throw new AppError('INVALID_RESET_TOKEN', 'This password reset link is invalid, expired, or already used.', 400);
  await HospitalStaffSessionModel.deleteMany({ staffMemberId: staff._id }).exec();
  disconnectHospitalStaffSockets(staff._id.toString());
  await recordActivity(staff.hospitalId, staff._id, 'PASSWORD_RESET_COMPLETED', staff._id);
  return { reset: true };
};

export const updateHospitalStaff = async (
  hospitalId: string,
  actorId: string,
  staffId: string,
  input: StaffUpdateInput,
) => {
  if (![hospitalId, actorId, staffId].every(Types.ObjectId.isValid)) {
    throw new AppError('INVALID_ID', 'Invalid hospital, actor, or staff id.', 400);
  }
  const hid = new Types.ObjectId(hospitalId);
  const targetId = new Types.ObjectId(staffId);
  const staff = await HospitalStaffMemberModel.findOne({ _id: targetId, hospitalId: hid }).exec();
  if (!staff) throw new AppError('NOT_FOUND', 'Staff member not found.', 404);
  const nextRole = input.staffRole ?? staff.staffRole;
  const departmentChanged = input.departmentId !== undefined;
  if (input.departmentId) {
    const departmentExists = await HospitalDepartmentModel.exists({
      _id: new Types.ObjectId(input.departmentId),
      hospitalId: hid,
    });
    if (!departmentExists) throw new AppError('INVALID_DEPARTMENT', 'Department does not belong to this hospital.', 400);
  }
  if (input.staffRole) staff.staffRole = input.staffRole;
  if (input.departmentId !== undefined) {
    staff.departmentId = input.departmentId ? new Types.ObjectId(input.departmentId) : undefined;
  }
  if (input.permissions !== undefined) {
    staff.permissions = validateStaffPermissions(nextRole, input.permissions);
  } else if (input.staffRole) {
    staff.permissions = permissionsForStaffRole(nextRole);
  }
  if (input.status) {
    staff.status = input.status;
    if (input.status === 'SUSPENDED') staff.onDuty = false;
  }
  await staff.save();
  if (input.status === 'SUSPENDED') {
    await HospitalStaffMemberModel.updateOne(
      { _id: staff._id },
      {
        $unset: {
          mfaLoginChallengeHash: 1,
          mfaLoginChallengeExpiresAt: 1,
          mfaPendingSecretEncrypted: 1,
          mfaPendingRecoveryCodeHashes: 1,
          mfaPendingExpiresAt: 1,
          passwordResetTokenHash: 1,
          passwordResetExpiresAt: 1,
        },
      },
    ).exec();
    await HospitalStaffSessionModel.deleteMany({ staffMemberId: staff._id }).exec();
  }
  disconnectHospitalStaffSockets(staff._id.toString());
  const actions = [
    ...(input.staffRole ? ['STAFF_ROLE_CHANGED'] : []),
    ...(input.permissions !== undefined ? ['STAFF_PERMISSIONS_UPDATED'] : []),
    ...(departmentChanged ? ['STAFF_DEPARTMENT_UPDATED'] : []),
    ...(input.status === 'SUSPENDED' ? ['STAFF_SUSPENDED'] : []),
    ...(input.status === 'ACTIVE' ? ['STAFF_REACTIVATED'] : []),
  ];
  await Promise.all(actions.map((action) =>
    recordActivity(hid, new Types.ObjectId(actorId), action, staff._id),
  ));
  return publicStaff(staff);
};

export const listHospitalStaffActivity = async (hospitalId: string, limit = 100) => {
  if (!Types.ObjectId.isValid(hospitalId)) throw new AppError('INVALID_ID', 'Invalid hospital id.', 400);
  const items = await HospitalStaffActivityModel.find({ hospitalId })
    .sort({ createdAt: -1 })
    .limit(Math.min(Math.max(limit, 1), 200))
    .lean()
    .exec();
  return { items };
};

export const getHospitalStaffPermissionOptions = () => ({
  roles: Object.fromEntries(HOSPITAL_STAFF_ROLES.map((role) => [role, permissionsForStaffRole(role)])),
});
