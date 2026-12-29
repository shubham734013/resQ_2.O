import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import * as service from '../services/emergencyMessagingService.js';

const actor = (req: Request) => {
  const auth = (req as AuthenticatedRequest).auth;
  if (!auth || (auth.role !== 'USER' && auth.role !== 'AMBULANCE_DRIVER')) {
    throw new AppError('FORBIDDEN', 'Only the customer and assigned driver can use this conversation.', 403);
  }
  return { id: auth.id, role: auth.role };
};

const emergencyId = (req: Request) => {
  const id = req.params.id;
  if (typeof id !== 'string') throw new AppError('INVALID_ID', 'Invalid emergency id.', 400);
  return id;
};

export const listEmergencyMessages = async (req: Request, res: Response) => {
  sendSuccess(res, await service.listEmergencyMessages(emergencyId(req), actor(req)));
};

export const sendEmergencyMessage = async (req: Request, res: Response) => {
  const body = res.locals.validatedBody as { body: string };
  sendSuccess(res, await service.sendEmergencyMessage(emergencyId(req), actor(req), body.body), 201);
};
