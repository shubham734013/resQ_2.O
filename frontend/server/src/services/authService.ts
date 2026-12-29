import bcrypt from 'bcrypt';
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { AuthSessionModel } from '../models/AuthSession.js';
import { PasswordResetOtpModel } from '../models/PasswordResetOtp.js';
import { ExternalIdentityModel } from '../models/ExternalIdentity.js';
import { AmbulanceDriverModel } from '../models/AmbulanceDriver.js';
import { AmbulanceModel } from '../models/Ambulance.js';
import { AmbulanceProviderModel } from '../models/AmbulanceProvider.js';
import { HospitalModel } from '../models/Hospital.js';
import { UserModel } from '../models/User.js';
import { resolveAdminPermissions } from '../constants/adminRbac.js';
import {
  authenticateHospitalStaffAccess,
  getHospitalStaffIdentity,
  refreshHospitalStaffAuthentication,
  revokeHospitalStaffSession,
} from './hospitalStaffAuthService.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { verifySocialCredential, type VerifiedSocialIdentity } from '../providers/socialIdentity.js';
import { defaultMailSender, sendPasswordResetOtpEmail, type MailSender } from './mailer.js';
import {
  generateBase32Secret,
  verifyTotpCode,
  buildOtpauthUri,
  generateRecoveryCodes,
  hashRecoveryCode,
} from '../utils/totp.js';
import type { AuthenticatedIdentity, SocialProvider, JwtClaims } from '../types/auth.js';
import type { AccountStatus, Role, VerificationStatus } from '../types/roles.js';
import type {
  AmbulanceDriverRegistrationInput,
  HospitalRegistrationInput,
  LoginInput,
  UserRegistrationInput,
  DriverProfileInput,
  UserProfileUpdateInput,
  AdminMfaDisableInput,
} from '../schemas/auth.js';

const BCRYPT_ROUNDS = 12;
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;
const INVALID_CREDENTIALS = new AppError('INVALID_CREDENTIALS', 'Invalid email or password', 401);
const normalizeEmail = (email: string) => email.trim().toLowerCase();
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export interface AuthResult { user: AuthenticatedIdentity; accessToken: string; refreshToken: string; }
interface AccountWithPassword {
  id: string;
  email: string;
  name: string;
  passwordHash?: string;
  role: Role;
  accountStatus: AccountStatus;
  phone?: string;
  verificationStatus?: VerificationStatus;
  profileCompletionStatus?: 'INCOMPLETE' | 'COMPLETE';
  licenseVerificationStatus?: VerificationStatus;
  providerId?: string;
  providerName?: string;
  assignedAmbulanceId?: string;
  assignedAmbulanceVehicleNumber?: string;
  licenseNumber?: string;
  availabilityStatus?: string;
  registrationNumber?: string;
  hospitalType?: string;
  serviceType?: string;
}
const accountFrom = (id: string, email: string, name: string, role: Role, accountStatus: AccountStatus, passwordHash?: string, extra?: Partial<AccountWithPassword>): AccountWithPassword =>
  ({ id, email, name, passwordHash, role, accountStatus, ...extra });
const publicIdentity = (account: AccountWithPassword): AuthenticatedIdentity => ({
  id: account.id,
  email: account.email,
  name: account.name,
  role: account.role,
  accountStatus: account.accountStatus,
  ...(account.phone ? { phone: account.phone } : {}),
  ...(account.verificationStatus ? { verificationStatus: account.verificationStatus } : {}),
  ...(account.profileCompletionStatus ? { profileCompletionStatus: account.profileCompletionStatus } : {}),
  ...(account.licenseVerificationStatus ? { licenseVerificationStatus: account.licenseVerificationStatus } : {}),
  ...(account.providerId ? { providerId: account.providerId } : {}),
  ...(account.providerName ? { providerName: account.providerName } : {}),
  ...(account.assignedAmbulanceId ? { assignedAmbulanceId: account.assignedAmbulanceId } : {}),
  ...(account.assignedAmbulanceVehicleNumber ? { assignedAmbulanceVehicleNumber: account.assignedAmbulanceVehicleNumber } : {}),
  ...(account.licenseNumber ? { licenseNumber: account.licenseNumber } : {}),
  ...(account.availabilityStatus ? { availabilityStatus: account.availabilityStatus } : {}),
  ...(account.registrationNumber ? { registrationNumber: account.registrationNumber } : {}),
  ...(account.hospitalType ? { hospitalType: account.hospitalType } : {}),
  ...(account.serviceType ? { serviceType: account.serviceType } : {}),
});

const ensureUniqueContact = async (email: string, phone: string) => {
  const normalized = normalizeEmail(email);
  const [a,b,c,d,e,f,g,h] = await Promise.all([
    UserModel.exists({ email: normalized }), HospitalModel.exists({ email: normalized }), AmbulanceProviderModel.exists({ email: normalized }), AmbulanceDriverModel.exists({ email: normalized }),
    UserModel.exists({ phone }), HospitalModel.exists({ phone }), AmbulanceProviderModel.exists({ phone }), AmbulanceDriverModel.exists({ phone }),
  ]);
  if (a||b||c||d) throw new AppError('EMAIL_ALREADY_EXISTS','An account with this email already exists',409);
  if (e||f||g||h) throw new AppError('PHONE_ALREADY_EXISTS','An account with this phone number already exists',409);
};
const ensureUniqueRegistrationNumber = async (registrationNumber: string) => {
  const [a,b] = await Promise.all([HospitalModel.exists({registrationNumber}), AmbulanceProviderModel.exists({registrationNumber})]);
  if (a||b) throw new AppError('REGISTRATION_NUMBER_ALREADY_EXISTS','Registration number is already in use',409);
};
const ensureUniqueLicenseNumber = async (licenseNumber: string) => {
  if (await AmbulanceDriverModel.exists({licenseNumber})) throw new AppError('LICENSE_NUMBER_ALREADY_EXISTS','License number is already in use',409);
};

const findUserAccountByEmail = async (email: string): Promise<AccountWithPassword|null> => {
  const a = await UserModel.findOne({email}).select('+passwordHash').exec();
  return a ? accountFrom(a._id.toString(), a.email, a.name, a.role, a.accountStatus, a.passwordHash, { phone: a.phone }) : null;
};
const findHospitalAccountByEmail = async (email: string): Promise<AccountWithPassword|null> => {
  const a = await HospitalModel.findOne({email}).select('+passwordHash').exec();
  return a ? accountFrom(a._id.toString(), a.email, a.name, 'HOSPITAL', a.accountStatus, a.passwordHash, {
    phone: a.phone,
    verificationStatus: a.verificationStatus,
    registrationNumber: a.registrationNumber,
    hospitalType: a.hospitalType,
  }) : null;
};
const findDriverAccountByEmail = async (email: string): Promise<AccountWithPassword|null> => {
  const a = await AmbulanceDriverModel.findOne({email}).select('+passwordHash').exec();
  if (!a) return null;
  let providerName: string | undefined;
  if (a.providerId) {
    const p = await AmbulanceProviderModel.findById(a.providerId).select('name').lean().exec();
    if (p) providerName = p.name;
  }
  let assignedAmbulanceVehicleNumber: string | undefined;
  if (a.assignedAmbulanceId) {
    const amb = await AmbulanceModel.findById(a.assignedAmbulanceId).select('vehicleNumber registrationNumber').lean().exec();
    if (amb) assignedAmbulanceVehicleNumber = amb.vehicleNumber || amb.registrationNumber;
  }
  return accountFrom(a._id.toString(), a.email, a.fullName, 'AMBULANCE_DRIVER', a.accountStatus, a.passwordHash, {
    phone: a.phone,
    profileCompletionStatus: a.profileCompletionStatus,
    licenseVerificationStatus: a.licenseVerificationStatus,
    licenseNumber: a.licenseNumber,
    availabilityStatus: a.availabilityStatus,
    providerId: a.providerId?.toString(),
    providerName,
    assignedAmbulanceId: a.assignedAmbulanceId?.toString(),
    assignedAmbulanceVehicleNumber,
  });
};
const findAccountByEmail = async (email: string) => {
  const n = normalizeEmail(email);
  for (const finder of [findUserAccountByEmail,findHospitalAccountByEmail,findDriverAccountByEmail]) {
    const a = await finder(n); if (a) return a;
  }
  return null;
};
const findByIdentity = async (identity: AuthenticatedIdentity): Promise<AccountWithPassword|null> => {
  switch (identity.role) {
    case 'USER':
    case 'ADMIN': {
      const a = await UserModel.findById(identity.id).select('+passwordHash').exec();
      return a ? accountFrom(a._id.toString(), a.email, a.name, a.role, a.accountStatus, a.passwordHash, { phone: a.phone }) : null;
    }
    case 'HOSPITAL': {
      const a = await HospitalModel.findById(identity.id).select('+passwordHash').exec();
      return a ? accountFrom(a._id.toString(), a.email, a.name, 'HOSPITAL', a.accountStatus, a.passwordHash, {
        phone: a.phone,
        verificationStatus: a.verificationStatus,
        registrationNumber: a.registrationNumber,
        hospitalType: a.hospitalType,
      }) : null;
    }
    case 'AMBULANCE_DRIVER': {
      const a = await AmbulanceDriverModel.findById(identity.id).select('+passwordHash').exec();
      if (!a) return null;
      let providerName: string | undefined;
      if (a.providerId) {
        const p = await AmbulanceProviderModel.findById(a.providerId).select('name').lean().exec();
        if (p) providerName = p.name;
      }
      let assignedAmbulanceVehicleNumber: string | undefined;
      if (a.assignedAmbulanceId) {
        const amb = await AmbulanceModel.findById(a.assignedAmbulanceId).select('vehicleNumber registrationNumber').lean().exec();
        if (amb) assignedAmbulanceVehicleNumber = amb.vehicleNumber || amb.registrationNumber;
      }
      return accountFrom(a._id.toString(), a.email, a.fullName, 'AMBULANCE_DRIVER', a.accountStatus, a.passwordHash, {
        phone: a.phone,
        profileCompletionStatus: a.profileCompletionStatus,
        licenseVerificationStatus: a.licenseVerificationStatus,
        licenseNumber: a.licenseNumber,
        availabilityStatus: a.availabilityStatus,
        providerId: a.providerId?.toString(),
        providerName,
        assignedAmbulanceId: a.assignedAmbulanceId?.toString(),
        assignedAmbulanceVehicleNumber,
      });
    }
  }
};

export const assertLoginAllowed = (status: AccountStatus) => {
  if (status === 'SUSPENDED') throw new AppError('ACCOUNT_SUSPENDED','This account is suspended',403);
  if (status === 'REJECTED') throw new AppError('ACCOUNT_REJECTED','This account has been rejected',403);
  if (status === 'PENDING') throw new AppError('ACCOUNT_PENDING','This account is awaiting approval',403);
  if (status !== 'ACTIVE') throw new AppError('UNAUTHORIZED','Account is not active',401);
};

export interface AuthRequestMetadata {
  ip?: string;
  userAgent?: string;
}

const signAccessToken = (identity: AuthenticatedIdentity, sessionId: string) => jwt.sign({
  sub:identity.id,email:identity.email,name:identity.name,role:identity.role,accountStatus:identity.accountStatus,
  verificationStatus:identity.verificationStatus,profileCompletionStatus:identity.profileCompletionStatus,licenseVerificationStatus:identity.licenseVerificationStatus,type:'access',sid:sessionId
},env.JWT_SECRET,{expiresIn:ACCESS_TOKEN_TTL_SECONDS});
const signRefreshToken = (identity: AuthenticatedIdentity, tokenId: string) => jwt.sign({
  sub:identity.id,email:identity.email,name:identity.name,role:identity.role,accountStatus:identity.accountStatus,
  verificationStatus:identity.verificationStatus,profileCompletionStatus:identity.profileCompletionStatus,licenseVerificationStatus:identity.licenseVerificationStatus,type:'refresh',jti:tokenId
},env.JWT_REFRESH_SECRET,{expiresIn:REFRESH_TOKEN_TTL_SECONDS});

const verifyToken = (token:string,secret:string,type:'access'|'refresh'):JwtClaims => {
  try {
    const d=jwt.verify(token,secret); if(typeof d==='string') throw new Error();
    const p=d as JwtPayload & Partial<JwtClaims>;
    if(typeof p.sub!=='string'||typeof p.email!=='string'||typeof p.role!=='string'||typeof p.accountStatus!=='string'||p.type!==type) throw new Error();
    return {
      sub:p.sub,email:p.email,name:typeof p.name==='string'?p.name:undefined,role:p.role as Role,accountStatus:p.accountStatus as AccountStatus,type,
      verificationStatus:p.verificationStatus,profileCompletionStatus:p.profileCompletionStatus,licenseVerificationStatus:p.licenseVerificationStatus,
      ...(typeof p.staffMemberId==='string'?{staffMemberId:p.staffMemberId}:{}),
      ...(typeof p.staffRole==='string'?{staffRole:p.staffRole}:{}),
      ...(typeof p.jti==='string'?{jti:p.jti}:{}),
      ...(typeof p.sid==='string'?{sid:p.sid}:{}),
    };
  } catch(error:unknown) {
    if(error instanceof jwt.TokenExpiredError) throw new AppError('TOKEN_EXPIRED','Authentication token has expired',401);
    throw new AppError('INVALID_TOKEN','Authentication token is invalid',401);
  }
};

const createAuthResult = async (account:AccountWithPassword, metadata?: AuthRequestMetadata):Promise<AuthResult> => {
  const user=publicIdentity(account); const tokenId=randomUUID(); const accessToken=signAccessToken(user,tokenId); const refreshToken=signRefreshToken(user,tokenId);
  await AuthSessionModel.create({
    accountId:user.id,
    role:user.role,
    tokenId,
    tokenHash:hashToken(refreshToken),
    ipAddress:metadata?.ip,
    userAgent:metadata?.userAgent,
    lastActiveAt:new Date(),
    expiresAt:new Date(Date.now()+REFRESH_TOKEN_TTL_SECONDS*1000),
  });
  return {user,accessToken,refreshToken};
};

export const registerUser=async(input:UserRegistrationInput):Promise<AuthResult>=>{
  await ensureUniqueContact(input.email,input.phone); const passwordHash=await bcrypt.hash(input.password,BCRYPT_ROUNDS);
  const normalized=normalizeEmail(input.email);
  const a=await UserModel.create({...input,email:normalized,passwordHash,role:'USER',accountStatus:'ACTIVE',authProvider:'LOCAL',savedFacilityIds:[]});
  return createAuthResult(accountFrom(a._id.toString(),a.email,a.name,'USER','ACTIVE',passwordHash));
};
export const registerHospital=async(input:HospitalRegistrationInput)=>{
  await ensureUniqueContact(input.email,input.phone); await ensureUniqueRegistrationNumber(input.registrationNumber); const passwordHash=await bcrypt.hash(input.password,BCRYPT_ROUNDS);
  const location = (typeof input.latitude === 'number' && typeof input.longitude === 'number')
    ? { type: 'Point' as const, coordinates: [input.longitude, input.latitude] as [number, number] }
    : undefined;
  const a=await HospitalModel.create({
    ...input,
    email:normalizeEmail(input.email),
    passwordHash,
    verificationStatus:'PENDING',
    accountStatus:'PENDING',
    ...(location ? { location } : {}),
  });
  return publicIdentity(accountFrom(a._id.toString(), a.email, a.name, 'HOSPITAL', 'PENDING', undefined, {
    phone: a.phone,
    verificationStatus: 'PENDING',
    registrationNumber: a.registrationNumber,
    hospitalType: a.hospitalType,
  }));
};
export const registerAmbulanceDriver=async(input:AmbulanceDriverRegistrationInput)=>{
  await ensureUniqueContact(input.email,input.phone); await ensureUniqueLicenseNumber(input.licenseNumber);
  let assignedAmbulanceVehicleNumber: string | undefined;
  if (input.assignedAmbulanceId) {
    const ambulance = await AmbulanceModel.findById(input.assignedAmbulanceId).lean().exec();
    if (!ambulance) throw new AppError('AMBULANCE_NOT_FOUND', 'Assigned ambulance does not exist', 404);
    assignedAmbulanceVehicleNumber = ambulance.vehicleNumber || ambulance.registrationNumber;
  }
  const passwordHash=await bcrypt.hash(input.password,BCRYPT_ROUNDS);
  const a=await AmbulanceDriverModel.create({
    fullName: input.fullName,
    email: normalizeEmail(input.email),
    phone: input.phone,
    passwordHash,
    licenseNumber: input.licenseNumber,
    address: input.address,
    city: input.city,
    state: input.state,
    country: input.country,
    assignedAmbulanceId: input.assignedAmbulanceId,
    licenseVerificationStatus: 'PENDING',
    accountStatus: 'PENDING',
    profileCompletionStatus: 'COMPLETE',
    authProvider: 'LOCAL'
  });
  return publicIdentity(accountFrom(a._id.toString(), a.email, a.fullName, 'AMBULANCE_DRIVER', 'PENDING', undefined, {
    phone: a.phone,
    profileCompletionStatus: 'COMPLETE',
    licenseVerificationStatus: 'PENDING',
    licenseNumber: a.licenseNumber,
    assignedAmbulanceId: a.assignedAmbulanceId?.toString(),
    assignedAmbulanceVehicleNumber,
  }));
};

export const login=async(input:LoginInput)=>{
  // If the sign-in form selected a role, authenticate against that account collection
  // rather than silently taking a same-email account from another role.
  const a = input.roleHint ? await ({
    USER: findUserAccountByEmail,
    HOSPITAL: findHospitalAccountByEmail,
    AMBULANCE_DRIVER: findDriverAccountByEmail,
  }[input.roleHint as 'USER' | 'HOSPITAL' | 'AMBULANCE_DRIVER'])?.(normalizeEmail(input.email)) : await findAccountByEmail(input.email);
  if(!a||!a.passwordHash)throw INVALID_CREDENTIALS;
  if(!(await bcrypt.compare(input.password,a.passwordHash)))throw INVALID_CREDENTIALS;
  assertLoginAllowed(a.accountStatus);
  return createAuthResult(a);
};
/**
 * AUTH-02: AdminLoginResult — three mutually exclusive shapes:
 *  1. mfaRequired=true  — MFA enrolled; client must complete TOTP challenge.
 *  2. mfaRequired=false, mfaSetupRequired=true  — MFA not yet enrolled;
 *     client receives a restricted mfaSetupToken (NOT access/refresh tokens)
 *     that may only call POST /auth/admin/mfa/setup and POST /auth/admin/mfa/confirm.
 *  3. mfaRequired=false, mfaSetupRequired=false  — direct sign-in in development.
 */
export type AdminLoginResult =
  | { mfaRequired: true; mfaToken: string; user: { email: string; name: string; role: 'ADMIN' } }
  | { mfaRequired: false; mfaSetupRequired: true; mfaSetupToken: string; user: { email: string; name: string; role: 'ADMIN' } }
  | (AuthResult & { mfaRequired: false; mfaSetupRequired: false });

export const adminLogin = async (input: LoginInput, metadata?: AuthRequestMetadata): Promise<AdminLoginResult> => {
  const email = normalizeEmail(input.email);
  const userDoc = await UserModel.findOne({ email, role: 'ADMIN' })
    .select('+passwordHash +mfaEnabled +mfaSecret')
    .exec();
  if (!userDoc || userDoc.role !== 'ADMIN' || !userDoc.passwordHash) throw INVALID_CREDENTIALS;

  if (userDoc.lockedUntil && userDoc.lockedUntil.getTime() > Date.now()) {
    throw new AppError(
      'ACCOUNT_LOCKED',
      'Too many failed sign-in attempts. Please try again later or reset your password.',
      423,
    );
  }

  const passwordValid = await bcrypt.compare(input.password, userDoc.passwordHash);
  if (!passwordValid) {
    const nextAttempts = (userDoc.failedLoginAttempts ?? 0) + 1;
    const lockUpdate =
      nextAttempts >= 5
        ? { failedLoginAttempts: nextAttempts, lockedUntil: new Date(Date.now() + 15 * 60 * 1000) }
        : { failedLoginAttempts: nextAttempts };
    await UserModel.updateOne({ _id: userDoc._id }, { $set: lockUpdate }).exec();
    throw INVALID_CREDENTIALS;
  }

  assertLoginAllowed(userDoc.accountStatus);
  await UserModel.updateOne(
    { _id: userDoc._id },
    {
      $set: {
        failedLoginAttempts: 0,
        lastLoginAt: new Date(),
        ...(metadata?.ip ? { lastLoginIp: metadata.ip } : {}),
      },
      $unset: { lockedUntil: 1 },
    },
  ).exec();

  const account = accountFrom(
    userDoc._id.toString(),
    userDoc.email,
    userDoc.name,
    'ADMIN',
    userDoc.accountStatus,
    userDoc.passwordHash,
  );
  if (env.NODE_ENV === 'development') {
    return {
      ...(await createAuthResult(account, metadata)),
      mfaRequired: false,
      mfaSetupRequired: false,
    };
  }

  if (userDoc.mfaEnabled) {
    // MFA enrolled — issue a short-lived challenge token; no session created yet.
    const mfaToken = jwt.sign(
      { sub: userDoc._id.toString(), email: userDoc.email, role: 'ADMIN', type: 'mfa_pending' },
      env.JWT_SECRET,
      { expiresIn: 300 }, // 5 minutes
    );
    return {
      mfaRequired: true,
      mfaToken,
      user: { email: userDoc.email, name: userDoc.name, role: 'ADMIN' },
    };
  }

  // AUTH-02: MFA NOT enrolled — return a restricted setup token only.
  // The caller MUST NOT treat this as an authenticated session.
  // This token is accepted exclusively by the MFA setup endpoints.
  const mfaSetupToken = jwt.sign(
    { sub: userDoc._id.toString(), email: userDoc.email, role: 'ADMIN', type: 'mfa_setup_pending' },
    env.JWT_SECRET,
    { expiresIn: 600 }, // 10 minutes to complete enrollment
  );
  return {
    mfaRequired: false,
    mfaSetupRequired: true,
    mfaSetupToken,
    user: { email: userDoc.email, name: userDoc.name, role: 'ADMIN' },
  };
};

export const verifyAdminMfaLogin = async (
  input: { mfaToken: string; code: string },
  metadata?: AuthRequestMetadata,
): Promise<AuthResult> => {
  let payload: jwt.JwtPayload;
  try {
    const verified = jwt.verify(input.mfaToken, env.JWT_SECRET);
    if (typeof verified === 'string' || verified.type !== 'mfa_pending' || verified.role !== 'ADMIN') {
      throw new Error('Invalid MFA token payload');
    }
    payload = verified;
  } catch {
    throw new AppError('INVALID_MFA_TOKEN', 'MFA challenge session is invalid or has expired. Please sign in again.', 401);
  }

  const admin = await UserModel.findById(payload.sub)
    .select('+mfaEnabled +mfaSecret +mfaRecoveryCodeHashes +mfaLastUsedWindow +passwordHash')
    .exec();
  if (!admin || admin.role !== 'ADMIN' || !admin.mfaEnabled || !admin.mfaSecret) {
    throw new AppError('MFA_NOT_CONFIGURED', 'MFA is not enabled for this administrator.', 400);
  }

  const cleanCode = input.code.trim();

  if (/^\d{6}$/.test(cleanCode)) {
    // AUTH-03: Verify the code against the stored secret first.
    const verification = verifyTotpCode(admin.mfaSecret, cleanCode, 1);
    if (!verification.valid || typeof verification.step !== 'number') {
      throw new AppError('INVALID_MFA_CODE', 'Invalid 6-digit verification code.', 400);
    }
    // AUTH-03: Atomically claim the time-step. The condition ensures only one concurrent
    // request with the same step can succeed (whether mfaLastUsedWindow is unset or older).
    const claimed = await UserModel.findOneAndUpdate(
      {
        _id: admin._id,
        $or: [
          { mfaLastUsedWindow: { $lt: verification.step } },
          { mfaLastUsedWindow: { $exists: false } },
          { mfaLastUsedWindow: null },
        ],
      },
      { $set: { mfaLastUsedWindow: verification.step } },
      { returnDocument: 'after' },
    ).exec();
    if (!claimed) {
      throw new AppError('MFA_CODE_REPLAYED', 'Verification code has already been used. Please wait for the next 30-second code.', 400);
    }
  } else {
    // AUTH-03: Atomically $pull the recovery code hash — concurrent redemptions of the same
    // code will only succeed for the first caller; subsequent calls find the hash gone.
    const hashedInput = hashRecoveryCode(cleanCode);
    const consumed = await UserModel.findOneAndUpdate(
      { _id: admin._id, mfaRecoveryCodeHashes: hashedInput },
      { $pull: { mfaRecoveryCodeHashes: hashedInput } },
      { returnDocument: 'after' },
    ).exec();
    if (!consumed) {
      throw new AppError('INVALID_MFA_CODE', 'Invalid verification code or recovery code.', 400);
    }
  }

  assertLoginAllowed(admin.accountStatus);
  const account = accountFrom(admin._id.toString(), admin.email, admin.name, 'ADMIN', admin.accountStatus, admin.passwordHash);
  return createAuthResult(account, metadata);
};

export const setupAdminMfa = async (
  identity: AuthenticatedIdentity
): Promise<{ secret: string; otpauthUri: string; recoveryCodes: string[] }> => {
  if (identity.role !== 'ADMIN') throw new AppError('FORBIDDEN', 'MFA enrollment is restricted to administrators', 403);
  const admin = await UserModel.findById(identity.id).exec();
  if (!admin) throw new AppError('UNAUTHORIZED', 'Administrator account not found', 401);

  const secret = generateBase32Secret();
  const recoveryCodes = generateRecoveryCodes(8);
  const recoveryCodeHashes = recoveryCodes.map(hashRecoveryCode);
  const otpauthUri = buildOtpauthUri(secret, identity.email, 'ResQ');

  admin.mfaPendingSecret = secret;
  admin.mfaPendingRecoveryCodeHashes = recoveryCodeHashes;
  await admin.save();

  return { secret, otpauthUri, recoveryCodes };
};

export const confirmAdminMfaSetup = async (
  identity: AuthenticatedIdentity,
  code: string
): Promise<{ success: boolean; recoveryCodesCount: number }> => {
  if (identity.role !== 'ADMIN') throw new AppError('FORBIDDEN', 'MFA enrollment is restricted to administrators', 403);
  const admin = await UserModel.findById(identity.id).select('+mfaPendingSecret +mfaPendingRecoveryCodeHashes').exec();
  if (!admin || !admin.mfaPendingSecret) {
    throw new AppError('MFA_SETUP_NOT_INITIATED', 'MFA setup has not been initiated. Please request a new setup token.', 400);
  }

  const verification = verifyTotpCode(admin.mfaPendingSecret, code, 1);
  if (!verification.valid || typeof verification.step !== 'number') {
    throw new AppError('INVALID_MFA_CODE', 'Verification code does not match the generated TOTP secret.', 400);
  }

  admin.mfaEnabled = true;
  admin.mfaSecret = admin.mfaPendingSecret;
  admin.mfaRecoveryCodeHashes = admin.mfaPendingRecoveryCodeHashes ?? [];
  admin.mfaPendingSecret = undefined;
  admin.mfaPendingRecoveryCodeHashes = undefined;
  admin.mfaLastUsedWindow = undefined;
  await admin.save();

  // AUTH-05: Invalidate all existing sessions so previously issued tokens cannot
  // be used with a different MFA state.
  await AuthSessionModel.deleteMany({ accountId: admin._id.toString() }).exec();

  return { success: true, recoveryCodesCount: admin.mfaRecoveryCodeHashes.length };
};

export const disableAdminMfa = async (
  identity: AuthenticatedIdentity,
  input: AdminMfaDisableInput
): Promise<{ disabled: boolean }> => {
  if (identity.role !== 'ADMIN') throw new AppError('FORBIDDEN', 'MFA management is restricted to administrators', 403);
  const admin = await UserModel.findById(identity.id).select('+passwordHash +mfaSecret +mfaRecoveryCodeHashes').exec();
  if (!admin || !admin.passwordHash) throw new AppError('UNAUTHORIZED', 'Administrator account not found', 401);

  if (!(await bcrypt.compare(input.password, admin.passwordHash))) {
    throw new AppError('INVALID_CREDENTIALS', 'Incorrect password.', 401);
  }

  let codeValid = false;
  if (admin.mfaSecret && /^\d{6}$/.test(input.code.trim())) {
    codeValid = verifyTotpCode(admin.mfaSecret, input.code.trim(), 1).valid;
  } else if (admin.mfaRecoveryCodeHashes) {
    const hashed = hashRecoveryCode(input.code.trim());
    codeValid = admin.mfaRecoveryCodeHashes.includes(hashed);
  }

  if (!codeValid) {
    throw new AppError('INVALID_MFA_CODE', 'Invalid verification code or recovery code.', 400);
  }

  admin.mfaEnabled = false;
  admin.mfaSecret = undefined;
  admin.mfaRecoveryCodeHashes = undefined;
  admin.mfaPendingSecret = undefined;
  admin.mfaPendingRecoveryCodeHashes = undefined;
  admin.mfaLastUsedWindow = undefined;
  await admin.save();

  // AUTH-05: Revoke all existing sessions so previously issued tokens are invalidated.
  await AuthSessionModel.deleteMany({ accountId: admin._id.toString() }).exec();

  return { disabled: true };
};

export const getAdminMfaStatus = async (
  identity: AuthenticatedIdentity
): Promise<{ mfaEnabled: boolean; recoveryCodesRemaining: number }> => {
  if (identity.role !== 'ADMIN') throw new AppError('FORBIDDEN', 'Forbidden', 403);
  const admin = await UserModel.findById(identity.id).select('+mfaEnabled +mfaRecoveryCodeHashes').exec();
  return {
    mfaEnabled: Boolean(admin?.mfaEnabled),
    recoveryCodesRemaining: admin?.mfaRecoveryCodeHashes?.length ?? 0,
  };
};

const createSocialAccount = async (identity: VerifiedSocialIdentity): Promise<AccountWithPassword> => {
  const normalized = normalizeEmail(identity.email);
  const a = await UserModel.create({
    name: identity.name,
    email: normalized,
    authProvider: identity.provider,
    providerSubject: identity.providerSubject,
    role: 'USER',
    accountStatus: 'ACTIVE',
    emailVerified: true,
    savedFacilityIds: [],
  });
  return accountFrom(a._id.toString(), a.email, a.name, 'USER', 'ACTIVE');
};

export const socialLogin = async (
  provider: SocialProvider,
  credential: string,
  _roleHint: 'USER' = 'USER',
) => {
  void _roleHint;
  const verified = await verifySocialCredential(provider, credential);
  const normalizedEmail = normalizeEmail(verified.email);

  // 1. Check if external identity is already registered
  const linked = await ExternalIdentityModel.findOne({ provider, providerSubject: verified.providerSubject }).exec();
  if (linked) {
    let account = await findByIdentity({ id: linked.accountId, email: linked.email, role: linked.role, accountStatus: 'ACTIVE' });
    if (!account) {
      account = await findAccountByEmail(normalizedEmail);
      if (account) {
        linked.accountId = account.id;
        linked.email = account.email;
        linked.role = account.role;
        await linked.save();
      }
    }
    if (!account) throw new AppError('SOCIAL_ACCOUNT_NOT_FOUND', 'The linked ResQ account could not be found', 401);
    assertLoginAllowed(account.accountStatus);
    return createAuthResult(account);
  }

  // 2. Check legacy user linkage
  const legacyUser = await UserModel.findOne({ authProvider: provider, providerSubject: verified.providerSubject }).select('+passwordHash').exec();
  if (legacyUser) {
    const account = accountFrom(legacyUser._id.toString(), legacyUser.email, legacyUser.name, legacyUser.role, legacyUser.accountStatus, legacyUser.passwordHash);
    await ExternalIdentityModel.create({ provider, providerSubject: verified.providerSubject, accountId: account.id, role: account.role, email: account.email }).catch(() => null);
    assertLoginAllowed(account.accountStatus);
    return createAuthResult(account);
  }

  // 3. Deterministic linking to existing account with same verified email
  const existing = await findAccountByEmail(normalizedEmail);
  if (existing) {
    try {
      await ExternalIdentityModel.findOneAndUpdate(
        { provider, providerSubject: verified.providerSubject },
        { provider, providerSubject: verified.providerSubject, accountId: existing.id, role: existing.role, email: existing.email },
        { upsert: true, returnDocument: 'after' },
      ).exec();
    } catch {
      // Ignore concurrent upsert collision
    }
    if (existing.role === 'USER') {
      await UserModel.updateOne({ _id: existing.id }, { $set: { emailVerified: true } }).exec();
    }
    assertLoginAllowed(existing.accountStatus);
    return createAuthResult(existing);
  }

  // 4. New user onboarding via social sign-in
  try {
    const account = await createSocialAccount({ ...verified, email: normalizedEmail });
    await ExternalIdentityModel.create({
      provider,
      providerSubject: verified.providerSubject,
      accountId: account.id,
      role: account.role,
      email: normalizedEmail,
    });
    assertLoginAllowed(account.accountStatus);
    return createAuthResult(account);
  } catch (error: unknown) {
    const raceAccount = await findAccountByEmail(normalizedEmail);
    if (raceAccount) {
      await ExternalIdentityModel.findOneAndUpdate(
        { provider, providerSubject: verified.providerSubject },
        { provider, providerSubject: verified.providerSubject, accountId: raceAccount.id, role: raceAccount.role, email: raceAccount.email },
        { upsert: true, returnDocument: 'after' },
      ).exec();
      assertLoginAllowed(raceAccount.accountStatus);
      return createAuthResult(raceAccount);
    }
    throw error;
  }
};
export const linkSocialAccount=async(identity:AuthenticatedIdentity,provider:SocialProvider,credential:string)=>{
  const account=await findByIdentity(identity);if(!account)throw new AppError('UNAUTHORIZED','Authenticated account was not found',401);const verified=await verifySocialCredential(provider,credential);if(verified.email!==account.email)throw new AppError('ACCOUNT_LINKING_REQUIRED','The verified provider email must match your ResQ account email',409);
  const occupied=await ExternalIdentityModel.findOne({provider,providerSubject:verified.providerSubject}).exec();if(occupied&&occupied.accountId!==account.id)throw new AppError('SOCIAL_IDENTITY_ALREADY_LINKED','This provider identity is already linked to another ResQ account',409);
  const existingForAccount=await ExternalIdentityModel.findOne({accountId:account.id,provider}).exec();if(existingForAccount&&existingForAccount.providerSubject!==verified.providerSubject)throw new AppError('PROVIDER_ALREADY_LINKED','Another identity for this provider is already linked',409);
  if(!occupied)await ExternalIdentityModel.create({provider,providerSubject:verified.providerSubject,accountId:account.id,role:account.role,email:account.email});return publicIdentity(account);
};

const driverFieldsComplete=(d:Partial<DriverProfileInput>) => Boolean(d.fullName&&d.phone&&d.licenseNumber&&d.address&&d.city&&d.state&&d.country&&typeof d.registeredLatitude==='number'&&typeof d.registeredLongitude==='number');
export const updateDriverProfile=async(identity:AuthenticatedIdentity,input:DriverProfileInput)=>{
  if(identity.role!=='AMBULANCE_DRIVER')throw new AppError('FORBIDDEN','Only drivers can update driver profiles',403);const a=await AmbulanceDriverModel.findById(identity.id).exec();if(!a)throw new AppError('UNAUTHORIZED','Driver account was not found',401);
  if(await AmbulanceDriverModel.exists({licenseNumber:input.licenseNumber,_id:{$ne:a._id}}))throw new AppError('LICENSE_NUMBER_ALREADY_EXISTS','License number is already in use',409);
  a.fullName=input.fullName;a.phone=input.phone;a.licenseNumber=input.licenseNumber;a.address=input.address;a.city=input.city;a.state=input.state;a.country=input.country;a.registeredLatitude=input.registeredLatitude;a.registeredLongitude=input.registeredLongitude;a.profileCompletionStatus=driverFieldsComplete(input)?'COMPLETE':'INCOMPLETE';await a.save();
  return publicIdentity(accountFrom(a._id.toString(),a.email,a.fullName,'AMBULANCE_DRIVER',a.accountStatus,undefined,{profileCompletionStatus:a.profileCompletionStatus,licenseVerificationStatus:a.licenseVerificationStatus}));
};
export const getUserProfile=async(identity:AuthenticatedIdentity)=>{
  if(identity.role!=='USER')throw new AppError('FORBIDDEN','Only users can access the user profile',403);
  const user=await UserModel.findById(identity.id).select('-passwordHash').lean().exec();if(!user)throw new AppError('UNAUTHORIZED','User account was not found',401);
  return {id:String(user._id),name:user.name,email:user.email,phone:user.phone,address:user.address,city:user.city,state:user.state,country:user.country,latitude:user.latitude,longitude:user.longitude,createdAt:user.createdAt,updatedAt:user.updatedAt};
};

export const updateUserProfile=async(identity:AuthenticatedIdentity,input:UserProfileUpdateInput)=>{
  if(identity.role!=='USER')throw new AppError('FORBIDDEN','Only users can update the user profile',403);
  const user=await UserModel.findById(identity.id).exec();if(!user)throw new AppError('UNAUTHORIZED','User account was not found',401);
  if(input.phone&&input.phone!==user.phone&&await UserModel.exists({phone:input.phone,_id:{$ne:user._id}}))throw new AppError('PHONE_ALREADY_EXISTS','Phone number is already in use',409);
  const update={...input};Object.assign(user,update);await user.save();
  return getUserProfile(identity);
};

export const authenticateAccessToken=async(token:string)=>{
  const c=verifyToken(token,env.JWT_SECRET,'access');
  if (c.staffMemberId) return authenticateHospitalStaffAccess(c);
  if (c.role === 'ADMIN') {
    if (!c.sid) throw new AppError('INVALID_TOKEN', 'Administrator session is invalid. Please sign in again.', 401);
    const activeSession = await AuthSessionModel.exists({
      tokenId: c.sid,
      accountId: c.sub,
      role: 'ADMIN',
      revokedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    }).exec();
    if (!activeSession) throw new AppError('SESSION_REVOKED', 'Administrator session has been revoked. Please sign in again.', 401);
  }
  const identity:AuthenticatedIdentity={id:c.sub,email:c.email,name:c.name??c.email,role:c.role,accountStatus:c.accountStatus,verificationStatus:c.verificationStatus,profileCompletionStatus:c.profileCompletionStatus,licenseVerificationStatus:c.licenseVerificationStatus};
  const account=await findByIdentity(identity);if(!account||account.email!==identity.email||account.role!==identity.role)throw new AppError('INVALID_TOKEN','Authentication token is invalid',401);assertLoginAllowed(account.accountStatus);return publicIdentity(account);
};
export const refreshAuthentication=async(refreshToken:string)=>{
  const c=verifyToken(refreshToken,env.JWT_REFRESH_SECRET,'refresh');
  if (c.staffMemberId) return refreshHospitalStaffAuthentication(refreshToken, c);
  if(!c.jti)throw new AppError('INVALID_TOKEN','Refresh token is invalid',401);
  const s=await AuthSessionModel.findOneAndDelete({
    tokenId:c.jti,
    accountId:c.sub,
    role:c.role,
    tokenHash:hashToken(refreshToken),
    revokedAt:{ $exists:false },
    expiresAt:{ $gt:new Date() },
  }).exec();
  if(!s)throw new AppError('INVALID_TOKEN','Refresh token is invalid',401);
  const account=await findByIdentity({id:c.sub,email:c.email,name:c.name??c.email,role:c.role,accountStatus:c.accountStatus});if(!account)throw new AppError('INVALID_TOKEN','Refresh token is invalid',401);assertLoginAllowed(account.accountStatus);
  return createAuthResult(account,{ip:s.ipAddress,userAgent:s.userAgent});
};
export const logout=async(refreshToken:string|undefined)=>{if(!refreshToken)return;try{const c=verifyToken(refreshToken,env.JWT_REFRESH_SECRET,'refresh');if(c.staffMemberId){await revokeHospitalStaffSession(c);return;}if(c.jti)await AuthSessionModel.deleteOne({tokenId:c.jti}).exec();}catch(error:unknown){void error;}};
export const getCurrentUser = async (identity: AuthenticatedIdentity) => {
  if (identity.staffMemberId) return getHospitalStaffIdentity(identity);
  const a = await findByIdentity(identity);
  if (!a) throw new AppError('UNAUTHORIZED', 'Authenticated account was not found', 401);
  const base = publicIdentity(a);
  if (identity.role === 'ADMIN') {
    const adminDoc = await UserModel.findById(identity.id)
      .select('adminProfile mfaEnabled lastLoginAt')
      .lean()
      .exec();
    const adminRole = adminDoc?.adminProfile?.adminRole ?? 'SUPER_ADMIN';
    const permissions = resolveAdminPermissions(adminRole, adminDoc?.adminProfile?.permissions ?? []);
    return {
      ...base,
      mfaEnabled: Boolean(adminDoc?.mfaEnabled),
      lastLoginAt: adminDoc?.lastLoginAt,
      adminProfile: {
        adminRole,
        permissions,
        assignedRegions: adminDoc?.adminProfile?.assignedRegions ?? [],
        department: adminDoc?.adminProfile?.department,
      },
    };
  }
  return base;
};

export const getActiveProvidersForRegistration = async () => {
  const providers = await AmbulanceProviderModel.find({ accountStatus: 'ACTIVE', verificationStatus: 'VERIFIED' })
    .select('_id name registrationNumber serviceType city state')
    .lean()
    .exec();
  return providers.map((p) => ({
    id: p._id.toString(),
    name: p.name,
    registrationNumber: p.registrationNumber,
    serviceType: p.serviceType,
    city: p.city,
    state: p.state,
  }));
};

// -----------------------------------------------------------------------
// Password Reset (token-based, delivered via email)
// - The raw token is NEVER returned through the API. It is delivered only
//   through the configured mail channel (see services/mailer.ts).
// - Only a SHA-256 hash of the token is stored, with a 30-minute expiry.
// - Responses are generic whether or not the account exists.
// - A successful reset invalidates all existing auth sessions.
// -----------------------------------------------------------------------

const RESET_TOKEN_HASH_ROUNDS = 10;
const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
const OTP_MAX_ATTEMPTS = 3;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_ACCOUNT_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const OTP_ACCOUNT_RATE_MAX = 5;
const OTP_IP_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const OTP_IP_RATE_MAX = 15;
const RESET_SESSION_TTL_MS = 10 * 60 * 1000; // 10 minutes

const getOtpHmacKey = (): string => env.OTP_HASH_SECRET || env.JWT_SECRET;
const hashOtp = (normalizedEmail: string, otp: string): string =>
  createHmac('sha256', getOtpHmacKey()).update(`${normalizedEmail}:${otp}`).digest('hex');

const hashesEqual = (aHex: string, bHex: string): boolean => {
  if (aHex.length !== bHex.length) return false;
  return timingSafeEqual(Buffer.from(aHex, 'hex'), Buffer.from(bHex, 'hex'));
};

const otpAccountBuckets = new Map<string, { timestamps: number[]; lastSentAt: number }>();
const otpIpBuckets = new Map<string, number[]>();

export const resetPasswordOtpRateLimits = (): void => {
  otpAccountBuckets.clear();
  otpIpBuckets.clear();
};

const findModelByEmail = async (email: string) => {
  const n = normalizeEmail(email);
  const user = await UserModel.findOne({ email: n }).exec();
  if (user) return { model: UserModel as typeof UserModel, doc: user as typeof user, role: user.role };
  const hospital = await HospitalModel.findOne({ email: n }).exec();
  if (hospital) return { model: HospitalModel as typeof HospitalModel, doc: hospital as typeof hospital, role: 'HOSPITAL' as const };
  const provider = await AmbulanceProviderModel.findOne({ email: n }).exec();
  if (provider) return { model: AmbulanceProviderModel as typeof AmbulanceProviderModel, doc: provider as typeof provider, role: 'AMBULANCE_PROVIDER' as const };
  const driver = await AmbulanceDriverModel.findOne({ email: n }).exec();
  if (driver) return { model: AmbulanceDriverModel as typeof AmbulanceDriverModel, doc: driver as typeof driver, role: 'AMBULANCE_DRIVER' as const };
  return null;
};

const findAccountDocByIdAndRole = async (accountId: string, accountRole: string) => {
  if (accountRole === 'USER' || accountRole === 'ADMIN') {
    return UserModel.findById(accountId).exec();
  }
  if (accountRole === 'HOSPITAL') {
    return HospitalModel.findById(accountId).exec();
  }
  if (accountRole === 'AMBULANCE_PROVIDER') {
    return AmbulanceProviderModel.findById(accountId).exec();
  }
  if (accountRole === 'AMBULANCE_DRIVER') {
    return AmbulanceDriverModel.findById(accountId).exec();
  }
  return null;
};

export const initiatePasswordReset = async (
  email: string,
  sendMail: MailSender = defaultMailSender,
  context?: { ip?: string },
): Promise<{ cooldownSeconds: number }> => {
  const normalizedEmail = normalizeEmail(email);
  const nowMs = Date.now();
  const now = new Date(nowMs);

  // Per-IP rate limit
  if (context?.ip) {
    const ipRecent = (otpIpBuckets.get(context.ip) ?? []).filter((ts) => nowMs - ts < OTP_IP_RATE_WINDOW_MS);
    if (ipRecent.length >= OTP_IP_RATE_MAX) {
      otpIpBuckets.set(context.ip, ipRecent);
      throw new AppError(
        'RATE_LIMITED',
        'Too many password reset requests from this network. Please try again later.',
        429,
      );
    }
    ipRecent.push(nowMs);
    otpIpBuckets.set(context.ip, ipRecent);
  }

  // Per-account 60-second resend cooldown & per-account rate limit (checked before account lookup to prevent enumeration)
  const existingBucket = otpAccountBuckets.get(normalizedEmail) ?? { timestamps: [], lastSentAt: 0 };
  const elapsedSinceLast = nowMs - existingBucket.lastSentAt;
  if (existingBucket.lastSentAt > 0 && elapsedSinceLast < OTP_RESEND_COOLDOWN_MS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedSinceLast) / 1000));
    throw new AppError(
      'OTP_COOLDOWN',
      `Please wait ${retryAfterSeconds} seconds before requesting another verification code.`,
      429,
      { retryAfterSeconds },
    );
  }

  const recentAccountRequests = existingBucket.timestamps.filter((ts) => nowMs - ts < OTP_ACCOUNT_RATE_WINDOW_MS);
  if (recentAccountRequests.length >= OTP_ACCOUNT_RATE_MAX) {
    otpAccountBuckets.set(normalizedEmail, {
      timestamps: recentAccountRequests,
      lastSentAt: existingBucket.lastSentAt,
    });
    throw new AppError(
      'RATE_LIMITED',
      'Too many password reset requests for this account. Please try again later.',
      429,
    );
  }

  const prevLastSentAt = existingBucket.lastSentAt;
  recentAccountRequests.push(nowMs);
  otpAccountBuckets.set(normalizedEmail, {
    timestamps: recentAccountRequests,
    lastSentAt: nowMs,
  });

  // Always return identical generic response whether account exists or not to prevent account enumeration.
  const found = await findModelByEmail(normalizedEmail);
  if (!found) {
    hashOtp(normalizedEmail, '000000');
    await bcrypt.hash('timing-safe-fake', RESET_TOKEN_HASH_ROUNDS);
    return { cooldownSeconds: Math.ceil(OTP_RESEND_COOLDOWN_MS / 1000) };
  }

  // Invalidate any previously active OTPs for this email before issuing a new one.
  await PasswordResetOtpModel.updateMany(
    { email: normalizedEmail, usedAt: null, invalidatedAt: null },
    { $set: { invalidatedAt: now } },
  ).exec();

  const otp = randomInt(100000, 1000000).toString();
  const otpHash = hashOtp(normalizedEmail, otp);
  const expiresAt = new Date(nowMs + OTP_EXPIRY_MS);
  const accountId = (found.doc as unknown as { _id: { toString(): string } })._id.toString();

  const otpRecord = await PasswordResetOtpModel.create({
    email: normalizedEmail,
    accountId,
    accountRole: found.role,
    otpHash,
    expiresAt,
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    requestIp: context?.ip ?? null,
  });

  try {
    await sendPasswordResetOtpEmail(normalizedEmail, otp, 5, sendMail);
  } catch (err) {
    // Roll back active OTP and cooldown if email delivery failed, without exposing account existence.
    otpRecord.invalidatedAt = new Date();
    await otpRecord.save();
    const rolledBack = recentAccountRequests.slice(0, -1);
    otpAccountBuckets.set(normalizedEmail, {
      timestamps: rolledBack,
      lastSentAt: prevLastSentAt,
    });
    console.error('[auth] Password reset email delivery failed:', err instanceof Error ? err.message : 'unknown error');
  }

  return { cooldownSeconds: Math.ceil(OTP_RESEND_COOLDOWN_MS / 1000) };
};

export const verifyPasswordResetOtp = async (
  email: string,
  otp: string,
): Promise<{ resetSessionToken: string; expiresInSeconds: number }> => {
  const normalizedEmail = normalizeEmail(email);
  const cleanOtp = otp.trim();
  const now = new Date();

  const record = await PasswordResetOtpModel.findOne({
    email: normalizedEmail,
    usedAt: null,
    invalidatedAt: null,
  })
    .sort({ createdAt: -1 })
    .exec();

  if (!record) {
    throw new AppError('INVALID_OR_EXPIRED_OTP', 'Invalid or expired verification code.', 400);
  }

  if (record.expiresAt.getTime() <= now.getTime()) {
    record.invalidatedAt = now;
    await record.save();
    throw new AppError('OTP_EXPIRED', 'Verification code has expired. Please request a new code.', 400);
  }

  if (record.attempts >= record.maxAttempts) {
    record.invalidatedAt = now;
    await record.save();
    throw new AppError(
      'OTP_MAX_ATTEMPTS',
      'Maximum verification attempts exceeded. Please request a new code.',
      400,
      { remainingAttempts: 0 },
    );
  }

  const candidateHash = hashOtp(normalizedEmail, cleanOtp);
  if (!hashesEqual(candidateHash, record.otpHash)) {
    record.attempts += 1;
    if (record.attempts >= record.maxAttempts) {
      record.invalidatedAt = now;
    }
    await record.save();
    const remainingAttempts = Math.max(0, record.maxAttempts - record.attempts);
    if (remainingAttempts === 0) {
      throw new AppError(
        'OTP_MAX_ATTEMPTS',
        'Maximum verification attempts exceeded. Please request a new code.',
        400,
        { remainingAttempts: 0 },
      );
    }
    throw new AppError(
      'INVALID_OTP',
      `Invalid verification code. ${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} remaining.`,
      400,
      { remainingAttempts },
    );
  }

  const resetSessionToken = randomBytes(32).toString('hex');
  record.verifiedAt = now;
  record.resetSessionHash = hashToken(resetSessionToken);
  record.resetSessionExpiresAt = new Date(now.getTime() + RESET_SESSION_TTL_MS);
  await record.save();

  return {
    resetSessionToken,
    expiresInSeconds: Math.floor(RESET_SESSION_TTL_MS / 1000),
  };
};

export const completePasswordResetWithOtp = async (input: {
  email?: string;
  otp?: string;
  resetSessionToken?: string;
  password: string;
}): Promise<void> => {
  const now = new Date();
  let record = null;

  if (input.resetSessionToken) {
    const sessionHash = hashToken(input.resetSessionToken);
    record = await PasswordResetOtpModel.findOne({
      resetSessionHash: sessionHash,
      usedAt: null,
      invalidatedAt: null,
      resetSessionExpiresAt: { $gt: now },
    }).exec();
    if (!record) {
      throw new AppError(
        'INVALID_RESET_TOKEN',
        'Password reset session is invalid or has expired. Please request a new code.',
        400,
      );
    }
  } else if (input.email && input.otp) {
    const normalizedEmail = normalizeEmail(input.email);
    const cleanOtp = input.otp.trim();
    record = await PasswordResetOtpModel.findOne({
      email: normalizedEmail,
      usedAt: null,
      invalidatedAt: null,
    })
      .sort({ createdAt: -1 })
      .exec();

    if (!record) {
      throw new AppError('INVALID_OR_EXPIRED_OTP', 'Invalid or expired verification code.', 400);
    }
    if (record.expiresAt.getTime() <= now.getTime()) {
      record.invalidatedAt = now;
      await record.save();
      throw new AppError('OTP_EXPIRED', 'Verification code has expired. Please request a new code.', 400);
    }
    if (record.attempts >= record.maxAttempts) {
      record.invalidatedAt = now;
      await record.save();
      throw new AppError(
        'OTP_MAX_ATTEMPTS',
        'Maximum verification attempts exceeded. Please request a new code.',
        400,
        { remainingAttempts: 0 },
      );
    }
    if (!hashesEqual(hashOtp(normalizedEmail, cleanOtp), record.otpHash)) {
      record.attempts += 1;
      if (record.attempts >= record.maxAttempts) {
        record.invalidatedAt = now;
      }
      await record.save();
      const remainingAttempts = Math.max(0, record.maxAttempts - record.attempts);
      if (remainingAttempts === 0) {
        throw new AppError(
          'OTP_MAX_ATTEMPTS',
          'Maximum verification attempts exceeded. Please request a new code.',
          400,
          { remainingAttempts: 0 },
        );
      }
      throw new AppError(
        'INVALID_OTP',
        `Invalid verification code. ${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} remaining.`,
        400,
        { remainingAttempts },
      );
    }
  } else {
    throw new AppError('INVALID_RESET_TOKEN', 'Verification code or reset session is required.', 400);
  }

  const doc = await findAccountDocByIdAndRole(record.accountId, record.accountRole);
  if (!doc) {
    throw new AppError('INVALID_RESET_TOKEN', 'Account no longer exists.', 400);
  }

  (doc as unknown as { passwordHash?: string }).passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  await doc.save();

  // Mark OTP as used and invalidate all other active OTPs for this email (prevents replay attacks).
  record.usedAt = now;
  record.invalidatedAt = now;
  record.resetSessionHash = null;
  record.resetSessionExpiresAt = null;
  await record.save();

  await PasswordResetOtpModel.updateMany(
    { email: record.email, usedAt: null, invalidatedAt: null },
    { $set: { invalidatedAt: now } },
  ).exec();

  // Revoke all existing sessions across all devices.
  await AuthSessionModel.deleteMany({ accountId: record.accountId }).exec();
};

export const completePasswordReset = async (rawToken: string, newPassword: string): Promise<void> => {
  if (!rawToken || rawToken.length < 32) throw new AppError('INVALID_RESET_TOKEN', 'Password reset token is invalid or has expired', 400);
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const findByResetToken = async () => {
    const u = await UserModel.findOne({ passwordResetTokenHash: tokenHash, passwordResetExpiresAt: { $gt: now } }).exec();
    if (u) return u as { passwordHash?: string; passwordResetTokenHash?: string; passwordResetExpiresAt?: Date; save: () => Promise<unknown> };
    const h = await HospitalModel.findOne({ passwordResetTokenHash: tokenHash, passwordResetExpiresAt: { $gt: now } }).exec();
    if (h) return h as { passwordHash?: string; passwordResetTokenHash?: string; passwordResetExpiresAt?: Date; save: () => Promise<unknown> };
    const p = await AmbulanceProviderModel.findOne({ passwordResetTokenHash: tokenHash, passwordResetExpiresAt: { $gt: now } }).exec();
    if (p) return p as { passwordHash?: string; passwordResetTokenHash?: string; passwordResetExpiresAt?: Date; save: () => Promise<unknown> };
    const d = await AmbulanceDriverModel.findOne({ passwordResetTokenHash: tokenHash, passwordResetExpiresAt: { $gt: now } }).exec();
    if (d) return d as { passwordHash?: string; passwordResetTokenHash?: string; passwordResetExpiresAt?: Date; save: () => Promise<unknown> };
    return null;
  };
  const doc = await findByResetToken();
  if (!doc) throw new AppError('INVALID_RESET_TOKEN', 'Password reset token is invalid or has expired', 400);
  doc.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  doc.passwordResetTokenHash = undefined;
  doc.passwordResetExpiresAt = undefined;
  await doc.save();
  const docId = (doc as unknown as { _id?: { toString(): string } })._id?.toString();
  if (docId) {
    await AuthSessionModel.deleteMany({ accountId: docId }).exec();
  }
};

