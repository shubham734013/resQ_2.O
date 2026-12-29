import type { Request, Response } from 'express';
import type { AuthenticatedRequest, SocialProvider } from '../types/auth.js';
import {
  adminLogin,
  getCurrentUser,
  login,
  logout,
  refreshAuthentication,
  registerAmbulanceDriver,
  registerHospital,
  registerUser,
  socialLogin,
  linkSocialAccount,
  updateDriverProfile,
  initiatePasswordReset,
  verifyPasswordResetOtp,
  completePasswordReset,
  completePasswordResetWithOtp,
  verifyAdminMfaLogin,
  setupAdminMfa,
  confirmAdminMfaSetup,
  disableAdminMfa,
  getAdminMfaStatus,
} from '../services/authService.js';
import {
  activateHospitalStaff,
  loginHospitalStaff,
  requestHospitalStaffPasswordReset,
  resetHospitalStaffPassword,
  verifyHospitalStaffMfaLogin,
  setupHospitalStaffMfa,
  confirmHospitalStaffMfa,
  disableHospitalStaffMfa,
} from '../services/hospitalStaffAuthService.js';
import { clearAuthCookies, getCookie, REFRESH_TOKEN_COOKIE, setAuthCookies } from '../utils/cookies.js';
import { sendSuccess } from '../utils/apiResponse.js';
import type {
  AmbulanceDriverRegistrationInput,
  HospitalRegistrationInput,
  LoginInput,
  UserRegistrationInput,
  SocialAuthInput,
  DriverProfileInput,
  ForgotPasswordInput,
  VerifyResetOtpInput,
  ResetPasswordInput,
  AdminMfaVerifyLoginInput,
  AdminMfaConfirmSetupInput,
  AdminMfaDisableInput,
} from '../schemas/auth.js';

export const registerUserController = async (req: Request, res: Response) => {
  const result = await registerUser(req.body as UserRegistrationInput);
  setAuthCookies(res, result.accessToken, result.refreshToken);
  sendSuccess(res, { ...result.user, user: result.user }, 201);
};
export const registerHospitalController=async(req:Request,res:Response)=>{sendSuccess(res,await registerHospital(req.body as HospitalRegistrationInput),201);};
export const registerAmbulanceDriverController=async(req:Request,res:Response)=>{sendSuccess(res,await registerAmbulanceDriver(req.body as AmbulanceDriverRegistrationInput),201);};
const sendLoginResponse=(res:Response,result:Awaited<ReturnType<typeof login>>)=>{setAuthCookies(res,result.accessToken,result.refreshToken);sendSuccess(res,{user:result.user});};
export const loginController=async(req:Request,res:Response)=>sendLoginResponse(res,await login(req.body as LoginInput));
export const adminLoginController = async (req: Request, res: Response) => {
  const result = await adminLogin(req.body as LoginInput, { ip: req.ip, userAgent: req.get('user-agent') });
  if (result.mfaRequired) {
    // MFA enrolled — return challenge token; no session yet.
    sendSuccess(res, {
      mfaRequired: true,
      mfaToken: result.mfaToken,
      user: result.user,
    });
    return;
  }
  if (result.mfaSetupRequired) {
    // AUTH-02: MFA not enrolled — return restricted setup token ONLY. No auth cookies.
    sendSuccess(res, {
      mfaRequired: false,
      mfaSetupRequired: true,
      mfaSetupToken: result.mfaSetupToken,
      user: result.user,
    });
    return;
  }
  // Fully authenticated (unreachable in production once MFA is mandatory)
  sendLoginResponse(res, result);
};

export const adminMfaVerifyLoginController = async (req: Request, res: Response) => {
  const result = await verifyAdminMfaLogin(req.body as AdminMfaVerifyLoginInput, {
    ip: req.ip,
    userAgent: req.get('user-agent'),
  });
  sendLoginResponse(res, result);
};

export const adminMfaSetupController = async (req: AuthenticatedRequest, res: Response) => {
  const result = await setupAdminMfa(req.auth!);
  sendSuccess(res, result);
};

export const adminMfaConfirmSetupController = async (req: AuthenticatedRequest, res: Response) => {
  const result = await confirmAdminMfaSetup(req.auth!, (req.body as AdminMfaConfirmSetupInput).code);
  sendSuccess(res, result);
};

export const adminMfaDisableController = async (req: AuthenticatedRequest, res: Response) => {
  const result = await disableAdminMfa(req.auth!, req.body as AdminMfaDisableInput);
  sendSuccess(res, result);
};

export const adminMfaStatusController = async (req: AuthenticatedRequest, res: Response) => {
  const result = await getAdminMfaStatus(req.auth!);
  sendSuccess(res, result);
};

export const hospitalStaffLoginController = async (req: Request, res: Response) => {
  const result = await loginHospitalStaff(req.body as {
    hospitalRegistrationNumber: string;
    email: string;
    password: string;
  });
  if (!('accessToken' in result)) {
    clearAuthCookies(res);
    sendSuccess(res, result);
    return;
  }
  setAuthCookies(res, result.accessToken, result.refreshToken);
  sendSuccess(res, { user: result.user });
};

export const hospitalStaffMfaVerifyLoginController = async (req: Request, res: Response) => {
  const result = await verifyHospitalStaffMfaLogin(req.body as { mfaToken: string; code: string });
  setAuthCookies(res, result.accessToken, result.refreshToken);
  sendSuccess(res, { user: result.user });
};

export const hospitalStaffMfaSetupController = async (req: AuthenticatedRequest, res: Response) =>
  sendSuccess(res, await setupHospitalStaffMfa(req.auth!));

export const hospitalStaffMfaConfirmController = async (req: AuthenticatedRequest, res: Response) =>
  sendSuccess(res, await confirmHospitalStaffMfa(req.auth!, (req.body as { code: string }).code));

export const hospitalStaffMfaDisableController = async (req: AuthenticatedRequest, res: Response) =>
  sendSuccess(res, await disableHospitalStaffMfa(
    req.auth!,
    req.body as { password: string; code: string },
  ));

export const hospitalStaffActivationController = async (req: Request, res: Response) => {
  sendSuccess(res, await activateHospitalStaff(req.body as { token: string; password: string }));
};

export const hospitalStaffForgotPasswordController = async (req: Request, res: Response) => {
  await requestHospitalStaffPasswordReset(req.body as { hospitalRegistrationNumber: string; email: string });
  sendSuccess(res, { message: 'If this staff account exists, a password reset link has been sent.' });
};

export const hospitalStaffResetPasswordController = async (req: Request, res: Response) => {
  sendSuccess(res, await resetHospitalStaffPassword(req.body as { token: string; password: string }));
};
export const socialLoginController=async(req:Request,res:Response)=>{
  const provider= req.params.provider as SocialProvider;
  const input=req.body as SocialAuthInput;
  const result=await socialLogin(provider,input.credential,input.roleHint);
  sendLoginResponse(res,result);
};
export const linkSocialController=async(req:AuthenticatedRequest,res:Response)=>{
  const provider=req.params.provider as SocialProvider;
  const input=req.body as SocialAuthInput;
  const user=await linkSocialAccount(req.auth!,provider,input.credential);
  sendSuccess(res,user);
};
export const meController=async(req:AuthenticatedRequest,res:Response)=>sendSuccess(res,await getCurrentUser(req.auth!));
export const logoutController=async(req:Request,res:Response)=>{await logout(getCookie(req,REFRESH_TOKEN_COOKIE));clearAuthCookies(res);sendSuccess(res,{loggedOut:true});};
export const refreshController=async(req:Request,res:Response)=>{const token=getCookie(req,REFRESH_TOKEN_COOKIE);if(!token){res.status(401).json({success:false,error:{code:'UNAUTHORIZED',message:'Refresh session is required'}});return;}const result=await refreshAuthentication(token);setAuthCookies(res,result.accessToken,result.refreshToken);sendSuccess(res,{user:result.user});};
export const driverProfileController=async(req:AuthenticatedRequest,res:Response)=>sendSuccess(res,await updateDriverProfile(req.auth!,req.body as DriverProfileInput));
export const forgotPasswordController = async (req: Request, res: Response): Promise<void> => {
  const { email } = (req.body as ForgotPasswordInput);
  const result = await initiatePasswordReset(email, undefined, { ip: req.ip });
  // Generic response: identical whether or not the account exists, and it
  // never contains the raw OTP. The 6-digit code is delivered by email only.
  sendSuccess(res, {
    message: 'If an account with this email exists, a 6-digit verification code has been sent.',
    cooldownSeconds: result.cooldownSeconds,
  });
};

export const verifyResetOtpController = async (req: Request, res: Response): Promise<void> => {
  const { email, otp } = (req.body as VerifyResetOtpInput);
  const result = await verifyPasswordResetOtp(email, otp);
  sendSuccess(res, {
    verified: true,
    resetSessionToken: result.resetSessionToken,
    expiresInSeconds: result.expiresInSeconds,
  });
};

export const resetPasswordController = async (req: Request, res: Response): Promise<void> => {
  const { token, resetSessionToken, email, otp, password } = (req.body as ResetPasswordInput);
  if (token && !resetSessionToken && !otp) {
    await completePasswordReset(token, password);
  } else {
    await completePasswordResetWithOtp({ email, otp, resetSessionToken, password });
  }
  sendSuccess(res, { message: 'Password updated successfully. You may now sign in.' });
};
