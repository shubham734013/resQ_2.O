import type { Response } from 'express';
import { z } from 'zod';
import { sendSuccess } from '../utils/apiResponse.js';
import type { AdminAuthorizedRequest } from '../middlewares/authorizeAdminPermission.js';
import { ADMIN_PERMISSIONS, ADMIN_PROFILE_ROLES } from '../constants/adminRbac.js';
import { SUPPORT_TICKET_CATEGORIES } from '../models/SupportTicket.js';
import {
  createAdminAccount,
  createServiceZone,
  getDispatchCandidates,
  getOperationalForecasting,
  getPlatformSettings,
  getRbacMetadata,
  getSecurityOverview,
  getSystemHealthAndIntegrations,
  interveneEmergency,
  listAdminAccounts,
  listAdminSupportTickets,
  listFeatureFlags,
  listServiceZones,
  revokeAuthSession,
  updateAdminAccount,
  updateAdminSupportTicket,
  updatePlatformSettings,
  updateServiceZone,
  upsertFeatureFlag,
  listOperationalIncidents,
  listVerificationQueue,
  listNotificationDeliveries,
  sendAdminBroadcast,
} from '../services/adminGovernanceService.js';

const actorFrom = (req: AdminAuthorizedRequest) => ({
  id: req.auth!.id,
  role: 'ADMIN' as const,
  adminRole: req.adminContext!.adminRole,
  permissions: req.adminContext!.permissions,
  assignedRegions: req.adminContext!.assignedRegions,
  ip: req.ip,
  userAgent: req.get('user-agent'),
});

export const createAdminAccountSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().min(6).max(20).optional(),
  password: z.string().min(8).max(128),
  adminRole: z.enum(ADMIN_PROFILE_ROLES),
  permissions: z.array(z.enum(ADMIN_PERMISSIONS)).optional(),
  assignedRegions: z.array(z.string().trim().min(1).max(80)).optional(),
  department: z.string().trim().max(80).optional(),
});

export const updateAdminAccountSchema = z.object({
  adminRole: z.enum(ADMIN_PROFILE_ROLES).optional(),
  permissions: z.array(z.enum(ADMIN_PERMISSIONS)).optional(),
  assignedRegions: z.array(z.string().trim().min(1).max(80)).optional(),
  department: z.string().trim().max(80).optional(),
  accountStatus: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  reason: z.string().trim().min(3).max(300).optional(),
});

export const emergencyInterveneSchema = z.object({
  targetStatus: z.enum(['REVIEWING', 'PREPARING', 'AMBULANCE_COORDINATION', 'RESOLVED', 'CANCELLED']),
  reason: z.string().trim().min(5).max(400),
});

export const updatePlatformSettingsSchema = z.object({
  dispatchOfferExpirySeconds: z.number().int().min(15).max(300).optional(),
  dispatchMaxRetries: z.number().int().min(1).max(15).optional(),
  escalationThresholdMinutes: z.number().int().min(1).max(60).optional(),
  gpsFreshnessThresholdSeconds: z.number().int().min(15).max(900).optional(),
  hospitalCapacityFreshnessMinutes: z.number().int().min(5).max(240).optional(),
  sessionIdleTimeoutMinutes: z.number().int().min(10).max(1440).optional(),
  requireMfaForAdmins: z.boolean().optional(),
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().trim().max(300).optional(),
  supportedLanguages: z.array(z.string().trim().min(2).max(10)).optional(),
  vehicleClassifications: z.array(z.string().trim().min(1).max(40)).optional(),
  hospitalCapabilityCategories: z.array(z.string().trim().min(1).max(40)).optional(),
  auditRetentionDays: z.number().int().min(30).max(3650).optional(),
  backupRetentionDays: z.number().int().min(7).max(365).optional(),
  notifications: z
    .object({
      inAppEnabled: z.boolean(),
      socketIoEnabled: z.boolean(),
      brevoEmailEnabled: z.boolean(),
      smsEnabled: z.boolean(),
      whatsappEnabled: z.boolean(),
    })
    .optional(),
  reason: z.string().trim().max(300).optional(),
});

export const upsertFeatureFlagSchema = z.object({
  key: z.string().trim().min(2).max(80).regex(/^[a-z0-9._-]+$/i),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(300).optional(),
  enabled: z.boolean(),
  scope: z.enum(['GLOBAL', 'ROLE', 'REGION', 'HOSPITAL']).optional(),
  targetRoles: z.array(z.string().trim().min(1).max(40)).optional(),
  targetRegions: z.array(z.string().trim().min(1).max(80)).optional(),
  environment: z.enum(['ALL', 'DEVELOPMENT', 'PRODUCTION']).optional(),
  reason: z.string().trim().max(300).optional(),
});

export const createServiceZoneSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(32),
  city: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
  zoneType: z.enum(['CITY', 'DISTRICT', 'HOSPITAL_COVERAGE', 'CUSTOM']).optional(),
  coordinates: z.array(z.array(z.tuple([z.number(), z.number()])).min(4)).min(1),
  isActive: z.boolean().optional(),
  notes: z.string().trim().max(400).optional(),
});

export const updateServiceZoneSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  city: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
  isActive: z.boolean().optional(),
  notes: z.string().trim().max(400).optional(),
});

export const updateSupportTicketSchema = z.object({
  status: z.enum(['OPEN', 'IN_REVIEW', 'RESOLVED']),
  resolutionNotes: z.string().trim().max(500).optional(),
});

export const supportTicketListQuerySchema = z.object({
  status: z.enum(['OPEN', 'IN_REVIEW', 'RESOLVED']).optional(),
  category: z.enum(SUPPORT_TICKET_CATEGORIES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
}).strict();

export const getRbacMetadataController = async (req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(res, { ...getRbacMetadata(), currentAdmin: req.adminContext ?? null });
};

export const listAdminAccountsController = async (_req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(res, { items: await listAdminAccounts() });
};

export const createAdminAccountController = async (req: AdminAuthorizedRequest, res: Response) => {
  const data = await createAdminAccount(actorFrom(req), req.body as z.infer<typeof createAdminAccountSchema>);
  sendSuccess(res, data, 201);
};

export const updateAdminAccountController = async (req: AdminAuthorizedRequest, res: Response) => {
  const data = await updateAdminAccount(
    actorFrom(req),
    String(req.params.id),
    req.body as z.infer<typeof updateAdminAccountSchema>,
  );
  sendSuccess(res, data);
};

export const getSecurityOverviewController = async (_req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(res, await getSecurityOverview());
};

export const revokeAuthSessionController = async (req: AdminAuthorizedRequest, res: Response) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
  sendSuccess(res, await revokeAuthSession(actorFrom(req), String(req.params.id), reason));
};

export const getDispatchCandidatesController = async (req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(res, await getDispatchCandidates(actorFrom(req), String(req.params.id)));
};

export const interveneEmergencyController = async (req: AdminAuthorizedRequest, res: Response) => {
  const body = req.body as z.infer<typeof emergencyInterveneSchema>;
  sendSuccess(res, await interveneEmergency(actorFrom(req), String(req.params.id), body));
};

export const getPlatformSettingsController = async (_req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(res, await getPlatformSettings());
};

export const updatePlatformSettingsController = async (req: AdminAuthorizedRequest, res: Response) => {
  const { reason, ...rest } = req.body as z.infer<typeof updatePlatformSettingsSchema>;
  sendSuccess(res, await updatePlatformSettings(actorFrom(req), rest, reason));
};

export const listFeatureFlagsController = async (_req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(res, { items: await listFeatureFlags() });
};

export const upsertFeatureFlagController = async (req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(res, await upsertFeatureFlag(actorFrom(req), req.body as z.infer<typeof upsertFeatureFlagSchema>));
};

export const listServiceZonesController = async (_req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(res, { items: await listServiceZones() });
};

export const createServiceZoneController = async (req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(res, await createServiceZone(actorFrom(req), req.body as z.infer<typeof createServiceZoneSchema>), 201);
};

export const updateServiceZoneController = async (req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(
    res,
    await updateServiceZone(actorFrom(req), String(req.params.id), req.body as z.infer<typeof updateServiceZoneSchema>),
  );
};

export const listAdminSupportTicketsController = async (_req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(res, await listAdminSupportTickets(res.locals.validatedQuery as z.infer<typeof supportTicketListQuerySchema>));
};

export const updateAdminSupportTicketController = async (req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(
    res,
    await updateAdminSupportTicket(
      actorFrom(req),
      String(req.params.id),
      req.body as z.infer<typeof updateSupportTicketSchema>,
    ),
  );
};

export const getSystemHealthController = async (_req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(res, await getSystemHealthAndIntegrations());
};

export const getOperationalForecastingController = async (_req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(res, await getOperationalForecasting());
};

export const adminBroadcastSchema = z.object({
  audience: z.enum(['ALL', 'HOSPITALS', 'DRIVERS', 'USERS']),
  title: z.string().trim().min(3).max(120),
  message: z.string().trim().min(5).max(1000),
  region: z.string().trim().max(80).optional(),
}).strict();

export const listOperationalIncidentsController = async (_req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(res, await listOperationalIncidents());
};

export const listVerificationQueueController = async (_req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(res, await listVerificationQueue());
};

export const listNotificationDeliveriesController = async (_req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(res, await listNotificationDeliveries());
};

export const sendAdminBroadcastController = async (req: AdminAuthorizedRequest, res: Response) => {
  sendSuccess(
    res,
    await sendAdminBroadcast(actorFrom(req), req.body as z.infer<typeof adminBroadcastSchema>),
    201,
  );
};
