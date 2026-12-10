export type UserRole='USER'|'HOSPITAL'|'AMBULANCE_DRIVER'|'ADMIN';
export type AccountStatus='PENDING'|'ACTIVE'|'SUSPENDED'|'REJECTED';
export type VerificationStatus='PENDING'|'VERIFIED'|'REJECTED';
export type SocialProvider='GOOGLE'|'MICROSOFT';
export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  role: UserRole;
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
  staffMemberId?: string;
  staffRole?: string;
  permissions?: string[];
  mfaEnabled?: boolean;
}
export interface AuthResponse { success:true; data:{user:AuthUser}; }
export interface HospitalStaffMfaChallengeResponse {
  success: true;
  data: { mfaRequired: true; mfaToken: string; user: { email: string; name: string; role: 'HOSPITAL'; staffRole: string } };
}
export type HospitalStaffLoginResponse = AuthResponse | HospitalStaffMfaChallengeResponse;
export interface CurrentUserResponse { success:true; data:AuthUser; }
export interface AdminLoginIdentity { email:string; name:string; role:'ADMIN'; }
export type AdminLoginResponse =
  | { success:true; data:{mfaRequired:true; mfaToken:string; user:AdminLoginIdentity}; }
  | { success:true; data:{mfaRequired:false; mfaSetupRequired:true; mfaSetupToken:string; user:AdminLoginIdentity}; }
  | AuthResponse;
export interface AdminMfaSetupResponse { success:true; data:{secret:string; otpauthUri:string; recoveryCodes:string[]}; }
export type LoginRoleHint='USER'|'HOSPITAL'|'AMBULANCE_DRIVER';
export interface LoginRequest { email:string; password:string; roleHint?:LoginRoleHint; }
export interface HospitalStaffLoginRequest { hospitalRegistrationNumber: string; email: string; password: string; }
export interface SocialAuthRequest { credential:string; roleHint?:'USER'; }
export interface UserRegistrationRequest extends LoginRequest { name:string; phone:string; address?:string; city?:string; state?:string; country?:string; latitude?:number; longitude?:number; }
export interface HospitalRegistrationRequest extends LoginRequest { name:string; phone:string; registrationNumber:string; hospitalType:string; services:string[]; capabilities:string[]; address?:string; city?:string; state?:string; country?:string; latitude?:number; longitude?:number; }
export interface AmbulanceDriverRegistrationRequest extends LoginRequest { fullName:string; phone:string; licenseNumber:string; providerId?:string; assignedAmbulanceId?:string; address?:string; city?:string; state?:string; country?:string; registeredLatitude?:number; registeredLongitude?:number; }
export interface DriverProfileRequest { fullName:string; phone:string; licenseNumber:string; address:string; city:string; state:string; country:string; registeredLatitude:number; registeredLongitude:number; }
export interface AuthState { user:AuthUser|null; isAuthenticated:boolean; isLoading:boolean; }
export interface ApiErrorBody { success:false; error:{code:string;message:string;details?:unknown}; }
