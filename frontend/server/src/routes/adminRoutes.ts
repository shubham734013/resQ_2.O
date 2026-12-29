import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticate } from '../middlewares/authenticate.js';
import { authorizeRole } from '../middlewares/authorizeRole.js';
import { authorizeAdminPermission } from '../middlewares/authorizeAdminPermission.js';
import { validateBody } from '../middlewares/validate.js';
import {
  accountStatusSchema,
  ambulanceListQuerySchema,
  driverListQuerySchema,
  hospitalListQuerySchema,
  providerListQuerySchema,
  userListQuerySchema,
  verificationStatusSchema,
  reportsQuerySchema,
  reportsExportQuerySchema,
  adminEmergencyListQuerySchema,
} from '../schemas/admin.js';
import {
  overviewController,
  usersController,
  userController,
  userStatusController,
  hospitalsController,
  hospitalController,
  hospitalVerificationController,
  hospitalStatusController,
  providersController,
  providerController,
  providerVerificationController,
  providerStatusController,
  ambulancesController,
  ambulanceController,
  ambulanceVerificationController,
  ambulanceStatusController,
  driversController,
  driverController,
  driverVerificationController,
  driverStatusController,
  reportOverviewController,
  emergencyReportsController,
  analyticsReportsController,
  exportReportsController,
  adminAppointmentsController,
} from '../controllers/adminController.js';
import {
  adminEmergenciesController,
  adminEmergencyController,
  adminEmergencySummaryController,
} from '../controllers/adminEmergencyController.js';
import * as dispatch from '../controllers/dispatchController.js';
import { listAuditLogsController } from '../controllers/adminAuditLogController.js';
import { dispatchAdminQuerySchema, dispatchManualAssignSchema, dispatchEscalateSchema } from '../schemas/dispatch.js';
import {
  adminFleetOverview,
  adminAcknowledgeIncident,
  adminResolveIncident,
} from '../controllers/driverOperationsController.js';
import { resolveIncidentSchema } from '../schemas/driverOperations.js';
import {
  createAdminAccountController,
  createAdminAccountSchema,
  createServiceZoneController,
  createServiceZoneSchema,
  emergencyInterveneSchema,
  getDispatchCandidatesController,
  getOperationalForecastingController,
  getPlatformSettingsController,
  getRbacMetadataController,
  getSecurityOverviewController,
  getSystemHealthController,
  interveneEmergencyController,
  listAdminAccountsController,
  listAdminSupportTicketsController,
  listFeatureFlagsController,
  listServiceZonesController,
  revokeAuthSessionController,
  updateAdminAccountController,
  updateAdminAccountSchema,
  updateAdminSupportTicketController,
  updatePlatformSettingsController,
  updatePlatformSettingsSchema,
  updateServiceZoneController,
  updateServiceZoneSchema,
  updateSupportTicketSchema,
  upsertFeatureFlagController,
  upsertFeatureFlagSchema,
  supportTicketListQuerySchema,
  adminBroadcastSchema,
  listOperationalIncidentsController,
  listVerificationQueueController,
  listNotificationDeliveriesController,
  sendAdminBroadcastController,
} from '../controllers/adminGovernanceController.js';
import type { z } from 'zod';

const validateQuery = (schema: z.ZodType) => (req: Request, res: Response, next: NextFunction): void => {
  const result = schema.safeParse(req.query);
  if (!result.success) {
    next(result.error);
    return;
  }
  res.locals.validatedQuery = result.data;
  next();
};

export const adminRouter = Router();
adminRouter.use(authenticate, authorizeRole('ADMIN'));

// Overview & Command Centre
adminRouter.get('/overview', authorizeAdminPermission('overview:read'), overviewController);

// Dispatch & Emergency Coordination
adminRouter.get('/dispatch-jobs', authorizeAdminPermission('dispatch:read'), validateQuery(dispatchAdminQuerySchema), dispatch.adminDispatchJobs);
adminRouter.get('/dispatch-jobs/:id/candidates', authorizeAdminPermission('dispatch:read'), getDispatchCandidatesController);
adminRouter.post('/dispatch-jobs/:id/retry', authorizeAdminPermission('dispatch:write'), dispatch.adminRetryDispatch);
adminRouter.post('/dispatch-jobs/:id/manual-assign', authorizeAdminPermission('dispatch:write'), validateBody(dispatchManualAssignSchema), dispatch.adminManualAssignDispatch);
adminRouter.post('/dispatch-jobs/:id/escalate', authorizeAdminPermission('dispatch:write'), validateBody(dispatchEscalateSchema), dispatch.adminEscalateDispatch);

// Emergencies & Interventions
adminRouter.get('/emergencies/summary', authorizeAdminPermission('emergencies:read'), adminEmergencySummaryController);
adminRouter.get('/emergencies', authorizeAdminPermission('emergencies:read'), validateQuery(adminEmergencyListQuerySchema), adminEmergenciesController);
adminRouter.get('/emergencies/:id', authorizeAdminPermission('emergencies:read'), adminEmergencyController);
adminRouter.post('/emergencies/:id/intervene', authorizeAdminPermission('emergencies:intervene'), validateBody(emergencyInterveneSchema), interveneEmergencyController);

// Users
adminRouter.get('/users', authorizeAdminPermission('users:read'), validateQuery(userListQuerySchema), usersController);
adminRouter.get('/users/:id', authorizeAdminPermission('users:read'), userController);
adminRouter.patch('/users/:id/status', authorizeAdminPermission('users:write'), validateBody(accountStatusSchema), userStatusController);

// Hospitals
adminRouter.get('/hospitals', authorizeAdminPermission('hospitals:read'), validateQuery(hospitalListQuerySchema), hospitalsController);
adminRouter.get('/hospitals/:id', authorizeAdminPermission('hospitals:read'), hospitalController);
adminRouter.patch('/hospitals/:id/verification', authorizeAdminPermission(['hospitals:verify', 'verification:write']), validateBody(verificationStatusSchema), hospitalVerificationController);
adminRouter.patch('/hospitals/:id/status', authorizeAdminPermission('hospitals:write'), validateBody(accountStatusSchema), hospitalStatusController);

// Ambulance Providers
adminRouter.get('/ambulance-providers', authorizeAdminPermission('providers:read'), validateQuery(providerListQuerySchema), providersController);
adminRouter.get('/ambulance-providers/:id', authorizeAdminPermission('providers:read'), providerController);
adminRouter.patch('/ambulance-providers/:id/verification', authorizeAdminPermission(['providers:verify', 'verification:write']), validateBody(verificationStatusSchema), providerVerificationController);
adminRouter.patch('/ambulance-providers/:id/status', authorizeAdminPermission('providers:write'), validateBody(accountStatusSchema), providerStatusController);

// Ambulances / Fleet
adminRouter.get('/ambulances', authorizeAdminPermission('fleet:read'), validateQuery(ambulanceListQuerySchema), ambulancesController);
adminRouter.get('/ambulances/:id', authorizeAdminPermission('fleet:read'), ambulanceController);
adminRouter.patch('/ambulances/:id/verification', authorizeAdminPermission(['fleet:write', 'verification:write']), validateBody(verificationStatusSchema), ambulanceVerificationController);
adminRouter.patch('/ambulances/:id/status', authorizeAdminPermission('fleet:write'), validateBody(accountStatusSchema), ambulanceStatusController);

// Drivers
adminRouter.get('/ambulance-drivers', authorizeAdminPermission('drivers:read'), validateQuery(driverListQuerySchema), driversController);
adminRouter.get('/ambulance-drivers/:id', authorizeAdminPermission('drivers:read'), driverController);
adminRouter.patch('/ambulance-drivers/:id/verification', authorizeAdminPermission(['drivers:verify', 'verification:write']), validateBody(verificationStatusSchema), driverVerificationController);
adminRouter.patch('/ambulance-drivers/:id/status', authorizeAdminPermission('drivers:write'), validateBody(accountStatusSchema), driverStatusController);

// Reports, Analytics & Forecasting
adminRouter.get('/reports/overview', authorizeAdminPermission('analytics:read'), validateQuery(reportsQuerySchema), reportOverviewController);
adminRouter.get('/reports/emergencies', authorizeAdminPermission('analytics:read'), validateQuery(reportsQuerySchema), emergencyReportsController);
adminRouter.get('/reports/analytics', authorizeAdminPermission('analytics:read'), validateQuery(reportsQuerySchema), analyticsReportsController);
adminRouter.get('/reports/export', authorizeAdminPermission('reports:export'), validateQuery(reportsExportQuerySchema), exportReportsController);
adminRouter.get('/forecasting', authorizeAdminPermission('analytics:read'), getOperationalForecastingController);

// Appointments & Audit Logs
adminRouter.get('/appointments', authorizeAdminPermission('appointments:read'), adminAppointmentsController);
adminRouter.get('/audit-logs', authorizeAdminPermission('audit:read'), listAuditLogsController);

// Fleet Monitoring & Driver SOS Incidents
adminRouter.get('/fleet/overview', authorizeAdminPermission('fleet:read'), adminFleetOverview);
adminRouter.post('/incidents/:id/acknowledge', authorizeAdminPermission('incidents:write'), adminAcknowledgeIncident);
adminRouter.post('/incidents/:id/resolve', authorizeAdminPermission('incidents:write'), validateBody(resolveIncidentSchema), adminResolveIncident);

// Granular Admins & RBAC
adminRouter.get('/rbac/metadata', authorizeAdminPermission('overview:read'), getRbacMetadataController);
adminRouter.get('/admins', authorizeAdminPermission('admins:read'), listAdminAccountsController);
adminRouter.post('/admins', authorizeAdminPermission('admins:write'), validateBody(createAdminAccountSchema), createAdminAccountController);
adminRouter.patch('/admins/:id', authorizeAdminPermission('admins:write'), validateBody(updateAdminAccountSchema), updateAdminAccountController);

// Security Operations & Sessions
adminRouter.get('/security/overview', authorizeAdminPermission('security:read'), getSecurityOverviewController);
adminRouter.post('/security/sessions/:id/revoke', authorizeAdminPermission('security:write'), revokeAuthSessionController);

// Persistent Settings & Feature Flags
adminRouter.get('/settings', authorizeAdminPermission('settings:read'), getPlatformSettingsController);
adminRouter.patch('/settings', authorizeAdminPermission('settings:write'), validateBody(updatePlatformSettingsSchema), updatePlatformSettingsController);
adminRouter.get('/feature-flags', authorizeAdminPermission('flags:read'), listFeatureFlagsController);
adminRouter.put('/feature-flags', authorizeAdminPermission('flags:write'), validateBody(upsertFeatureFlagSchema), upsertFeatureFlagController);

// Regional Service Zones
adminRouter.get('/service-zones', authorizeAdminPermission('zones:read'), listServiceZonesController);
adminRouter.post('/service-zones', authorizeAdminPermission('zones:write'), validateBody(createServiceZoneSchema), createServiceZoneController);
adminRouter.patch('/service-zones/:id', authorizeAdminPermission('zones:write'), validateBody(updateServiceZoneSchema), updateServiceZoneController);

// Support & Grievances
adminRouter.get('/support-tickets', authorizeAdminPermission('support:read'), validateQuery(supportTicketListQuerySchema), listAdminSupportTicketsController);
adminRouter.patch('/support-tickets/:id', authorizeAdminPermission('support:write'), validateBody(updateSupportTicketSchema), updateAdminSupportTicketController);

// System Health & Integrations
adminRouter.get('/system-health', authorizeAdminPermission('health:read'), getSystemHealthController);

// Unified Incidents, Verification Queue & Notifications
adminRouter.get('/incidents', authorizeAdminPermission('incidents:read'), listOperationalIncidentsController);
adminRouter.get('/verification/queue', authorizeAdminPermission('verification:read'), listVerificationQueueController);
adminRouter.get('/notifications', authorizeAdminPermission('notifications:read'), listNotificationDeliveriesController);
adminRouter.post('/notifications/broadcast', authorizeAdminPermission('notifications:write'), validateBody(adminBroadcastSchema), sendAdminBroadcastController);
