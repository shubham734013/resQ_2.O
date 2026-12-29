import type { AdminAccountStatus, AdminAmbulance, AdminAmbulanceDriver, AdminAmbulanceProvider, AdminHospital, AdminList, AdminListParams, AdminOverview, AdminUser, AdminVerificationStatus } from '../types/adminManagement';
import type { EmergencyReports, OperationalAnalytics, ReportOverview } from '../types/adminReports';
import type { HospitalAppointment } from './hospitalAppointmentApi';
import { API_BASE_URL, authenticatedFetch } from './apiConfig';

export interface AdminAuditLogItem {
  id: string;
  actorId: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  reason: string | null;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

export interface AdminEmergencyListItem { id:string; requestCode:string; userId:string; patientId?:string; situationType:string; reportedAt:string; status:string; statusHistory:Array<{status:string;changedAt:string;actorId?:string;actorRole:string;previousStatus?:string}>; hospital:{id:string;name?:string;latitude?:number;longitude?:number}|null; ambulanceProvider:{id:string;name?:string}|null; ambulance:{id:string;registrationNumber?:string;vehicleNumber?:string;latitude?:number;longitude?:number;locationUpdatedAt?:string}|null; driver:{id:string;name?:string}|null; pickup:{latitude?:number;longitude?:number;label?:string}; etaMinutes?:number; createdAt:string; updatedAt:string; }

export interface AdminDispatchJob {
  id: string; emergencyRequestId: string; requestCode?: string; situationType?: string; emergencyStatus?: string;
  hospitalId: string; category: string; status: 'PENDING'|'SEARCHING'|'OFFERED'|'ACCEPTED'|'EXHAUSTED'|'CANCELLED'|'ESCALATED';
  generation: number; attempts: Array<{attemptNumber:number;generation:number;providerId:string;ambulanceId:string;driverId:string;status:string;offeredAt:string;deadlineAt:string;respondedAt?:string;routeSource:string;routeDistanceMeters:number;etaSeconds?:number;reason?:string}>;
  deadlineAt?: string; exhaustedAt?: string; escalatedAt?: string; escalationReason?: string;
  events: Array<{event:string;at:string;actorRole:string;reason?:string;attemptId?:string}>; updatedAt:string;
}

export interface AdminDispatchCandidate {
  driverId: string;
  fullName: string;
  phone: string;
  availabilityStatus: string;
  qualificationStatus: string;
  activeTripStatus: string | null;
  gpsAgeSeconds: number | null;
  coordinates: { latitude: number; longitude: number };
  distanceMeters: number;
  routeSource: 'DRIVING' | 'STRAIGHT_LINE_FALLBACK';
  etaSeconds: number | null;
  ambulance: {
    id: string;
    registrationNumber: string;
    vehicleNumber: string;
    ambulanceType: string;
    capabilities: string[];
    currentStatus: string;
    inspectionStatus: 'PASSED' | 'FAILED' | 'UNKNOWN';
    lastInspectionAt: string | null;
  };
}

export interface AdminRbacMetadata {
  roles: string[];
  permissions: string[];
  currentAdmin: {
    adminRole: string;
    permissions: string[];
    assignedRegions: string[];
    mfaEnabled: boolean;
  } | null;
}

export class AdminApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = 'AdminApiError';
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await authenticatedFetch(`${API_BASE_URL}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = payload && typeof payload === 'object' && 'error' in payload ? (payload as { error?: { code?: string; message?: string } }).error : undefined;
    throw new AdminApiError(response.status, error?.code ?? 'REQUEST_FAILED', error?.message ?? userFacingMessage(response.status));
  }
  if (!payload || typeof payload !== 'object' || !('data' in payload)) throw new AdminApiError(response.status, 'INVALID_RESPONSE', 'The server returned an invalid response.');
  return (payload as { data: T }).data;
}


function userFacingMessage(status: number): string {
  if (status === 401) return 'Your admin session has expired. Please sign in again.';
  if (status === 403) return 'You do not have permission to perform this operation.';
  if (status === 404) return 'The requested admin record was not found.';
  if (status === 409) return 'The operation conflicts with the current record state.';
  if (status === 422) return 'Some submitted values are invalid.';
  if (status >= 500) return 'The server could not complete the request. Please try again.';
  return 'The request could not be completed.';
}

function query(params: AdminListParams): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => { if (value !== undefined && value !== '') search.set(key, String(value)); });
  const encoded = search.toString();
  return encoded ? `?${encoded}` : '';
}

export const adminApi = {
  rbacMetadata: () => request<AdminRbacMetadata>('/admin/rbac/metadata'),
  overview: () => request<AdminOverview>('/admin/overview'),
  users: (params: AdminListParams) => request<AdminList<AdminUser>>(`/admin/users${query(params)}`),
  user: (id: string) => request<AdminUser>(`/admin/users/${encodeURIComponent(id)}`),
  userStatus: (id: string, status: Extract<AdminAccountStatus, 'ACTIVE' | 'SUSPENDED' | 'REJECTED'>) => request<AdminUser>(`/admin/users/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  hospitals: (params: AdminListParams) => request<AdminList<AdminHospital>>(`/admin/hospitals${query(params)}`),
  hospital: (id: string) => request<AdminHospital>(`/admin/hospitals/${encodeURIComponent(id)}`),
  hospitalVerification: (id: string, verificationStatus: AdminVerificationStatus) => request<AdminHospital>(`/admin/hospitals/${encodeURIComponent(id)}/verification`, { method: 'PATCH', body: JSON.stringify({ verificationStatus }) }),
  hospitalStatus: (id: string, status: Extract<AdminAccountStatus, 'ACTIVE' | 'SUSPENDED' | 'REJECTED'>) => request<AdminHospital>(`/admin/hospitals/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  providers: (params: AdminListParams) => request<AdminList<AdminAmbulanceProvider>>(`/admin/ambulance-providers${query(params)}`),
  provider: (id: string) => request<AdminAmbulanceProvider>(`/admin/ambulance-providers/${encodeURIComponent(id)}`),
  providerVerification: (id: string, verificationStatus: AdminVerificationStatus) => request<AdminAmbulanceProvider>(`/admin/ambulance-providers/${encodeURIComponent(id)}/verification`, { method: 'PATCH', body: JSON.stringify({ verificationStatus }) }),
  providerStatus: (id: string, status: Extract<AdminAccountStatus, 'ACTIVE' | 'SUSPENDED' | 'REJECTED'>) => request<AdminAmbulanceProvider>(`/admin/ambulance-providers/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  ambulances: (params: AdminListParams) => request<AdminList<AdminAmbulance>>(`/admin/ambulances${query(params)}`),
  ambulance: (id: string) => request<AdminAmbulance>(`/admin/ambulances/${encodeURIComponent(id)}`),
  ambulanceVerification: (id:string, verificationStatus:AdminVerificationStatus) => request<AdminAmbulance>(`/admin/ambulances/${encodeURIComponent(id)}/verification`, {method:'PATCH',body:JSON.stringify({verificationStatus})}),
  ambulanceStatus: (id:string, status:Extract<AdminAccountStatus,'ACTIVE'|'SUSPENDED'|'REJECTED'>) => request<AdminAmbulance>(`/admin/ambulances/${encodeURIComponent(id)}/status`, {method:'PATCH',body:JSON.stringify({status})}),
  drivers: (params: AdminListParams) => request<AdminList<AdminAmbulanceDriver>>(`/admin/ambulance-drivers${query(params)}`),
  driver: (id: string) => request<AdminAmbulanceDriver>(`/admin/ambulance-drivers/${encodeURIComponent(id)}`),
  driverVerification: (id: string, verificationStatus: AdminVerificationStatus) => request<AdminAmbulanceDriver>(`/admin/ambulance-drivers/${encodeURIComponent(id)}/verification`, { method: 'PATCH', body: JSON.stringify({ verificationStatus }) }),
  driverStatus: (id: string, status: Extract<AdminAccountStatus, 'ACTIVE' | 'SUSPENDED' | 'REJECTED'>) => request<AdminAmbulanceDriver>(`/admin/ambulance-drivers/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  emergencies: (params: Omit<AdminListParams, 'status'> & { status?: string; hospital?: string; provider?: string; ambulance?: string; driver?: string; situation?: string }) => request<AdminList<AdminEmergencyListItem>>(`/admin/emergencies${query(params as unknown as AdminListParams)}`),
  emergency: (id:string) => request<AdminEmergencyListItem>(`/admin/emergencies/${encodeURIComponent(id)}`),
  emergencySummary: () => request<Record<string,number>>('/admin/emergencies/summary'),
  dispatchJobs: (params: { status?: AdminDispatchJob['status']; limit?: number } = {}) => { const search = new URLSearchParams(); if (params.status) search.set('status', params.status); if (params.limit !== undefined) search.set('limit', String(params.limit)); const suffix = search.toString(); return request<AdminDispatchJob[]>(`/admin/dispatch-jobs${suffix ? '?' + suffix : ''}`); },
  dispatchCandidates: (id: string) => request<{ dispatchJobId: string; candidates: AdminDispatchCandidate[] }>(`/admin/dispatch-jobs/${encodeURIComponent(id)}/candidates`),
  retryDispatchJob: (id: string) => request<{id:string;status:string;generation:number;queued:boolean}>(`/admin/dispatch-jobs/${encodeURIComponent(id)}/retry`, {method:'POST'}),
  manualAssignDispatchJob: (id: string, driverId: string, reason: string) => request<{dispatchJobId:string;driverId:string;status:string;deadlineAt:string}>(`/admin/dispatch-jobs/${encodeURIComponent(id)}/manual-assign`, {method:'POST',body:JSON.stringify({driverId, reason})}),
  escalateDispatchJob: (id: string, reason: string) => request<{dispatchJobId:string;emergencyRequestId:string;status:string;reason:string;emergencyCallNumber:string}>(`/admin/dispatch-jobs/${encodeURIComponent(id)}/escalate`, {method:'POST',body:JSON.stringify({reason})}),
  reportsOverview: (params: { from?: string; to?: string }) => request<ReportOverview>(`/admin/reports/overview${query(params)}`),
  reportsEmergencies: (params: { from?: string; to?: string }) => request<EmergencyReports>(`/admin/reports/emergencies${query(params)}`),
  reportsAnalytics: (params: { from?: string; to?: string }) => request<OperationalAnalytics>(`/admin/reports/analytics${query(params)}`),
  exportReports: async (params: { from?: string; to?: string; format?: 'csv' | 'json' }) => {
    const response = await authenticatedFetch(`${API_BASE_URL}/admin/reports/export${query(params as AdminListParams)}`);
    if (!response.ok) throw new AdminApiError(response.status, 'EXPORT_FAILED', 'The report export could not be generated.');
    return response.blob();
  },
  appointments: (params: { page?: number; limit?: number; status?: string; search?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.page) search.set('page', String(params.page));
    if (params.limit) search.set('limit', String(params.limit));
    if (params.status) search.set('status', params.status);
    if (params.search) search.set('search', params.search);
    const qs = search.toString();
    return request<AdminList<HospitalAppointment>>(`/admin/appointments${qs ? `?${qs}` : ''}`);
  },
  auditLogs: (params: { page?: number; limit?: number; entityType?: string; actorRole?: string; action?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.page) search.set('page', String(params.page));
    if (params.limit) search.set('limit', String(params.limit));
    if (params.entityType) search.set('entityType', params.entityType);
    if (params.actorRole) search.set('actorRole', params.actorRole);
    if (params.action) search.set('action', params.action);
    const qs = search.toString();
    return request<AdminList<AdminAuditLogItem>>(`/admin/audit-logs${qs ? `?${qs}` : ''}`);
  },
  interveneEmergency: (
    id: string,
    body: { targetStatus: 'REVIEWING' | 'PREPARING' | 'AMBULANCE_COORDINATION' | 'RESOLVED' | 'CANCELLED'; reason: string },
  ) => request<Record<string, unknown>>(`/admin/emergencies/${encodeURIComponent(id)}/intervene`, { method: 'POST', body: JSON.stringify(body) }),
  forecasting: () => request<Record<string, unknown>>('/admin/forecasting'),
  fleetOverview: () => request<Record<string, unknown>>('/admin/fleet/overview'),
  incidents: () => request<{ driverIncidents: Array<Record<string, unknown>>; diversions: Array<Record<string, unknown>>; escalatedDispatches: Array<Record<string, unknown>> }>('/admin/incidents'),
  acknowledgeIncident: (id: string) => request<Record<string, unknown>>(`/admin/incidents/${encodeURIComponent(id)}/acknowledge`, { method: 'POST' }),
  resolveIncident: (id: string, notes: string) => request<Record<string, unknown>>(`/admin/incidents/${encodeURIComponent(id)}/resolve`, { method: 'POST', body: JSON.stringify({ notes }) }),
  verificationQueue: () => request<{ hospitals: Array<Record<string, unknown>>; providers: Array<Record<string, unknown>>; ambulances: Array<Record<string, unknown>>; drivers: Array<Record<string, unknown>> }>('/admin/verification/queue'),
  admins: async () => {
    const res = await request<Array<Record<string, unknown>> | { items: Array<Record<string, unknown>> }>('/admin/admins');
    return Array.isArray(res) ? res : (res.items ?? []);
  },
  createAdmin: (body: { name: string; email: string; password: string; phone?: string; adminRole: string; permissions?: string[]; assignedRegions?: string[] }) =>
    request<Record<string, unknown>>('/admin/admins', { method: 'POST', body: JSON.stringify(body) }),
  updateAdmin: (id: string, body: { adminRole?: string; permissions?: string[]; assignedRegions?: string[]; accountStatus?: 'ACTIVE' | 'SUSPENDED' }) =>
    request<Record<string, unknown>>(`/admin/admins/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  securityOverview: () => request<Record<string, unknown>>('/admin/security/overview'),
  revokeSession: (id: string, reason?: string) =>
    request<Record<string, unknown>>(`/admin/security/sessions/${encodeURIComponent(id)}/revoke`, { method: 'POST', body: JSON.stringify({ reason }) }),
  getSettings: () => request<Record<string, unknown>>('/admin/settings'),
  updateSettings: (body: Record<string, unknown>) =>
    request<Record<string, unknown>>('/admin/settings', { method: 'PATCH', body: JSON.stringify(body) }),
  featureFlags: async () => {
    const res = await request<Array<Record<string, unknown>> | { items: Array<Record<string, unknown>> }>('/admin/feature-flags');
    return Array.isArray(res) ? res : (res.items ?? []);
  },
  upsertFeatureFlag: (body: { key: string; name: string; description?: string; enabled: boolean; scope?: string; environment?: string; reason?: string }) =>
    request<Record<string, unknown>>('/admin/feature-flags', { method: 'PUT', body: JSON.stringify(body) }),
  serviceZones: async () => {
    const res = await request<Array<Record<string, unknown>> | { items: Array<Record<string, unknown>> }>('/admin/service-zones');
    return Array.isArray(res) ? res : (res.items ?? []);
  },
  createServiceZone: (body: Record<string, unknown>) =>
    request<Record<string, unknown>>('/admin/service-zones', { method: 'POST', body: JSON.stringify(body) }),
  updateServiceZone: (id: string, body: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/admin/service-zones/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  supportTickets: (params: { status?: string; category?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.status) search.set('status', params.status);
    if (params.category) search.set('category', params.category);
    const qs = search.toString();
    return request<AdminList<Record<string, unknown>>>(`/admin/support-tickets${qs ? `?${qs}` : ''}`);
  },
  updateSupportTicket: (id: string, body: { status?: string; resolutionNotes?: string }) =>
    request<Record<string, unknown>>(`/admin/support-tickets/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  systemHealth: () => request<Record<string, unknown>>('/admin/system-health'),
  notifications: () => request<{ channels: Record<string, string>; broadcasts: Array<Record<string, unknown>> }>('/admin/notifications'),
  sendBroadcast: (body: { audience: 'ALL' | 'HOSPITALS' | 'DRIVERS' | 'USERS'; title: string; message: string; region?: string }) =>
    request<Record<string, unknown>>('/admin/notifications/broadcast', { method: 'POST', body: JSON.stringify(body) }),
};
