import { Router } from 'express';
import { authenticate } from '../middlewares/authenticate.js';
import { authorizeRole } from '../middlewares/authorizeRole.js';
import { getProfile, updateProfile, listSavedFacilities, addSavedFacility, removeSavedFacility, listAvailableAmbulances } from '../controllers/userController.js';
import { validateBody } from '../middlewares/validate.js';
import { userProfileUpdateSchema } from '../schemas/auth.js';
import { z } from 'zod';

const facilityParamSchema=z.object({facilityId:z.string().regex(/^[0-9a-fA-F]{24}$/,'Invalid facility id')}).strict();
const validateFacilityParam=(req:import('express').Request,_res:import('express').Response,next:import('express').NextFunction)=>{
  const result=facilityParamSchema.safeParse(req.params);
  if(!result.success){next(result.error);return;}
  next();
};

import { listUserNotificationsController, markUserNotificationReadController } from '../controllers/hospitalCareNotificationController.js';

export const userRouter=Router();
userRouter.use(authenticate,authorizeRole('USER'));
userRouter.get('/profile',getProfile);
userRouter.patch('/profile',validateBody(userProfileUpdateSchema),updateProfile);
userRouter.get('/saved-facilities',listSavedFacilities);
userRouter.post('/saved-facilities',validateBody(z.object({facilityId:z.string().regex(/^[0-9a-fA-F]{24}$/,'Invalid facility id')}).strict()),addSavedFacility);
userRouter.post('/saved-facilities/:facilityId',validateFacilityParam,addSavedFacility);
userRouter.delete('/saved-facilities/:facilityId',validateFacilityParam,removeSavedFacility);
userRouter.get('/notifications', listUserNotificationsController);
userRouter.post('/notifications/:id/read', markUserNotificationReadController);
userRouter.get('/ambulances', listAvailableAmbulances);


// Family Care, Emergency Contacts, Medical ID, Scheduled Transport, Medical Documents, Support & Preferences
import {
  listFamilyController, createFamilyController, updateFamilyController, deleteFamilyController,
  listContactsController, createContactController, updateContactController, deleteContactController,
  getMedicalIdController, upsertMedicalIdController, shareMedicalIdController, revokeMedicalIdShareController,
  listScheduledTransportController, createScheduledTransportController, rescheduleScheduledTransportController, cancelScheduledTransportController,
  listDocumentsController, uploadDocumentController, downloadDocumentController, deleteDocumentController,
  listSupportTicketsController, createSupportTicketController,
  getPreferencesController, updatePreferencesController,
  withdrawConsentController, eraseAccountController,
} from '../controllers/userModulesController.js';
import {
  familyProfileSchema,
  familyProfileUpdateSchema,
  emergencyContactSchema,
  medicalIdSchema,
  scheduledTransportCreateSchema,
  scheduledTransportRescheduleSchema,
  medicalDocumentUploadSchema,
  supportTicketCreateSchema,
  userPreferencesUpdateSchema,
} from '../schemas/userModules.js';

userRouter.get('/family', listFamilyController);
userRouter.post('/family', validateBody(familyProfileSchema), createFamilyController);
userRouter.patch('/family/:id', validateBody(familyProfileUpdateSchema), updateFamilyController);
userRouter.delete('/family/:id', deleteFamilyController);

userRouter.get('/emergency-contacts', listEmergencyContactsGuard());
function listEmergencyContactsGuard() { return listContactsController; }
userRouter.post('/emergency-contacts', validateBody(emergencyContactSchema), createContactController);
userRouter.patch('/emergency-contacts/:id', validateBody(emergencyContactSchema.partial()), updateContactController);
userRouter.delete('/emergency-contacts/:id', deleteContactController);

userRouter.get('/medical-id', getMedicalIdController);
userRouter.put('/medical-id', validateBody(medicalIdSchema), upsertMedicalIdController);
userRouter.post('/medical-id/share', shareMedicalIdController);
userRouter.delete('/medical-id/share', revokeMedicalIdShareController);

userRouter.get('/scheduled-transports', listScheduledTransportController);
userRouter.post('/scheduled-transports', validateBody(scheduledTransportCreateSchema), createScheduledTransportController);
userRouter.patch('/scheduled-transports/:id/reschedule', validateBody(scheduledTransportRescheduleSchema), rescheduleScheduledTransportController);
userRouter.post('/scheduled-transports/:id/cancel', cancelScheduledTransportController);

userRouter.get('/medical-documents', listDocumentsController);
userRouter.post('/medical-documents', validateBody(medicalDocumentUploadSchema), uploadDocumentController);
userRouter.get('/medical-documents/:id/download', downloadDocumentController);
userRouter.delete('/medical-documents/:id', deleteDocumentController);

userRouter.get('/support-tickets', listSupportTicketsController);
userRouter.post('/support-tickets', validateBody(supportTicketCreateSchema), createSupportTicketController);

userRouter.get('/preferences', getPreferencesController);
userRouter.patch('/preferences', validateBody(userPreferencesUpdateSchema), updatePreferencesController);
userRouter.post('/consent/withdraw', withdrawConsentController);
userRouter.delete('/profile', eraseAccountController);
