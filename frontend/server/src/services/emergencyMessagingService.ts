import { Types } from 'mongoose';
import { EmergencyMessageModel } from '../models/EmergencyMessage.js';
import { EmergencyRequestModel } from '../models/EmergencyRequest.js';
import { TripModel } from '../models/Trip.js';
import { AppError } from '../utils/AppError.js';

const ACTIVE_TRIP_STATUSES = [
  'ASSIGNED',
  'ACCEPTED',
  'TO_PICKUP',
  'AT_PICKUP',
  'PATIENT_ONBOARD',
  'TO_HOSPITAL',
  'AT_HOSPITAL',
] as const;

export type EmergencyMessageActor = {
  id: string;
  role: 'USER' | 'AMBULANCE_DRIVER';
};

const objectId = (id: string, label: string) => {
  if (!/^[\da-f]{24}$/i.test(id)) throw new AppError('INVALID_ID', `Invalid ${label}.`, 400);
  return new Types.ObjectId(id);
};

const assertConversationAccess = async (
  emergencyRequestId: Types.ObjectId,
  actor: EmergencyMessageActor,
  requireActiveTrip: boolean,
) => {
  const emergency = await EmergencyRequestModel.findById(emergencyRequestId).select('userId').lean().exec();
  if (!emergency) throw new AppError('EMERGENCY_NOT_FOUND', 'Emergency request not found.', 404);

  if (actor.role === 'USER' && String(emergency.userId) !== actor.id) {
    throw new AppError('CONVERSATION_ACCESS_DENIED', 'You cannot access this conversation.', 403);
  }

  const tripFilter = {
    emergencyRequestId,
    ...(actor.role === 'AMBULANCE_DRIVER' ? { driverId: objectId(actor.id, 'driver id') } : {}),
    ...(requireActiveTrip || actor.role === 'AMBULANCE_DRIVER'
      ? { status: { $in: ACTIVE_TRIP_STATUSES } }
      : {}),
  };
  const trip = await TripModel.exists(tripFilter);
  if (!trip) {
    throw new AppError(
      requireActiveTrip ? 'CONVERSATION_CLOSED' : 'CONVERSATION_ACCESS_DENIED',
      requireActiveTrip
        ? 'Messages are available while an ambulance trip is active.'
        : 'You cannot access this conversation.',
      requireActiveTrip ? 409 : 403,
    );
  }
};

const messageOutput = (message: {
  _id: Types.ObjectId;
  senderId: Types.ObjectId;
  senderRole: 'USER' | 'AMBULANCE_DRIVER';
  body: string;
  createdAt: Date;
}) => ({
  id: String(message._id),
  senderId: String(message.senderId),
  senderRole: message.senderRole,
  body: message.body,
  createdAt: message.createdAt,
});

export const listEmergencyMessages = async (requestId: string, actor: EmergencyMessageActor) => {
  const emergencyRequestId = objectId(requestId, 'emergency id');
  await assertConversationAccess(emergencyRequestId, actor, false);

  const messages = await EmergencyMessageModel.find({ emergencyRequestId })
    .sort({ createdAt: -1, _id: -1 })
    .limit(100)
    .lean()
    .exec();
  return { items: messages.reverse().map(messageOutput) };
};

export const sendEmergencyMessage = async (
  requestId: string,
  actor: EmergencyMessageActor,
  body: string,
) => {
  const emergencyRequestId = objectId(requestId, 'emergency id');
  const normalizedBody = body.trim();
  if (!normalizedBody || normalizedBody.length > 1000) {
    throw new AppError('INVALID_MESSAGE', 'Messages must contain 1 to 1000 characters.', 400);
  }
  await assertConversationAccess(emergencyRequestId, actor, true);

  const message = await EmergencyMessageModel.create({
    emergencyRequestId,
    senderId: objectId(actor.id, 'sender id'),
    senderRole: actor.role,
    body: normalizedBody,
  });
  return messageOutput(message);
};
