import { Router } from 'express';
import { z } from 'zod';
import { validateBody } from '../middlewares/validate.js';
import { rateLimit } from '../middlewares/rateLimit.js';
import { quickSosSchema } from '../schemas/emergency.js';
import {
  guestSosController,
  guestStatusController,
  publicSharedTrackingController,
  publicMedicalIdController,
  createPublicGrievanceController,
} from '../controllers/userModulesController.js';

export const publicEmergencyRouter = Router();

const publicSosLimiter = rateLimit({ windowMs: 15 * 60_000, max: 15, keyPrefix: 'public-sos' });
const publicReadLimiter = rateLimit({ windowMs: 60_000, max: 60, keyPrefix: 'public-read' });
const publicGrievanceSchema = z.object({
  contactName: z.string().trim().min(2).max(120),
  contactEmail: z.string().trim().email().max(160),
  category: z.enum(['PRIVACY_GRIEVANCE', 'GENERAL']).optional(),
  subject: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(2000),
}).strict();

publicEmergencyRouter.post('/sos', publicSosLimiter, validateBody(quickSosSchema), guestSosController);
publicEmergencyRouter.get('/sos/:token', publicReadLimiter, guestStatusController);
publicEmergencyRouter.get('/track/:token', publicReadLimiter, publicSharedTrackingController);
publicEmergencyRouter.get('/medical-id/:token', publicReadLimiter, publicMedicalIdController);
publicEmergencyRouter.post('/grievance', publicSosLimiter, validateBody(publicGrievanceSchema), createPublicGrievanceController);
