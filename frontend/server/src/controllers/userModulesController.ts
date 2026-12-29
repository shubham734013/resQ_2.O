import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../types/auth.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AppError } from '../utils/AppError.js';
import * as svc from '../services/userModulesService.js';
import type { z } from 'zod';
import type * as S from '../schemas/userModules.js';
import type { quickSosSchema, updateEmergencyDetailsSchema } from '../schemas/emergency.js';

const userId = (req: Request) => {
  const auth = (req as AuthenticatedRequest).auth;
  if (!auth || auth.role !== 'USER') {
    throw new AppError('FORBIDDEN', 'User role required.', 403);
  }
  return auth.id;
};

const param = (req: Request, key = 'id') => {
  const raw = req.params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) throw new AppError('INVALID_ID', `Missing ${key}`, 400);
  return value;
};

export const quickSosController = async (req: Request, res: Response) => {
  const uid = userId(req);
  sendSuccess(res, await svc.createQuickSos(req.body as z.infer<typeof quickSosSchema>, { userId: uid, isGuest: false, ip: req.ip }), 201);
};

export const guestSosController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.createQuickSos(req.body as z.infer<typeof quickSosSchema>, { isGuest: true, ip: req.ip }), 201);
};

export const guestStatusController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.getGuestEmergencyStatus(param(req, 'token')));
};

export const updateEmergencyDetailsController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.updateEmergencyDetails(userId(req), param(req), req.body as z.infer<typeof updateEmergencyDetailsSchema>));
};

export const createTrackingShareController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.createTrackingShareToken(userId(req), param(req), req.body as z.infer<typeof S.createTrackingShareSchema>), 201);
};

export const listTrackingSharesController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.listTrackingShareTokens(userId(req), param(req)));
};

export const revokeTrackingShareController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.revokeTrackingShareToken(userId(req), param(req, 'tokenId')));
};

export const publicSharedTrackingController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.getPublicSharedTrackingSnapshot(param(req, 'token')));
};

export const listFamilyController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.listFamilyProfiles(userId(req)));
};

export const createFamilyController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.createFamilyProfile(userId(req), req.body as z.infer<typeof S.familyProfileSchema>), 201);
};

export const updateFamilyController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.updateFamilyProfile(userId(req), param(req), req.body as Partial<z.infer<typeof S.familyProfileSchema>>));
};

export const deleteFamilyController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.deleteFamilyProfile(userId(req), param(req)));
};

export const listContactsController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.listEmergencyContacts(userId(req)));
};

export const createContactController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.createEmergencyContact(userId(req), req.body as z.infer<typeof S.emergencyContactSchema>), 201);
};

export const updateContactController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.updateEmergencyContact(userId(req), param(req), req.body as Partial<z.infer<typeof S.emergencyContactSchema>>));
};

export const deleteContactController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.deleteEmergencyContact(userId(req), param(req)));
};

export const getMedicalIdController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.getMedicalId(userId(req)));
};

export const upsertMedicalIdController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.upsertMedicalId(userId(req), req.body as z.infer<typeof S.medicalIdSchema>));
};

export const shareMedicalIdController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.generateMedicalIdShareToken(userId(req)), 201);
};

export const revokeMedicalIdShareController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.revokeMedicalIdShareToken(userId(req)));
};

export const publicMedicalIdController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.getPublicMedicalId(param(req, 'token')));
};

export const listScheduledTransportController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.listScheduledTransports(userId(req)));
};

export const createScheduledTransportController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.createScheduledTransport(userId(req), req.body as z.infer<typeof S.scheduledTransportCreateSchema>), 201);
};

export const rescheduleScheduledTransportController = async (req: Request, res: Response) => {
  const { scheduledFor } = req.body as z.infer<typeof S.scheduledTransportRescheduleSchema>;
  sendSuccess(res, await svc.rescheduleScheduledTransport(userId(req), param(req), scheduledFor));
};

export const cancelScheduledTransportController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.cancelScheduledTransport(userId(req), param(req), typeof req.body?.reason === 'string' ? req.body.reason : undefined));
};

export const listDocumentsController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.listMedicalDocuments(userId(req)));
};

export const uploadDocumentController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.uploadMedicalDocument(userId(req), req.body as z.infer<typeof S.medicalDocumentUploadSchema>), 201);
};

export const downloadDocumentController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.downloadMedicalDocument(userId(req), param(req)));
};

export const deleteDocumentController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.deleteMedicalDocument(userId(req), param(req)));
};

export const listSupportTicketsController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.listSupportTickets(userId(req)));
};

export const createSupportTicketController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.createSupportTicket(userId(req), req.body as z.infer<typeof S.supportTicketCreateSchema>), 201);
};

export const getPreferencesController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.getUserPreferences(userId(req)));
};

export const updatePreferencesController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.updateUserPreferences(userId(req), req.body as z.infer<typeof S.userPreferencesUpdateSchema>));
};

export const withdrawConsentController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.withdrawUserConsent(userId(req)));
};

export const eraseAccountController = async (req: Request, res: Response) => {
  sendSuccess(res, await svc.eraseUserAccount(userId(req)));
};

export const createPublicGrievanceController = async (req: Request, res: Response) => {
  sendSuccess(
    res,
    await svc.createPublicGrievance(req.body as {
      contactName: string;
      contactEmail: string;
      category?: 'PRIVACY_GRIEVANCE' | 'GENERAL';
      subject: string;
      description: string;
    }),
    201,
  );
};
