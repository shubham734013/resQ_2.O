import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticate } from '../middlewares/authenticate.js';
import { authorizeRole } from '../middlewares/authorizeRole.js';
import { validateBody } from '../middlewares/validate.js';
import { z } from 'zod';
import { createEmergencyRequestSchema, cancelEmergencySchema, userEmergencyListQuerySchema, emergencyDiscoveryQuerySchema, emergencyMessageSchema, quickSosSchema, updateEmergencyDetailsSchema } from '../schemas/emergency.js';
import { createEmergency, listEmergencies, getEmergency, cancelEmergency, discoverEmergencyHospitals } from '../controllers/emergencyController.js';
import { listEmergencyMessages, sendEmergencyMessage } from '../controllers/emergencyMessagingController.js';
import {
  quickSosController,
  updateEmergencyDetailsController,
  createTrackingShareController,
  listTrackingSharesController,
  revokeTrackingShareController,
} from '../controllers/userModulesController.js';
import { createTrackingShareSchema } from '../schemas/userModules.js';

const validateQuery=(schema:z.ZodType)=>(req:Request,res:Response,next:NextFunction):void=>{
  const result=schema.safeParse(req.query);
  if(!result.success){next(result.error);return;}
  res.locals.validatedQuery=result.data;
  next();
};

export const emergencyRouter = Router();
emergencyRouter.use(authenticate);
emergencyRouter.get('/discovery', validateQuery(emergencyDiscoveryQuerySchema), discoverEmergencyHospitals);
emergencyRouter.post('/quick-sos', authorizeRole('USER'), validateBody(quickSosSchema), quickSosController);
emergencyRouter.post('/', authorizeRole('USER'), validateBody(createEmergencyRequestSchema), createEmergency);
emergencyRouter.get('/', validateQuery(userEmergencyListQuerySchema), listEmergencies);
emergencyRouter.patch('/:id/details', authorizeRole('USER'), validateBody(updateEmergencyDetailsSchema), updateEmergencyDetailsController);
emergencyRouter.post('/:id/share', authorizeRole('USER'), validateBody(createTrackingShareSchema), createTrackingShareController);
emergencyRouter.get('/:id/shares', authorizeRole('USER'), listTrackingSharesController);
emergencyRouter.delete('/:id/shares/:tokenId', authorizeRole('USER'), revokeTrackingShareController);
emergencyRouter.get('/:id/messages', authorizeRole('USER', 'AMBULANCE_DRIVER'), listEmergencyMessages);
emergencyRouter.post('/:id/messages', authorizeRole('USER', 'AMBULANCE_DRIVER'), validateBody(emergencyMessageSchema), sendEmergencyMessage);
emergencyRouter.get('/:id', authorizeRole('USER'), getEmergency);
emergencyRouter.post('/:id/cancel', authorizeRole('USER'), validateBody(cancelEmergencySchema), cancelEmergency);
