import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticate } from '../middlewares/authenticate.js';
import { authorizeRole } from '../middlewares/authorizeRole.js';
import { validateBody } from '../middlewares/validate.js';
import {
  hospitalProfileUpdateSchema,
  hospitalServicesUpdateSchema,
  hospitalCapabilitiesUpdateSchema,
  hospitalAvailabilityUpdateSchema,
  hospitalResourcesUpdateSchema,
  hospitalEmergencyListQuerySchema,
  hospitalEmergencyStatusUpdateSchema,
  hospitalCoordinationNotificationListQuerySchema,
  hospitalPatientListQuerySchema,
  hospitalAmbulanceListQuerySchema,
} from '../schemas/hospital.js';
import {
  getProfileController, updateProfileController,
  getServicesController, updateServicesController,
  getCapabilitiesController, updateCapabilitiesController,
  getAvailabilityController, updateAvailabilityController,
  getResourcesController, updateResourcesController,
  listEmergenciesController, getEmergencySummaryController, getEmergencyController, updateEmergencyStatusController,
  listPatientsController, getPatientController,
  listAmbulancesController, getAmbulanceController,
  listCoordinationNotificationsController, acknowledgeCoordinationNotificationController,
  cancelCoordinationNotificationAcknowledgementController, acceptCoordinationNotificationController, getCoordinationDetailController,
} from '../controllers/hospitalController.js';
import type { z } from 'zod';

const validateQuery = (schema: z.ZodType) => (req: Request, res: Response, next: NextFunction): void => {
  const result = schema.safeParse(req.query);
  if (!result.success) { next(result.error); return; }
  res.locals.validatedQuery = result.data;
  next();
};

export const hospitalRouter = Router();
hospitalRouter.use(authenticate, authorizeRole('HOSPITAL'));

hospitalRouter.get('/profile', getProfileController);
hospitalRouter.patch('/profile', validateBody(hospitalProfileUpdateSchema), updateProfileController);

hospitalRouter.get('/services', getServicesController);
hospitalRouter.patch('/services', validateBody(hospitalServicesUpdateSchema), updateServicesController);

hospitalRouter.get('/capabilities', getCapabilitiesController);
hospitalRouter.patch('/capabilities', validateBody(hospitalCapabilitiesUpdateSchema), updateCapabilitiesController);

hospitalRouter.get('/availability', getAvailabilityController);
hospitalRouter.patch('/availability', validateBody(hospitalAvailabilityUpdateSchema), updateAvailabilityController);

hospitalRouter.get('/resources', getResourcesController);
hospitalRouter.patch('/resources', validateBody(hospitalResourcesUpdateSchema), updateResourcesController);

hospitalRouter.get('/emergencies/summary', getEmergencySummaryController);
hospitalRouter.get('/emergencies', validateQuery(hospitalEmergencyListQuerySchema), listEmergenciesController);
hospitalRouter.get('/emergencies/:id', getEmergencyController);
hospitalRouter.patch('/emergencies/:id/status', validateBody(hospitalEmergencyStatusUpdateSchema), updateEmergencyStatusController);

hospitalRouter.get('/patients', validateQuery(hospitalPatientListQuerySchema), listPatientsController);
hospitalRouter.get('/patients/:id', getPatientController);

hospitalRouter.get('/ambulances', validateQuery(hospitalAmbulanceListQuerySchema), listAmbulancesController);
hospitalRouter.get('/ambulances/:id', getAmbulanceController);

hospitalRouter.get('/coordination/notifications', validateQuery(hospitalCoordinationNotificationListQuerySchema), listCoordinationNotificationsController);
hospitalRouter.post('/coordination/notifications/:id/acknowledge', acknowledgeCoordinationNotificationController);
hospitalRouter.post('/coordination/notifications/:id/cancel-acknowledgement', cancelCoordinationNotificationAcknowledgementController);
hospitalRouter.post('/coordination/notifications/:id/accept', acceptCoordinationNotificationController);
hospitalRouter.get('/coordination/emergencies/:id', getCoordinationDetailController);

// Hospital Care Notifications
import {
  listHospitalNotificationsController,
  markHospitalNotificationReadController,
} from '../controllers/hospitalCareNotificationController.js';

hospitalRouter.get('/notifications', listHospitalNotificationsController);
hospitalRouter.post('/notifications/:id/read', markHospitalNotificationReadController);

// Hospital Care Requests
import {
  listIncomingCareRequestsController,
  getHospitalCareRequestByIdController,
  respondCareRequestController,
} from '../controllers/hospitalCareRequestController.js';
import {
  respondCareRequestSchema,
  listCareRequestsQuerySchema,
} from '../schemas/hospitalCareRequest.js';

hospitalRouter.get('/care-requests', validateQuery(listCareRequestsQuerySchema), listIncomingCareRequestsController);
hospitalRouter.get('/care-requests/:id', getHospitalCareRequestByIdController);
hospitalRouter.post('/care-requests/:id/respond', validateBody(respondCareRequestSchema), respondCareRequestController);

// Hospital Appointments & Availability
import {
  listHospitalAppointmentsController,
  getHospitalAppointmentByIdController,
  confirmHospitalAppointmentController,
  rejectHospitalAppointmentController,
  proposeAlternativeSlotController,
  completeHospitalAppointmentController,
  getHospitalAvailabilitySettingsController,
  updateHospitalAvailabilitySettingsController,
} from '../controllers/hospitalAppointmentController.js';
import {
  listAppointmentsQuerySchema,
  confirmAppointmentSchema,
  rejectAppointmentSchema,
  proposeAlternativeSlotSchema,
  updateAvailabilitySchema,
} from '../schemas/hospitalAppointment.js';

hospitalRouter.get('/appointments', validateQuery(listAppointmentsQuerySchema), listHospitalAppointmentsController);
hospitalRouter.get('/appointments/:id', getHospitalAppointmentByIdController);
hospitalRouter.post('/appointments/:id/confirm', validateBody(confirmAppointmentSchema), confirmHospitalAppointmentController);
hospitalRouter.post('/appointments/:id/reject', validateBody(rejectAppointmentSchema), rejectHospitalAppointmentController);
hospitalRouter.post('/appointments/:id/propose-alternative', validateBody(proposeAlternativeSlotSchema), proposeAlternativeSlotController);
hospitalRouter.post('/appointments/:id/complete', completeHospitalAppointmentController);
hospitalRouter.get('/appointment-availability', getHospitalAvailabilitySettingsController);
hospitalRouter.put('/appointment-availability', validateBody(updateAvailabilitySchema), updateHospitalAvailabilitySettingsController);


// Hospital incoming trip acknowledgment and digital handover
import { hospitalAcknowledgeTrip, hospitalConfirmHandover } from '../controllers/driverOperationsController.js';
import { hospitalAcknowledgeTripSchema, hospitalHandoverConfirmSchema } from '../schemas/driverOperations.js';

hospitalRouter.post('/trips/:id/acknowledge', validateBody(hospitalAcknowledgeTripSchema), hospitalAcknowledgeTrip);
hospitalRouter.post('/trips/:id/handover', validateBody(hospitalHandoverConfirmSchema), hospitalConfirmHandover);

// Hospital Emergency Command Centre (HECC) Routes: Beds, Departments, Resources, Triage, Diversions, Transfers, Staff, Documents, MCI, Settings, Analytics
import * as hecc from '../controllers/hospitalCommandController.js';
import * as heccSchemas from '../schemas/hospitalCommand.js';

hospitalRouter.get('/beds', hecc.listBeds);
hospitalRouter.get('/beds/summary', hecc.getBedSummary);
hospitalRouter.get('/beds/qr/:token', hecc.resolveBedByQr);
hospitalRouter.get('/beds/:id', hecc.getBedById);
hospitalRouter.post('/beds', validateBody(heccSchemas.bedCreateSchema), hecc.createBed);
hospitalRouter.post('/beds/bulk', validateBody(heccSchemas.bedBulkCreateSchema), hecc.bulkCreateBeds);
hospitalRouter.patch('/beds/:id', validateBody(heccSchemas.bedUpdateSchema), hecc.updateBed);
hospitalRouter.delete('/beds/:id', validateBody(heccSchemas.bedRetireSchema), hecc.retireBed);
hospitalRouter.post('/beds/:id/reserve', validateBody(heccSchemas.bedReserveSchema), hecc.reserveBed);
hospitalRouter.post('/beds/:id/reservation/extend', validateBody(heccSchemas.bedReservationExtendSchema), hecc.extendBedReservation);
hospitalRouter.post('/beds/:id/reservation/cancel', validateBody(heccSchemas.bedQrActionSchema), hecc.cancelBedReservation);
hospitalRouter.post('/beds/:id/allocate', validateBody(heccSchemas.bedAllocateSchema), hecc.allocateBed);
hospitalRouter.post('/beds/:id/transfer', validateBody(heccSchemas.bedTransferSchema), hecc.transferBed);
hospitalRouter.post('/beds/:id/release', validateBody(heccSchemas.bedReleaseSchema), hecc.releaseBed);
hospitalRouter.post('/beds/:id/qr/regenerate', validateBody(heccSchemas.bedQrActionSchema), hecc.regenerateBedQr);
hospitalRouter.post('/beds/:id/qr/revoke', validateBody(heccSchemas.bedQrActionSchema), hecc.revokeBedQr);
hospitalRouter.patch('/beds/:id/status', validateBody(heccSchemas.bedStatusUpdateSchema), hecc.updateBedStatus);

hospitalRouter.get('/departments', hecc.listDepartments);
hospitalRouter.put('/departments', validateBody(heccSchemas.departmentUpsertSchema), hecc.upsertDepartment);

hospitalRouter.get('/resource-items', hecc.listResourceItems);
hospitalRouter.put('/resource-items', validateBody(heccSchemas.resourceItemUpsertSchema), hecc.upsertResourceItem);

hospitalRouter.get('/triage', hecc.listTriage);
hospitalRouter.post('/triage', validateBody(heccSchemas.clinicalTriageSchema), hecc.submitTriage);

hospitalRouter.get('/diversions', hecc.listDiversions);
hospitalRouter.post('/diversions', validateBody(heccSchemas.diversionRequestSchema), hecc.requestDiversion);

hospitalRouter.get('/transfers', hecc.listTransfers);
hospitalRouter.post('/transfers', validateBody(heccSchemas.transferCreateSchema), hecc.createTransfer);
hospitalRouter.post('/transfers/:id/respond', validateBody(heccSchemas.transferRespondSchema), hecc.respondTransfer);

hospitalRouter.get('/staff', hecc.listStaff);
hospitalRouter.get('/staff/permission-options', hecc.getStaffPermissionOptions);
hospitalRouter.get('/staff/activity', hecc.listStaffActivity);
hospitalRouter.post('/staff', validateBody(heccSchemas.staffCreateSchema), hecc.createStaff);
hospitalRouter.patch('/staff/:id', validateBody(heccSchemas.staffUpdateSchema), hecc.updateStaff);
hospitalRouter.post('/staff/:id/resend-invitation', hecc.resendStaffInvitation);
hospitalRouter.post('/staff/:id/reset-mfa', hecc.resetStaffMfa);
hospitalRouter.post('/staff/:id/shift', validateBody(heccSchemas.staffShiftSchema), hecc.toggleStaffShift);

hospitalRouter.get('/documents', hecc.listDocuments);
hospitalRouter.post('/documents', validateBody(heccSchemas.hospitalDocumentSchema), hecc.submitDocument);

hospitalRouter.get('/mci', hecc.listMci);
hospitalRouter.post('/mci', validateBody(heccSchemas.mciCreateSchema), hecc.createMci);
hospitalRouter.post('/mci/:id/close', hecc.closeMci);

hospitalRouter.get('/settings', hecc.getSettings);
hospitalRouter.patch('/settings', validateBody(heccSchemas.hospitalSettingsUpdateSchema), hecc.updateSettings);

hospitalRouter.get('/command-analytics', hecc.getCommandAnalytics);
