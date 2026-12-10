import type { CreateEmergencyRequest, EmergencyRequestView, EmergencySituationId } from '../types/emergency';
import { API_BASE_URL, authenticatedFetch } from './apiConfig';

export class EmergencyApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'EmergencyApiError';
    this.status = status;
    this.code = code;
  }
}

export const emergencyCancellationErrorMessage = (error: unknown): string => {
  if (error instanceof EmergencyApiError && error.code === 'TRANSPORT_ALREADY_STARTED') {
    return 'The ambulance is already on its way or transport has started, so this request cannot be canceled here. Contact the ambulance team or call 112 if you need urgent help.';
  }
  if (error instanceof EmergencyApiError) return error.message;
  return 'We could not cancel the emergency request. Try again.';
};

const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const response = await authenticatedFetch(API_BASE_URL + path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = payload && typeof payload === 'object' && 'error' in payload
      ? (payload as { error?: { code?: string; message?: string } }).error
      : undefined;
    throw new EmergencyApiError(response.status, error?.code ?? 'REQUEST_FAILED', error?.message ?? 'Emergency request failed.');
  }
  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    throw new EmergencyApiError(response.status, 'INVALID_RESPONSE', 'The server returned an invalid response.');
  }
  return (payload as { data: T }).data;
};

export interface EmergencyDiscoveryHospital {
  id: string;
  name: string;
  type: string;
  services: string[];
  capabilities: string[];
  address: string;
  city: string;
  state: string;
  country: string;
  phone: string;
  latitude?: number;
  longitude?: number;
  distanceMeters: number;
  straightLineDistanceMeters: number;
  distanceType: 'DRIVING' | 'STRAIGHT_LINE';
  etaMinutes: number | null;
  estimatedTime: string | null;
  isTestHospital?: boolean;
  emergencyAvailability: 'AVAILABLE' | 'LIMITED';
  verified: boolean;
  lastUpdated: string;
}

export interface EmergencyMessage {
  id: string;
  senderId: string;
  senderRole: 'USER' | 'AMBULANCE_DRIVER';
  body: string;
  createdAt: string;
}

export const emergencyApi = {
  discover: (latitude: number, longitude: number, category: EmergencySituationId, radiusMeters = 30000, includeRoutes = true) => {
    const query = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude), category, radiusMeters: String(radiusMeters), limit: '10', includeRoutes: String(includeRoutes) });
    return request<{ items: EmergencyDiscoveryHospital[]; pagination: { page: number; limit: number; total: number; totalPages: number }; searchedAt: string }>('/emergencies/discovery?' + query.toString());
  },
  create: (input: CreateEmergencyRequest, idempotencyKey: string) =>
    request<EmergencyRequestView>('/emergencies', { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: JSON.stringify(input) }),
  list: (params: { page?: number; limit?: number; status?: EmergencyRequestView['status']; from?: string; to?: string; search?: string } = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '') query.set(key, String(value));
    });
    const suffix = query.toString();
    return request<{ items: EmergencyRequestView[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>(
      '/emergencies' + (suffix ? '?' + suffix : ''),
    );
  },
  get: (id: string) => request<EmergencyRequestView>('/emergencies/' + encodeURIComponent(id)),
  listMessages: (id: string) =>
    request<{ items: EmergencyMessage[] }>('/emergencies/' + encodeURIComponent(id) + '/messages'),
  sendMessage: (id: string, body: string) =>
    request<EmergencyMessage>('/emergencies/' + encodeURIComponent(id) + '/messages', {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),
  cancel: (id: string) =>
    request<EmergencyRequestView>('/emergencies/' + encodeURIComponent(id) + '/cancel', { method: 'POST', body: '{}' }),
};
