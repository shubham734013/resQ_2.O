import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../types/auth.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AppError } from '../utils/AppError.js';
import * as ops from '../services/driverOperationsService.js';
import * as ambOps from '../services/ambulanceOperationsService.js';
import { z } from 'zod';
import type * as S from '../schemas/driverOperations.js';
import { AmbulanceDriverModel, type DriverAlertSettings } from '../models/AmbulanceDriver.js';

const authId = (req: Request, role: 'AMBULANCE_DRIVER' | 'HOSPITAL' | 'ADMIN') => {
  const auth = (req as AuthenticatedRequest).auth;
  if (!auth || auth.role !== role) {
    throw new AppError('FORBIDDEN', 'Insufficient permissions', 403);
  }
  return auth.id;
};

const paramId = (req: Request, key = 'id'): string => {
  const raw = req.params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) throw new AppError('INVALID_ID', `Missing ${key}`, 400);
  return value;
};

export const toggleBreak = async (req: Request, res: Response) => {
  sendSuccess(res, await ops.toggleDriverBreak(authId(req, 'AMBULANCE_DRIVER'), req.body as z.infer<typeof S.driverBreakSchema>));
};

export const updateReadiness = async (req: Request, res: Response) => {
  sendSuccess(res, await ops.updateDriverVehicleReadiness(authId(req, 'AMBULANCE_DRIVER'), req.body as z.infer<typeof S.vehicleReadinessSchema>));
};

export const listShifts = async (req: Request, res: Response) => {
  sendSuccess(res, await ops.listDriverShifts(authId(req, 'AMBULANCE_DRIVER')));
};

export const submitInspection = async (req: Request, res: Response) => {
  sendSuccess(res, await ops.submitVehicleInspection(authId(req, 'AMBULANCE_DRIVER'), req.body as z.infer<typeof S.submitVehicleInspectionSchema>), 201);
};

export const listInspections = async (req: Request, res: Response) => {
  sendSuccess(res, await ops.listVehicleInspections(authId(req, 'AMBULANCE_DRIVER')));
};

export const reportIncident = async (req: Request, res: Response) => {
  sendSuccess(res, await ops.reportDriverIncident(authId(req, 'AMBULANCE_DRIVER'), req.body as z.infer<typeof S.reportDriverIncidentSchema>), 201);
};

export const listIncidents = async (req: Request, res: Response) => {
  sendSuccess(res, await ops.listDriverIncidents(authId(req, 'AMBULANCE_DRIVER')));
};

export const listDocuments = async (req: Request, res: Response) => {
  sendSuccess(res, await ops.listDriverDocuments(authId(req, 'AMBULANCE_DRIVER')));
};

export const submitDocument = async (req: Request, res: Response) => {
  sendSuccess(res, await ops.submitDriverDocument(authId(req, 'AMBULANCE_DRIVER'), req.body as z.infer<typeof S.submitDriverDocumentSchema>), 201);
};

export const getAmbulanceOverview = async (req: Request, res: Response) => {
  sendSuccess(res, await ops.getAssignedAmbulanceOverview(authId(req, 'AMBULANCE_DRIVER')));
};

export const createAmbulanceLog = async (req: Request, res: Response) => {
  sendSuccess(res, await ops.createAmbulanceLog(authId(req, 'AMBULANCE_DRIVER'), req.body as z.infer<typeof S.createAmbulanceLogSchema>), 201);
};

export const getAnalytics = async (req: Request, res: Response) => {
  const days = typeof req.query.days === 'string' ? Number(req.query.days) || 30 : 30;
  sendSuccess(res, await ops.getDriverAnalytics(authId(req, 'AMBULANCE_DRIVER'), days));
};

export const tripException = async (req: Request, res: Response) => {
  sendSuccess(res, await ambOps.handleTripException(authId(req, 'AMBULANCE_DRIVER'), paramId(req), req.body as z.infer<typeof S.tripExceptionSchema>));
};

export const hospitalAcknowledgeTrip = async (req: Request, res: Response) => {
  sendSuccess(res, await ops.hospitalAcknowledgeIncomingTrip(authId(req, 'HOSPITAL'), paramId(req), req.body as z.infer<typeof S.hospitalAcknowledgeTripSchema>));
};

export const hospitalConfirmHandover = async (req: Request, res: Response) => {
  sendSuccess(res, await ops.hospitalConfirmTripHandover(authId(req, 'HOSPITAL'), paramId(req), req.body as z.infer<typeof S.hospitalHandoverConfirmSchema>));
};

export const adminFleetOverview = async (req: Request, res: Response) => {
  authId(req, 'ADMIN');
  sendSuccess(res, await ops.listAdminFleetOverview());
};

export const adminAcknowledgeIncident = async (req: Request, res: Response) => {
  const adminId = authId(req, 'ADMIN');
  sendSuccess(res, await ops.acknowledgeDriverIncident(paramId(req), adminId));
};

export const adminResolveIncident = async (req: Request, res: Response) => {
  const adminId = authId(req, 'ADMIN');
  const body = req.body as z.infer<typeof S.resolveIncidentSchema>;
  sendSuccess(res, await ops.resolveDriverIncident(paramId(req), adminId, body.notes));
};

const DEFAULT_DRIVER_SETTINGS: DriverAlertSettings = {
  loudEmergencyAlerts: true,
  gpsHighAccuracy: true,
  autoSpeakTurnInstructions: true,
  hapticFeedbackOnOffer: true,
};

const driverSettingsPatchSchema = z.object({
  loudEmergencyAlerts: z.boolean().optional(),
  gpsHighAccuracy: z.boolean().optional(),
  autoSpeakTurnInstructions: z.boolean().optional(),
  hapticFeedbackOnOffer: z.boolean().optional(),
}).strict();

export const getDriverSettings = async (req: Request, res: Response) => {
  const driverId = authId(req, 'AMBULANCE_DRIVER');
  const driver = await AmbulanceDriverModel.findById(driverId).select('alertSettings').lean().exec();
  if (!driver) throw new AppError('DRIVER_NOT_FOUND', 'Driver not found', 404);
  sendSuccess(res, { ...DEFAULT_DRIVER_SETTINGS, ...(driver.alertSettings ?? {}) });
};

export const updateDriverSettings = async (req: Request, res: Response) => {
  const driverId = authId(req, 'AMBULANCE_DRIVER');
  const patch = driverSettingsPatchSchema.parse(req.body);
  const current = await AmbulanceDriverModel.findById(driverId).select('alertSettings').lean().exec();
  if (!current) throw new AppError('DRIVER_NOT_FOUND', 'Driver not found', 404);
  const nextSettings: DriverAlertSettings = {
    ...DEFAULT_DRIVER_SETTINGS,
    ...(current.alertSettings ?? {}),
    ...patch,
  };
  await AmbulanceDriverModel.findByIdAndUpdate(driverId, { $set: { alertSettings: nextSettings } }).exec();
  sendSuccess(res, nextSettings);
};
