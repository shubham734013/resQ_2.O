import { Router, type Request, type Response, type NextFunction } from 'express';
import {
  adminLoginController,
  driverProfileController,
  linkSocialController,
  loginController,
  logoutController,
  meController,
  refreshController,
  registerAmbulanceDriverController,
  registerHospitalController,
  registerUserController,
  socialLoginController,
  forgotPasswordController,
  verifyResetOtpController,
  resetPasswordController,
  adminMfaVerifyLoginController,
  adminMfaSetupController,
  adminMfaConfirmSetupController,
  adminMfaDisableController,
  adminMfaStatusController,
  hospitalStaffLoginController,
  hospitalStaffActivationController,
  hospitalStaffForgotPasswordController,
  hospitalStaffResetPasswordController,
  hospitalStaffMfaVerifyLoginController,
  hospitalStaffMfaSetupController,
  hospitalStaffMfaConfirmController,
  hospitalStaffMfaDisableController,
} from '../controllers/authController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authenticateMfaSetup } from '../middlewares/authenticateMfaSetup.js';
import { authorizeRole } from '../middlewares/authorizeRole.js';
import { validateBody } from '../middlewares/validate.js';
import { rateLimit } from '../middlewares/rateLimit.js';
import {
  ambulanceDriverRegistrationSchema,
  hospitalRegistrationSchema,
  loginSchema,
  userRegistrationSchema,
  socialAuthSchema,
  driverProfileSchema,
  forgotPasswordSchema,
  verifyResetOtpSchema,
  resetPasswordSchema,
  adminMfaVerifyLoginSchema,
  adminMfaConfirmSetupSchema,
  adminMfaDisableSchema,
  hospitalStaffLoginSchema,
  hospitalStaffActivationSchema,
  hospitalStaffForgotPasswordSchema,
  hospitalStaffResetPasswordSchema,
  hospitalStaffMfaVerifyLoginSchema,
  hospitalStaffMfaConfirmSchema,
  hospitalStaffMfaDisableSchema,
} from '../schemas/auth.js';

export const authRouter = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, keyPrefix: 'auth' });
const adminLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: 'admin-auth' });
const refreshLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: 'refresh' });

authRouter.get('/', (_: Request, res: Response) => {
  res.json({ message: 'Please log in via /login endpoint' });
});

authRouter.post('/register', authLimiter, validateBody(userRegistrationSchema), registerUserController);
authRouter.post('/register/user', authLimiter, validateBody(userRegistrationSchema), registerUserController);
authRouter.post('/register/hospital', authLimiter, validateBody(hospitalRegistrationSchema), registerHospitalController);
authRouter.post('/register/ambulance-driver', authLimiter, validateBody(ambulanceDriverRegistrationSchema), registerAmbulanceDriverController);
authRouter.post('/hospital-staff/login', authLimiter, validateBody(hospitalStaffLoginSchema), hospitalStaffLoginController);
authRouter.post('/hospital-staff/activate', authLimiter, validateBody(hospitalStaffActivationSchema), hospitalStaffActivationController);
authRouter.post('/hospital-staff/forgot-password', authLimiter, validateBody(hospitalStaffForgotPasswordSchema), hospitalStaffForgotPasswordController);
authRouter.post('/hospital-staff/reset-password', authLimiter, validateBody(hospitalStaffResetPasswordSchema), hospitalStaffResetPasswordController);
authRouter.post('/hospital-staff/mfa/verify-login', authLimiter, validateBody(hospitalStaffMfaVerifyLoginSchema), hospitalStaffMfaVerifyLoginController);
authRouter.post('/hospital-staff/mfa/setup', authLimiter, authenticate, hospitalStaffMfaSetupController);
authRouter.post('/hospital-staff/mfa/confirm', authLimiter, authenticate, validateBody(hospitalStaffMfaConfirmSchema), hospitalStaffMfaConfirmController);
authRouter.post('/hospital-staff/mfa/disable', authLimiter, authenticate, validateBody(hospitalStaffMfaDisableSchema), hospitalStaffMfaDisableController);

authRouter.post('/login/user', authLimiter, validateBody(loginSchema), (req: Request, res: Response, next: NextFunction) => {
  req.body.roleHint = 'USER';
  void loginController(req, res).catch(next);
});

authRouter.post('/login/hospital', authLimiter, validateBody(loginSchema), (req: Request, res: Response, next: NextFunction) => {
  req.body.roleHint = 'HOSPITAL';
  void loginController(req, res).catch(next);
});

authRouter.post('/admin/login', adminLimiter, validateBody(loginSchema), adminLoginController);
authRouter.post('/admin/mfa/verify-login', adminLimiter, validateBody(adminMfaVerifyLoginSchema), adminMfaVerifyLoginController);
authRouter.get('/admin/mfa/status', authenticate, authorizeRole('ADMIN'), adminMfaStatusController);
// AUTH-02: Setup and confirm accept the restricted mfa_setup_pending token from adminLogin.
authRouter.post('/admin/mfa/setup', authenticateMfaSetup, adminMfaSetupController);
authRouter.post('/admin/mfa/confirm', authenticateMfaSetup, validateBody(adminMfaConfirmSetupSchema), adminMfaConfirmSetupController);
authRouter.post('/admin/mfa/disable', authenticate, authorizeRole('ADMIN'), validateBody(adminMfaDisableSchema), adminMfaDisableController);

authRouter.post('/login', authLimiter, validateBody(loginSchema), loginController);

authRouter.post('/google', authLimiter, validateBody(socialAuthSchema), (req: Request, res: Response, next: NextFunction) => {
  req.params.provider = 'GOOGLE';
  void socialLoginController(req, res).catch(next);
});

authRouter.post('/microsoft', authLimiter, validateBody(socialAuthSchema), (req: Request, res: Response, next: NextFunction) => {
  req.params.provider = 'MICROSOFT';
  void socialLoginController(req, res).catch(next);
});

authRouter.post('/link/google', authenticate, authorizeRole('USER'), validateBody(socialAuthSchema), (req: Request, res: Response, next: NextFunction) => {
  req.params.provider = 'GOOGLE';
  void linkSocialController(req, res).catch(next);
});

authRouter.post('/link/microsoft', authenticate, authorizeRole('USER'), validateBody(socialAuthSchema), (req: Request, res: Response, next: NextFunction) => {
  req.params.provider = 'MICROSOFT';
  void linkSocialController(req, res).catch(next);
});

authRouter.patch('/driver/profile', authenticate, authorizeRole('AMBULANCE_DRIVER'), validateBody(driverProfileSchema), driverProfileController);

authRouter.post('/forgot-password', authLimiter, validateBody(forgotPasswordSchema), forgotPasswordController);
authRouter.post('/verify-reset-otp', authLimiter, validateBody(verifyResetOtpSchema), verifyResetOtpController);
authRouter.post('/reset-password', authLimiter, validateBody(resetPasswordSchema), resetPasswordController);

authRouter.get('/me', authenticate, meController);
authRouter.post('/logout', logoutController);
authRouter.post('/refresh', refreshLimiter, refreshController);
