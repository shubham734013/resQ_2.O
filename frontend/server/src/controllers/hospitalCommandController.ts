import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../types/auth.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AppError } from '../utils/AppError.js';
import * as svc from '../services/hospitalCommandService.js';
import type { z } from 'zod';
import type * as S from '../schemas/hospitalCommand.js';
import {
  inviteHospitalStaff,
  listHospitalStaffActivity,
  getHospitalStaffPermissionOptions,
  resendHospitalStaffInvitation,
  resetHospitalStaffMfa,
  updateHospitalStaff,
} from '../services/hospitalStaffAuthService.js';

const hospitalId = (req: Request) => {
  const auth = (req as AuthenticatedRequest).auth;
  if (!auth || auth.role !== 'HOSPITAL') {
    throw new AppError('FORBIDDEN', 'Hospital role required.', 403);
  }
  return auth.id;
};

const actorId = (req: Request) => {
  const auth = (req as AuthenticatedRequest).auth;
  return auth?.staffMemberId ?? auth?.id;
};

const param = (req: Request, key = 'id') => {
  const raw = req.params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) throw new AppError('INVALID_ID', `Missing ${key}`, 400);
  return value;
};

export const listBeds = async (req: Request, res: Response) => {
  const q = req.query;
  return sendSuccess(res, await svc.listHospitalBeds(hospitalId(req), {
    search: typeof q.search === 'string' ? q.search : undefined,
    departmentId: typeof q.departmentId === 'string' ? q.departmentId : undefined,
    bedType: typeof q.bedType === 'string' ? q.bedType : undefined,
    floor: typeof q.floor === 'string' ? q.floor : undefined,
    ward: typeof q.ward === 'string' ? q.ward : undefined,
    status: typeof q.status === 'string' ? q.status : undefined,
    oxygenSupport: q.oxygenSupport === 'true' ? true : q.oxygenSupport === 'false' ? false : undefined,
    ventilatorCompatible: q.ventilatorCompatible === 'true' ? true : q.ventilatorCompatible === 'false' ? false : undefined,
    includeRetired: q.includeRetired === 'true',
  }));
};
export const getBedSummary = async (req: Request, res: Response) => sendSuccess(res, await svc.getHospitalBedSummary(hospitalId(req)));
export const getBedById = async (req: Request, res: Response) => sendSuccess(res, await svc.getHospitalBedById(hospitalId(req), param(req)));
export const resolveBedByQr = async (req: Request, res: Response) => sendSuccess(res, await svc.resolveHospitalBedByQr(hospitalId(req), param(req, 'token'), actorId(req)));
export const createBed = async (req: Request, res: Response) => sendSuccess(res, await svc.createHospitalBed(hospitalId(req), req.body as z.infer<typeof S.bedCreateSchema>, actorId(req)), 201);
export const bulkCreateBeds = async (req: Request, res: Response) => sendSuccess(res, await svc.bulkCreateHospitalBeds(hospitalId(req), req.body as z.infer<typeof S.bedBulkCreateSchema>, actorId(req)), 201);
export const updateBed = async (req: Request, res: Response) => sendSuccess(res, await svc.updateHospitalBed(hospitalId(req), param(req), req.body as z.infer<typeof S.bedUpdateSchema>, actorId(req)));
export const reserveBed = async (req: Request, res: Response) => sendSuccess(res, await svc.reserveHospitalBed(hospitalId(req), param(req), req.body as z.infer<typeof S.bedReserveSchema>, actorId(req)));
export const extendBedReservation = async (req: Request, res: Response) => sendSuccess(res, await svc.extendBedReservation(hospitalId(req), param(req), req.body as z.infer<typeof S.bedReservationExtendSchema>, actorId(req)));
export const cancelBedReservation = async (req: Request, res: Response) => sendSuccess(res, await svc.cancelBedReservation(hospitalId(req), param(req), (req.body as { reason?: string } | undefined)?.reason, actorId(req)));
export const allocateBed = async (req: Request, res: Response) => sendSuccess(res, await svc.allocateHospitalBed(hospitalId(req), param(req), req.body as z.infer<typeof S.bedAllocateSchema>, actorId(req)));
export const transferBed = async (req: Request, res: Response) => sendSuccess(res, await svc.transferHospitalBedPatient(hospitalId(req), param(req), req.body as z.infer<typeof S.bedTransferSchema>, actorId(req)));
export const releaseBed = async (req: Request, res: Response) => sendSuccess(res, await svc.releaseHospitalBed(hospitalId(req), param(req), req.body as z.infer<typeof S.bedReleaseSchema>, actorId(req)));
export const updateBedStatus = async (req: Request, res: Response) => sendSuccess(res, await svc.updateHospitalBedStatus(hospitalId(req), param(req), req.body as z.infer<typeof S.bedStatusUpdateSchema>, actorId(req)));
export const regenerateBedQr = async (req: Request, res: Response) => sendSuccess(res, await svc.regenerateBedQr(hospitalId(req), param(req), (req.body as { reason?: string } | undefined)?.reason, actorId(req)));
export const revokeBedQr = async (req: Request, res: Response) => sendSuccess(res, await svc.revokeBedQr(hospitalId(req), param(req), (req.body as { reason?: string } | undefined)?.reason, actorId(req)));
export const retireBed = async (req: Request, res: Response) => sendSuccess(res, await svc.retireHospitalBed(hospitalId(req), param(req), (req.body as z.infer<typeof S.bedRetireSchema>).reason, actorId(req)));

export const listDepartments = async (req: Request, res: Response) => sendSuccess(res, await svc.listHospitalDepartments(hospitalId(req)));
export const upsertDepartment = async (req: Request, res: Response) => sendSuccess(res, await svc.upsertHospitalDepartment(hospitalId(req), req.body as z.infer<typeof S.departmentUpsertSchema>));

export const listResourceItems = async (req: Request, res: Response) => sendSuccess(res, await svc.listHospitalResourceItems(hospitalId(req)));
export const upsertResourceItem = async (req: Request, res: Response) => sendSuccess(res, await svc.upsertHospitalResourceItem(hospitalId(req), req.body as z.infer<typeof S.resourceItemUpsertSchema>));

export const submitTriage = async (req: Request, res: Response) => {
  const auth = (req as AuthenticatedRequest).auth;
  return sendSuccess(
    res,
    await svc.submitClinicalTriage(hospitalId(req), req.body as z.infer<typeof S.clinicalTriageSchema>, auth?.staffMemberId),
    201,
  );
};
export const listTriage = async (req: Request, res: Response) => sendSuccess(res, await svc.listHospitalTriageRecords(hospitalId(req), typeof req.query.emergencyRequestId === 'string' ? req.query.emergencyRequestId : undefined));

export const requestDiversion = async (req: Request, res: Response) => sendSuccess(res, await svc.requestHospitalDiversion(hospitalId(req), req.body as z.infer<typeof S.diversionRequestSchema>), 201);
export const listDiversions = async (req: Request, res: Response) => sendSuccess(res, await svc.listHospitalDiversions(hospitalId(req)));

export const listTransfers = async (req: Request, res: Response) => sendSuccess(res, await svc.listHospitalTransfers(hospitalId(req)));
export const createTransfer = async (req: Request, res: Response) => sendSuccess(res, await svc.createHospitalTransfer(hospitalId(req), req.body as z.infer<typeof S.transferCreateSchema>), 201);
export const respondTransfer = async (req: Request, res: Response) => sendSuccess(res, await svc.respondToHospitalTransfer(hospitalId(req), param(req), req.body as z.infer<typeof S.transferRespondSchema>));

export const listStaff = async (req: Request, res: Response) => sendSuccess(res, await svc.listHospitalStaff(hospitalId(req)));
export const createStaff = async (req: Request, res: Response) => {
  const auth = (req as AuthenticatedRequest).auth!;
  sendSuccess(res, await inviteHospitalStaff(
    hospitalId(req),
    auth.staffMemberId ?? auth.id,
    req.body as z.infer<typeof S.staffCreateSchema>,
  ), 201);
};
export const updateStaff = async (req: Request, res: Response) => {
  const auth = (req as AuthenticatedRequest).auth!;
  sendSuccess(res, await updateHospitalStaff(
    hospitalId(req),
    auth.staffMemberId ?? auth.id,
    param(req),
    req.body as z.infer<typeof S.staffUpdateSchema>,
  ));
};
export const listStaffActivity = async (req: Request, res: Response) =>
  sendSuccess(res, await listHospitalStaffActivity(hospitalId(req)));
export const getStaffPermissionOptions = async (_req: Request, res: Response) =>
  sendSuccess(res, getHospitalStaffPermissionOptions());
export const resendStaffInvitation = async (req: Request, res: Response) => {
  const auth = (req as AuthenticatedRequest).auth!;
  sendSuccess(res, await resendHospitalStaffInvitation(
    hospitalId(req),
    auth.staffMemberId ?? auth.id,
    param(req),
  ));
};
export const resetStaffMfa = async (req: Request, res: Response) => {
  const auth = (req as AuthenticatedRequest).auth!;
  sendSuccess(res, await resetHospitalStaffMfa(
    hospitalId(req),
    auth.staffMemberId ?? auth.id,
    param(req),
  ));
};
export const toggleStaffShift = async (req: Request, res: Response) => {
  const { onDuty } = req.body as z.infer<typeof S.staffShiftSchema>;
  sendSuccess(res, await svc.toggleHospitalStaffShift(hospitalId(req), param(req), onDuty));
};

export const listDocuments = async (req: Request, res: Response) => sendSuccess(res, await svc.listHospitalDocuments(hospitalId(req)));
export const submitDocument = async (req: Request, res: Response) => sendSuccess(res, await svc.submitHospitalDocument(hospitalId(req), req.body as z.infer<typeof S.hospitalDocumentSchema>), 201);

export const listMci = async (req: Request, res: Response) => sendSuccess(res, await svc.listMciIncidents(hospitalId(req)));
export const createMci = async (req: Request, res: Response) => sendSuccess(res, await svc.createMciIncident(hospitalId(req), req.body as z.infer<typeof S.mciCreateSchema>), 201);
export const closeMci = async (req: Request, res: Response) => sendSuccess(res, await svc.closeMciIncident(hospitalId(req), param(req)));

export const getSettings = async (req: Request, res: Response) => sendSuccess(res, await svc.getHospitalSettings(hospitalId(req)));
export const updateSettings = async (req: Request, res: Response) => sendSuccess(res, await svc.updateHospitalSettings(hospitalId(req), req.body as z.infer<typeof S.hospitalSettingsUpdateSchema>));

export const getCommandAnalytics = async (req: Request, res: Response) => {
  const days = typeof req.query.days === 'string' ? Number(req.query.days) || 30 : 30;
  sendSuccess(res, await svc.getHospitalCommandAnalytics(hospitalId(req), days));
};
