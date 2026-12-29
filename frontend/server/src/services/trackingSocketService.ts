import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { Types } from 'mongoose';
import { isOriginAllowed } from '../middlewares/security.js';
import type { AuthenticatedIdentity } from '../types/auth.js';
import { EmergencyRequestModel } from '../models/EmergencyRequest.js';
import { TripModel } from '../models/Trip.js';
import { AppError } from '../utils/AppError.js';
import { canAccessTrackingSnapshot } from './trackingAuthorization.js';

type RoomRequest = { type: 'emergency' | 'trip' | 'hospital-operations' | 'user' | 'driver' | 'admin-fleet'; id: string };
type Envelope = { channel: string; event: string; data: unknown; timestamp: string };
let io: Server | null = null;

const tokenFromSocket = (socket: Socket): string | undefined => {
  const token = socket.handshake.auth?.token;
  if (typeof token === 'string' && token.trim()) return token.trim();
  const authorization = socket.handshake.headers.authorization;
  if (typeof authorization === 'string' && authorization.startsWith('Bearer ')) return authorization.slice(7).trim();
  const header = socket.handshake.headers.cookie;
  const item = header?.split(';').map((part) => part.trim()).find((part) => part.startsWith('resq_access_token='));
  if (!item) return undefined;
  try { return decodeURIComponent(item.slice('resq_access_token='.length)); } catch { return undefined; }
};
const validId = (id: string) => /^[a-f0-9]{24}$/i.test(id) && Types.ObjectId.isValid(id);
const roomFor = (request: RoomRequest) => {
  if (request.type === 'hospital-operations') return `hospital-operations:${request.id}`;
  if (request.type === 'user') return `user:${request.id}`;
  if (request.type === 'driver') return `driver:${request.id}`;
  if (request.type === 'admin-fleet') return 'admin:fleet';
  return `${request.type}:${request.id}`;
};

const canAccessTrip = async (identity: AuthenticatedIdentity, tripId: Types.ObjectId): Promise<boolean> => {
  if (identity.role === 'ADMIN') return true;
  if (identity.staffMemberId && !identity.permissions?.includes('patient:read')) return false;
  const trip = await TripModel.findById(tripId).select('driverId providerId destinationHospitalId emergencyRequestId status').lean().exec();
  if (!trip || ['COMPLETED', 'CANCELLED'].includes(trip.status)) return false;
  const emergency = await EmergencyRequestModel.findById(trip.emergencyRequestId).select('userId hospitalId ambulanceProviderId').lean().exec();
  return Boolean(emergency && canAccessTrackingSnapshot(identity, emergency, trip));
};
const canAccessEmergency = async (identity: AuthenticatedIdentity, id: Types.ObjectId): Promise<boolean> => {
  if (identity.staffMemberId && !identity.permissions?.includes('patient:read')) return false;
  const emergency = await EmergencyRequestModel.findById(id).select('userId hospitalId ambulanceProviderId').lean().exec();
  if (!emergency) return false;
  const trip = await TripModel.findOne({ emergencyRequestId: id }).sort({ createdAt: -1 }).select('driverId providerId destinationHospitalId status').lean().exec();
  return canAccessTrackingSnapshot(identity, emergency, trip);
};
const authorized = async (identity: AuthenticatedIdentity, request: RoomRequest): Promise<boolean> => {
  if (request.type === 'admin-fleet') return identity.role === 'ADMIN';
  if (!validId(request.id)) return false;
  if (request.type === 'emergency') return canAccessEmergency(identity, new Types.ObjectId(request.id));
  if (request.type === 'trip') return canAccessTrip(identity, new Types.ObjectId(request.id));
  if (request.type === 'hospital-operations') {
    return identity.role === 'ADMIN'
      || (identity.role === 'HOSPITAL'
        && identity.id === request.id
        && (!identity.staffMemberId || identity.staffRole === 'HOSPITAL_ADMIN'));
  }
  if (request.type === 'user') return identity.role === 'ADMIN' || (identity.role === 'USER' && identity.id === request.id);
  if (request.type === 'driver') return identity.role === 'ADMIN' || (identity.role === 'AMBULANCE_DRIVER' && identity.id === request.id);
  return false;
};

export const initializeTrackingSockets = (httpServer: HttpServer): (() => Promise<void>) => {
  if (io) throw new Error('Tracking Socket.IO has already been initialized.');
  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || isOriginAllowed(origin)) callback(null, true);
        else callback(new Error('CORS origin is not allowed'));
      },
      credentials: true,
      methods: ['GET', 'POST'],
    },
    transports: ['polling', 'websocket'],
    connectTimeout: 10000,
    maxHttpBufferSize: 16000,
  });
  io.use(async (socket, next) => {
    try {
      const token = tokenFromSocket(socket);
      if (!token) throw new AppError('UNAUTHORIZED', 'Socket authentication is required.', 401);
      const { authenticateAccessToken } = await import('./authService.js');
      socket.data.identity = await authenticateAccessToken(token);
      next();
    } catch { next(new Error('UNAUTHORIZED')); }
  });
  io.on('connection', (socket) => {
    const connectedIdentity = socket.data.identity as AuthenticatedIdentity | undefined;
    if (connectedIdentity?.staffMemberId && validId(connectedIdentity.staffMemberId)) {
      void socket.join(`hospital-staff-control:${connectedIdentity.staffMemberId}`);
    } else if (connectedIdentity?.role === 'AMBULANCE_DRIVER' && validId(connectedIdentity.id)) {
      void socket.join(`driver:${connectedIdentity.id}`);
    } else if (connectedIdentity?.role === 'ADMIN') {
      void socket.join('admin:fleet');
    }
    socket.emit('tracking:connected', { connectedAt: new Date().toISOString() });
    socket.on('tracking:subscribe', (raw: unknown, ack?: (result: { ok: boolean; room?: string; error?: string }) => void) => {
      void (async () => {
        if (!raw || typeof raw !== 'object') { ack?.({ ok: false, error: 'INVALID_SUBSCRIPTION' }); return; }
        const candidate = raw as Partial<RoomRequest>;
        if (!['emergency', 'trip', 'hospital-operations', 'user', 'driver', 'admin-fleet'].includes(String(candidate.type)) || typeof candidate.id !== 'string') { ack?.({ ok: false, error: 'INVALID_SUBSCRIPTION' }); return; }
        const request: RoomRequest = { type: candidate.type as RoomRequest['type'], id: candidate.id };
        const identity = socket.data.identity as AuthenticatedIdentity;
        if (!(await authorized(identity, request))) { ack?.({ ok: false, error: 'FORBIDDEN' }); return; }
        const room = roomFor(request);
        await socket.join(room);
        ack?.({ ok: true, room });
      })().catch(() => ack?.({ ok: false, error: 'SUBSCRIPTION_FAILED' }));
    });
    socket.on('driver:locationUpdate', (raw: unknown, ack?: (result: { ok: boolean; data?: unknown; error?: string }) => void) => {
      void (async () => {
        const identity = socket.data.identity as AuthenticatedIdentity;
        if (!identity || (identity.role !== 'AMBULANCE_DRIVER' && identity.role !== 'ADMIN')) {
          ack?.({ ok: false, error: 'FORBIDDEN' });
          return;
        }
        if (!raw || typeof raw !== 'object') {
          ack?.({ ok: false, error: 'INVALID_PAYLOAD' });
          return;
        }
        const { ambulanceLocationUpdateSchema } = await import('../schemas/ambulance.js');
        const parseResult = ambulanceLocationUpdateSchema.safeParse(raw);
        if (!parseResult.success) {
          ack?.({ ok: false, error: parseResult.error.issues[0]?.message ?? 'INVALID_COORDINATES' });
          return;
        }
        const { updateDriverLocation } = await import('./driverDutyService.js');
        const telemetry = await updateDriverLocation(identity.id, parseResult.data);
        ack?.({ ok: true, data: telemetry });
      })().catch((err: unknown) => {
        ack?.({ ok: false, error: err instanceof Error ? err.message : 'LOCATION_UPDATE_FAILED' });
      });
    });
    socket.on('tracking:unsubscribe', (raw: unknown, ack?: (result: { ok: boolean }) => void) => {
      void (async () => {
        if (!raw || typeof raw !== 'object') { ack?.({ ok: false }); return; }
        const request = raw as Partial<RoomRequest>;
        if (!['emergency', 'trip', 'hospital-operations', 'user', 'driver', 'admin-fleet'].includes(String(request.type)) || typeof request.id !== 'string' || (request.type !== 'admin-fleet' && !validId(request.id))) { ack?.({ ok: false }); return; }
        await socket.leave(roomFor(request as RoomRequest));
        ack?.({ ok: true });
      })().catch(() => ack?.({ ok: false }));
    });
  });
  return async () => { const current = io; io = null; if (current) await current.close(); };
};

export const publishSocketEvent = (channel: string, event: string, envelope: Envelope): void => {
  if (!io) return;
  let room: string | null = null;
  if (/^emergency:[a-f0-9]{24}$/i.test(channel)) room = channel;
  else if (/^trip:[a-f0-9]{24}$/i.test(channel)) room = channel;
  else if (/^hospital:[a-f0-9]{24}$/i.test(channel)) room = channel.replace(/^hospital:/, 'hospital-operations:');
  else if (/^user:[a-f0-9]{24}$/i.test(channel)) room = channel;
  else if (/^driver:[a-f0-9]{24}$/i.test(channel)) room = channel;
  else if (channel === 'admin:fleet') room = 'admin:fleet';
  if (room) {
    const raw = envelope.data && typeof envelope.data === 'object' ? envelope.data as Record<string, unknown> : {};
    let data: unknown = envelope.data;
    if (event === 'tracking:status') {
      data = {
        tripId: typeof raw.id === 'string' ? raw.id : typeof raw.tripId === 'string' ? raw.tripId : undefined,
        emergencyRequestId: raw.emergencyRequestId,
        status: raw.status,
        acceptedAt: raw.acceptedAt,
        arrivedAtPickupAt: raw.arrivedAtPickupAt,
        patientPickedUpAt: raw.patientPickedUpAt,
        arrivedAtHospitalAt: raw.arrivedAtHospitalAt,
        completedAt: raw.completedAt,
        updatedAt: raw.updatedAt,
      };

    } else if (event === 'dispatch:accepted' || event === 'hospital:incoming-patient') {
      data = {
        tripId: typeof raw.tripId === 'string' ? raw.tripId : typeof raw.id === 'string' ? raw.id : undefined,
        emergencyRequestId: raw.emergencyRequestId,
        hospitalId: raw.hospitalId ?? raw.destinationHospitalId,
        status: raw.status,
        requestCode: raw.requestCode,
      };
    } else if (event === 'dispatch:declined') {
      data = { emergencyRequestId: raw.id, requestCode: raw.requestCode, status: raw.status };
    }
    const socketEnvelope = { ...envelope, data };
    io.to(room).emit(event, socketEnvelope);
    const status = envelope.data && typeof envelope.data === 'object' && 'status' in envelope.data ? String((envelope.data as { status: unknown }).status) : '';
    if (room.startsWith('trip:') && event === 'tracking:status' && ['COMPLETED', 'CANCELLED'].includes(status)) {
      // Deliver the terminal state once, then remove every socket from the trip room.
      void io.in(room).socketsLeave(room);
    }
  }
};

export const disconnectHospitalStaffSockets = (staffMemberId: string): void => {
  if (!io || !validId(staffMemberId)) return;
  void io.in(`hospital-staff-control:${staffMemberId}`).disconnectSockets(true);
};
