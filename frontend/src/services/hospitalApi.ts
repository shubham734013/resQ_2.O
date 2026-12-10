import type {
  HospitalAmbulance,
  HospitalEmergency,
  HospitalPatient,
  HospitalProfile,
  HospitalPagination,
  HospitalEmergencySummary,
  HospitalCoordinationNotificationPage,
  HospitalCoordinationNotification,
  HospitalCoordinationDetail,
} from '../types/hospitalManagement';
import { API_BASE_URL, authenticatedFetch } from './apiConfig';

export class HospitalApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = 'HospitalApiError';
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await authenticatedFetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const error = payload && typeof payload === 'object' && 'error' in payload
      ? (payload as { error?: { code?: string; message?: string } }).error
      : undefined;
    throw new HospitalApiError(response.status, error?.code ?? 'REQUEST_FAILED', error?.message ?? 'The hospital request could not be completed.');
  }

  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    throw new HospitalApiError(response.status, 'INVALID_RESPONSE', 'The server returned an invalid response.');
  }
  return (payload as { data: T }).data;
}

const query = (params: HospitalListParams): string => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') search.set(key, String(value));
  });
  const encoded = search.toString();
  return encoded ? `?${encoded}` : '';
};

export type HospitalProfileUpdate = Partial<Pick<HospitalProfile, 'name' | 'phone' | 'address' | 'city' | 'state' | 'country' | 'latitude' | 'longitude' | 'hospitalType' | 'publicContactInformation' | 'emergencyAvailability' | 'operationalDescription'>>;

export interface HospitalListParams {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
  from?: string;
  to?: string;
  situationType?: string;
  provider?: string;
  sortOrder?: 'asc' | 'desc';
  state?: string;
}

export const hospitalApi = {
  getProfile: () => request<HospitalProfile>('/hospital/profile'),
  updateProfile: (input: HospitalProfileUpdate) =>
    request<HospitalProfile>('/hospital/profile', { method: 'PATCH', body: JSON.stringify(input) }),

  getServices: () => request<{ services: string[]; updatedAt: string }>('/hospital/services'),
  updateServices: (services: string[]) => request<{ services: string[]; updatedAt: string }>('/hospital/services', { method: 'PATCH', body: JSON.stringify({ services }) }),

  getCapabilities: () => request<{ capabilities: string[]; updatedAt: string }>('/hospital/capabilities'),
  updateCapabilities: (capabilities: string[]) => request<{ capabilities: string[]; updatedAt: string }>('/hospital/capabilities', { method: 'PATCH', body: JSON.stringify({ capabilities }) }),

  getAvailability: () => request<{ emergencyAvailability: string; updatedAt: string }>('/hospital/availability'),
  updateAvailability: (emergencyAvailability: string) => request<{ emergencyAvailability: string; updatedAt: string }>('/hospital/availability', { method: 'PATCH', body: JSON.stringify({ emergencyAvailability }) }),

  getResources: () => request<{ resourceSummary: Record<string, number>; updatedAt: string }>('/hospital/resources'),
  updateResources: (resourceSummary: Record<string, number>) => request<{ resourceSummary: Record<string, number>; updatedAt: string }>('/hospital/resources', { method: 'PATCH', body: JSON.stringify({ resourceSummary }) }),

  getEmergencySummary: () => request<HospitalEmergencySummary>('/hospital/emergencies/summary'),
  getEmergencies: (params: HospitalListParams = {}) =>
    request<{ items: HospitalEmergency[]; pagination: HospitalPagination }>(`/hospital/emergencies${query(params)}`),
  getEmergency: (id: string) => request<HospitalEmergency>(`/hospital/emergencies/${encodeURIComponent(id)}`),
  updateEmergencyStatus: (id: string, status: HospitalEmergency['status']) =>
    request<HospitalEmergency>(`/hospital/emergencies/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  getPatients: (params: HospitalListParams = {}) =>
    request<{ items: HospitalPatient[]; pagination: HospitalPagination }>(`/hospital/patients${query(params)}`),
  getPatient: (id: string) => request<HospitalPatient>(`/hospital/patients/${encodeURIComponent(id)}`),

  getAmbulances: (params: HospitalListParams = {}) =>
    request<{ items: HospitalAmbulance[]; pagination: HospitalPagination }>(`/hospital/ambulances${query(params)}`),
  getAmbulance: (id: string) => request<HospitalAmbulance>(`/hospital/ambulances/${encodeURIComponent(id)}`),

  getCoordinationNotifications: (params: { state?: 'UNREAD' | 'ACKNOWLEDGED' | 'SUPERSEDED' | 'ALL'; page?: number; limit?: number } = {}) =>
    request<HospitalCoordinationNotificationPage>(`/hospital/coordination/notifications${query(params)}`),
  acknowledgeCoordinationNotification: (id: string) =>
    request<HospitalCoordinationNotification>(`/hospital/coordination/notifications/${encodeURIComponent(id)}/acknowledge`, { method: 'POST', body: JSON.stringify({}) }),
  cancelCoordinationNotificationAcknowledgement: (id: string) =>
    request<HospitalCoordinationNotification>(`/hospital/coordination/notifications/${encodeURIComponent(id)}/cancel-acknowledgement`, { method: 'POST', body: JSON.stringify({}) }),
  acceptCoordinationNotification: (id: string) =>
    request<HospitalCoordinationNotification>(`/hospital/coordination/notifications/${encodeURIComponent(id)}/accept`, { method: 'POST', body: JSON.stringify({}) }),
  getCoordinationDetail: (emergencyId: string) =>
    request<HospitalCoordinationDetail>(`/hospital/coordination/emergencies/${encodeURIComponent(emergencyId)}`),

  // HECC Extensions
  acknowledgeTrip: (tripId: string, body: { receivingDepartment?: string; notes?: string }) =>
    request<Record<string, unknown>>(`/hospital/trips/${encodeURIComponent(tripId)}/acknowledge`, { method: 'POST', body: JSON.stringify(body) }),
  confirmTripHandover: (tripId: string, body: { receivingDepartment?: string; handoverNotes?: string }) =>
    request<Record<string, unknown>>(`/hospital/trips/${encodeURIComponent(tripId)}/handover`, { method: 'POST', body: JSON.stringify(body) }),

  listBeds: (filters?: {
    search?: string;
    departmentId?: string;
    bedType?: string;
    floor?: string;
    ward?: string;
    status?: string;
    oxygenSupport?: boolean;
    ventilatorCompatible?: boolean;
    includeRetired?: boolean;
  }) => {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.departmentId) params.set('departmentId', filters.departmentId);
    if (filters?.bedType) params.set('bedType', filters.bedType);
    if (filters?.floor) params.set('floor', filters.floor);
    if (filters?.ward) params.set('ward', filters.ward);
    if (filters?.status) params.set('status', filters.status);
    if (typeof filters?.oxygenSupport === 'boolean') params.set('oxygenSupport', String(filters.oxygenSupport));
    if (typeof filters?.ventilatorCompatible === 'boolean') params.set('ventilatorCompatible', String(filters.ventilatorCompatible));
    if (filters?.includeRetired) params.set('includeRetired', 'true');
    const qs = params.toString();
    return request<{ items: Array<Record<string, unknown>>; summary?: Record<string, unknown> }>(
      `/hospital/beds${qs ? `?${qs}` : ''}`,
    );
  },
  getBedSummary: () => request<Record<string, unknown>>('/hospital/beds/summary'),
  getBedById: (bedId: string) => request<Record<string, unknown>>(`/hospital/beds/${encodeURIComponent(bedId)}`),
  resolveBedByQr: (tokenOrCode: string) =>
    request<Record<string, unknown>>(`/hospital/beds/qr/${encodeURIComponent(tokenOrCode)}`),
  createBed: (body: {
    bedCode?: string;
    displayName?: string;
    bedType: string;
    customCategory?: string;
    departmentId?: string;
    departmentName?: string;
    building?: string;
    floor?: string;
    ward?: string;
    roomNumber?: string;
    status?: string;
    oxygenSupport?: boolean;
    ventilatorCompatible?: boolean;
    equipment?: string[];
    accessibilityFeatures?: string[];
    notes?: string;
  }) => request<Record<string, unknown>>('/hospital/beds', { method: 'POST', body: JSON.stringify(body) }),
  bulkCreateBeds: (body: {
    bedType: string;
    customCategory?: string;
    departmentId?: string;
    departmentName?: string;
    building?: string;
    floor?: string;
    ward?: string;
    roomNumber?: string;
    count: number;
    prefix?: string;
    startNumber?: number;
    oxygenSupport?: boolean;
    ventilatorCompatible?: boolean;
    equipment?: string[];
    accessibilityFeatures?: string[];
    notes?: string;
  }) => request<{ items: Array<Record<string, unknown>>; count: number }>('/hospital/beds/bulk', {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  updateBed: (bedId: string, body: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/hospital/beds/${encodeURIComponent(bedId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  retireBed: (bedId: string, reason: string) =>
    request<Record<string, unknown>>(`/hospital/beds/${encodeURIComponent(bedId)}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason }),
    }),
  reserveBed: (bedId: string, body: { emergencyRequestId: string; expiresInMinutes?: number; reason?: string }) =>
    request<Record<string, unknown>>(`/hospital/beds/${encodeURIComponent(bedId)}/reserve`, { method: 'POST', body: JSON.stringify(body) }),
  extendBedReservation: (bedId: string, body: { additionalMinutes?: number; reason?: string }) =>
    request<Record<string, unknown>>(`/hospital/beds/${encodeURIComponent(bedId)}/reservation/extend`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  cancelBedReservation: (bedId: string, reason?: string) =>
    request<Record<string, unknown>>(`/hospital/beds/${encodeURIComponent(bedId)}/reservation/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  allocateBed: (bedId: string, body: { emergencyRequestId?: string; patientLabel: string; temporaryPatientId?: string; reason?: string }) =>
    request<Record<string, unknown>>(`/hospital/beds/${encodeURIComponent(bedId)}/allocate`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  transferBed: (bedId: string, body: { targetBedId: string; reason?: string }) =>
    request<{ sourceBed: Record<string, unknown>; targetBed: Record<string, unknown> }>(
      `/hospital/beds/${encodeURIComponent(bedId)}/transfer`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  releaseBed: (bedId: string, body: { nextStatus?: 'CLEANING' | 'AVAILABLE'; reason?: string }) =>
    request<Record<string, unknown>>(`/hospital/beds/${encodeURIComponent(bedId)}/release`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  regenerateBedQr: (bedId: string, reason?: string) =>
    request<Record<string, unknown>>(`/hospital/beds/${encodeURIComponent(bedId)}/qr/regenerate`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  revokeBedQr: (bedId: string, reason?: string) =>
    request<Record<string, unknown>>(`/hospital/beds/${encodeURIComponent(bedId)}/qr/revoke`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  updateBedStatus: (bedId: string, body: { status: string; allocatedEmergencyId?: string; allocatedPatientLabel?: string; allocatedTemporaryPatientId?: string; reason?: string }) =>
    request<Record<string, unknown>>(`/hospital/beds/${encodeURIComponent(bedId)}/status`, { method: 'PATCH', body: JSON.stringify(body) }),

  listDepartments: () => request<{ items: Array<Record<string, unknown>> }>('/hospital/departments'),
  upsertDepartment: (body: Record<string, unknown>) =>
    request<Record<string, unknown>>('/hospital/departments', { method: 'PUT', body: JSON.stringify(body) }),

  listResourceItems: () => request<{ items: Array<Record<string, unknown>> }>('/hospital/resource-items'),
  upsertResourceItem: (body: Record<string, unknown>) =>
    request<Record<string, unknown>>('/hospital/resource-items', { method: 'PUT', body: JSON.stringify(body) }),

  listTriage: (emergencyRequestId?: string) =>
    request<{ items: Array<Record<string, unknown>> }>(`/hospital/triage${emergencyRequestId ? `?emergencyRequestId=${encodeURIComponent(emergencyRequestId)}` : ''}`),
  submitTriage: (body: Record<string, unknown>) =>
    request<Record<string, unknown>>('/hospital/triage', { method: 'POST', body: JSON.stringify(body) }),

  listDiversions: () => request<{ items: Array<Record<string, unknown>> }>('/hospital/diversions'),
  requestDiversion: (body: { emergencyRequestId: string; reason: string; unavailableDepartment?: string; unavailableResource?: string; proposedTargetHospitalId?: string }) =>
    request<Record<string, unknown>>('/hospital/diversions', { method: 'POST', body: JSON.stringify(body) }),

  listTransfers: () => request<{ items: Array<Record<string, unknown>> }>('/hospital/transfers'),
  createTransfer: (body: Record<string, unknown>) =>
    request<Record<string, unknown>>('/hospital/transfers', { method: 'POST', body: JSON.stringify(body) }),
  respondTransfer: (id: string, body: { action: string; rejectionReason?: string }) =>
    request<Record<string, unknown>>(`/hospital/transfers/${encodeURIComponent(id)}/respond`, { method: 'POST', body: JSON.stringify(body) }),

  listStaff: () => request<{ items: Array<Record<string, unknown>> }>('/hospital/staff'),
  getStaffPermissionOptions: () => request<{ roles: Record<string, string[]> }>('/hospital/staff/permission-options'),
  listStaffActivity: () => request<{ items: Array<Record<string, unknown>> }>('/hospital/staff/activity'),
  createStaff: (body: Record<string, unknown>) =>
    request<Record<string, unknown>>('/hospital/staff', { method: 'POST', body: JSON.stringify(body) }),
  updateStaff: (id: string, body: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/hospital/staff/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  resendStaffInvitation: (id: string) =>
    request<{ sent: boolean }>(`/hospital/staff/${encodeURIComponent(id)}/resend-invitation`, { method: 'POST' }),
  resetStaffMfa: (id: string) =>
    request<{ reset: boolean }>(`/hospital/staff/${encodeURIComponent(id)}/reset-mfa`, { method: 'POST' }),
  toggleStaffShift: (id: string, onDuty: boolean) =>
    request<Record<string, unknown>>(`/hospital/staff/${encodeURIComponent(id)}/shift`, { method: 'POST', body: JSON.stringify({ onDuty }) }),

  listDocuments: () => request<{ items: Array<Record<string, unknown>> }>('/hospital/documents'),
  submitDocument: (body: Record<string, unknown>) =>
    request<Record<string, unknown>>('/hospital/documents', { method: 'POST', body: JSON.stringify(body) }),

  listMci: () => request<{ items: Array<Record<string, unknown>> }>('/hospital/mci'),
  createMci: (body: Record<string, unknown>) =>
    request<Record<string, unknown>>('/hospital/mci', { method: 'POST', body: JSON.stringify(body) }),
  closeMci: (id: string) =>
    request<Record<string, unknown>>(`/hospital/mci/${encodeURIComponent(id)}/close`, { method: 'POST', body: '{}' }),

  getSettings: () => request<Record<string, unknown>>('/hospital/settings'),
  updateSettings: (body: Record<string, unknown>) =>
    request<Record<string, unknown>>('/hospital/settings', { method: 'PATCH', body: JSON.stringify(body) }),

  getCommandAnalytics: (days = 30) =>
    request<Record<string, unknown>>(`/hospital/command-analytics?days=${days}`),
};
