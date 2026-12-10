import type {
  AmbulanceDriverRegistrationRequest, ApiErrorBody, AuthResponse,
  AuthUser, CurrentUserResponse, HospitalRegistrationRequest, LoginRequest, SocialAuthRequest, UserRegistrationRequest,
  AdminLoginResponse,
  HospitalStaffLoginRequest,
  HospitalStaffLoginResponse,
} from '../types/auth';
import { API_BASE_URL, authenticatedFetch } from './apiConfig';

export class AuthApiError extends Error {
  readonly status:number; readonly code:string;
  constructor(status:number,code:string,message:string){super(message);this.name='AuthApiError';this.status=status;this.code=code;}
}
const isApiErrorBody=(value:unknown):value is ApiErrorBody=>{if(!value||typeof value!=='object')return false;const body=value as Record<string,unknown>;const error=body.error;if(!error||typeof error!=='object')return false;const e=error as Record<string,unknown>;return body.success===false&&typeof e.code==='string'&&typeof e.message==='string';};
const parseResponse=async<T>(response:Response):Promise<T>=>{const type=response.headers.get('content-type')??'';const body:unknown=type.includes('application/json')?await response.json():null;if(!response.ok){if(isApiErrorBody(body))throw new AuthApiError(response.status,body.error.code,body.error.message);throw new AuthApiError(response.status,'REQUEST_FAILED','The request could not be completed.');}return body as T;};
const request=async<T>(path:string,init:RequestInit={}):Promise<T>=>{const response=await authenticatedFetch(`${API_BASE_URL}${path}`,{...init,headers:{'Content-Type':'application/json',...(init.headers??{})}});return parseResponse<T>(response);};
const postJson=<T>(path:string,body:unknown):Promise<T>=>request<T>(path,{method:'POST',body:JSON.stringify(body)});
const requestWithBearer=async<T>(path:string,token:string,init:RequestInit={}):Promise<T>=>{
 const response=await fetch(`${API_BASE_URL}${path}`,{
  ...init,
  credentials:'include',
  headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`,...(init.headers??{})},
 });
 return parseResponse<T>(response);
};
export const authApi={
 login:(input:LoginRequest):Promise<AuthResponse>=>postJson('/auth/login',input),
 hospitalStaffLogin:(input:HospitalStaffLoginRequest):Promise<HospitalStaffLoginResponse>=>postJson('/auth/hospital-staff/login',input),
 verifyHospitalStaffMfaLogin:(input:{mfaToken:string;code:string}):Promise<AuthResponse>=>postJson('/auth/hospital-staff/mfa/verify-login',input),
 activateHospitalStaff:(input:{token:string;password:string})=>postJson<{success:true;data:{activated:boolean}}>('/auth/hospital-staff/activate',input),
 requestHospitalStaffPasswordReset:(input:{hospitalRegistrationNumber:string;email:string})=>postJson<{success:true;data:{message:string}}>('/auth/hospital-staff/forgot-password',input),
 resetHospitalStaffPassword:(input:{token:string;password:string})=>postJson<{success:true;data:{reset:boolean}}>('/auth/hospital-staff/reset-password',input),
 setupHospitalStaffMfa:()=>request<{success:true;data:{secret:string;otpauthUri:string;recoveryCodes:string[]}}>('/auth/hospital-staff/mfa/setup',{method:'POST'}),
 confirmHospitalStaffMfa:(code:string)=>postJson<{success:true;data:{enabled:boolean;recoveryCodesCount:number}}>('/auth/hospital-staff/mfa/confirm',{code}),
 disableHospitalStaffMfa:(input:{password:string;code:string})=>postJson<{success:true;data:{disabled:boolean}}>('/auth/hospital-staff/mfa/disable',input),
 adminLogin:(input:LoginRequest):Promise<AdminLoginResponse>=>postJson('/auth/admin/login',input),
 adminMfaVerifyLogin:(input:{mfaToken:string;code:string}):Promise<AuthResponse>=>postJson('/auth/admin/mfa/verify-login',input),
 adminMfaStatus:()=>request<{success:true;data:{mfaEnabled:boolean;recoveryCodesRemaining:number}}>('/auth/admin/mfa/status'),
 adminMfaSetup:(token:string)=>requestWithBearer<{success:true;data:{secret:string;otpauthUri:string;recoveryCodes:string[]}}>('/auth/admin/mfa/setup',token,{method:'POST'}),
 adminMfaConfirmSetup:(token:string,code:string)=>requestWithBearer<{success:true;data:{success:boolean;recoveryCodesCount:number}}>('/auth/admin/mfa/confirm',token,{method:'POST',body:JSON.stringify({code})}),
 registerUser:(input:UserRegistrationRequest):Promise<{success:true;data:AuthUser}>=>postJson('/auth/register/user',input),
 registerHospital:(input:HospitalRegistrationRequest):Promise<{success:true;data:AuthUser}>=>postJson('/auth/register/hospital',input),
 registerAmbulanceDriver:(input:AmbulanceDriverRegistrationRequest):Promise<{success:true;data:AuthUser}>=>postJson('/auth/register/ambulance-driver',input),
 socialLogin:(provider:'google'|'microsoft',input:SocialAuthRequest):Promise<AuthResponse>=>postJson(`/auth/${provider}`,input),
 linkSocial:(provider:'google'|'microsoft',input:SocialAuthRequest):Promise<{success:true;data:AuthUser}>=>postJson(`/auth/link/${provider}`,input),
 me:():Promise<CurrentUserResponse>=>request('/auth/me'),
 logout:():Promise<{success:true;data:{loggedOut:boolean}}>=>postJson('/auth/logout',{}),
 refresh:():Promise<AuthResponse>=>postJson('/auth/refresh',{}),
 forgotPassword:(input:{email:string}):Promise<{success:true;data:{message:string;cooldownSeconds?:number}}>=>postJson('/auth/forgot-password',input),
 verifyResetOtp:(input:{email:string;otp:string}):Promise<{success:true;data:{verified:boolean;resetSessionToken:string;expiresInSeconds:number}}>=>postJson('/auth/verify-reset-otp',input),
 resetPassword:(input:{token?:string;resetSessionToken?:string;email?:string;otp?:string;password:string}):Promise<{success:true;data:{message:string}}>=>postJson('/auth/reset-password',input),
};
export const getAuthApiBaseUrl=():string=>API_BASE_URL;
