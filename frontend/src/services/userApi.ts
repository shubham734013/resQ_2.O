import { API_BASE_URL as API_BASE, authenticatedFetch } from './apiConfig';

export class UserApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'UserApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const fetcher = auth ? authenticatedFetch : fetch;
  const response = await fetcher(API_BASE + path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = payload && typeof payload === 'object' && 'error' in payload
      ? (payload as { error?: { code?: string; message?: string } }).error
      : undefined;
    throw new UserApiError(response.status, error?.code ?? 'REQUEST_FAILED', error?.message ?? 'The request could not be completed.');
  }
  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    throw new UserApiError(response.status, 'INVALID_RESPONSE', 'The server returned an invalid response.');
  }
  return (payload as { data: T }).data;
}

export interface UserProfile {
  id: string; name: string; email: string; phone?: string; address?: string; city?: string; state?: string; country?: string;
  latitude?: number; longitude?: number; createdAt: string; updatedAt: string;
}
export interface SavedFacility {
  id: string; name: string; hospitalType: string; services: string[]; capabilities: string[];
  emergencyAvailability: string; address?: string; city?: string; state?: string; country?: string;
  phone: string; updatedAt: string; latitude?: number; longitude?: number;
}
export interface UserNotification {
  id: string; recipientType: 'USER' | 'HOSPITAL'; title: string; message: string;
  type: string; status: 'UNREAD' | 'READ'; createdAt: string;
}
export interface UserPreferences {
  language: 'en' | 'hi';
  textSize: 'normal' | 'large' | 'xlarge';
  highContrast: boolean;
  reducedMotion: boolean;
  simplifiedMode: boolean;
  locationSharingEnabled: boolean;
  medicalSharingEnabled: boolean;
  smsAlertsEnabled: boolean;
  pushAlertsEnabled: boolean;
}
export interface FamilyProfile {
  _id: string;
  name: string;
  relationship: string;
  age?: number;
  dateOfBirth?: string;
  bloodGroup?: string;
  allergies: string[];
  medicalConditions: string[];
  currentMedications: string[];
  accessibilityNeeds?: string;
  preferredHospitalId?: string;
  emergencyContactPhone?: string;
  isSelfReported: boolean;
  isVerifiedRecord: boolean;
  consentToShareInEmergency: boolean;
}
export interface EmergencyContactItem {
  _id: string;
  name: string;
  phone: string;
  email?: string;
  relationship: string;
  isPrimary: boolean;
  notifyOnSos: boolean;
  shareLiveTracking: boolean;
  verified: boolean;
}
export interface MedicalIdRecord {
  fullName: string;
  bloodGroup?: string;
  allergies: string[];
  medicalConditions: string[];
  currentMedications: string[];
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  selfReported: boolean;
  consentToShare: boolean;
  shareExpiresAt?: string;
}
export interface UserAmbulanceItem {
  id: string;
  vehicleNumber: string;
  registrationNumber: string;
  ambulanceType: string;
  capabilities: string[];
  currentStatus: string;
  isAvailable: boolean;
  serviceArea?: string;
  latitude?: number;
  longitude?: number;
  locationUpdatedAt?: string;
}

export const userApi = {
  profile: () => request<UserProfile>('/users/profile'),
  updateProfile: (input: Partial<Pick<UserProfile, 'name' | 'phone' | 'address' | 'city' | 'state' | 'country'>> & { latitude?: number | null; longitude?: number | null }) =>
    request<UserProfile>('/users/profile', { method: 'PATCH', body: JSON.stringify(input) }),
  savedFacilities: () => request<{ items: SavedFacility[] }>('/users/saved-facilities'),
  saveFacility: (facilityId: string) =>
    request<{ saved: boolean; facilityId: string }>(`/users/saved-facilities/${encodeURIComponent(facilityId)}`, { method: 'POST', body: '{}' }),
  removeSavedFacility: (facilityId: string) =>
    request<{ saved: boolean; facilityId: string }>(`/users/saved-facilities/${encodeURIComponent(facilityId)}`, { method: 'DELETE' }),
  notifications: (unreadOnly = false) =>
    request<{ items: UserNotification[]; unreadCount: number }>(`/users/notifications?unreadOnly=${unreadOnly}`),
  markNotificationRead: (id: string) =>
    request<{ ok: boolean }>(`/users/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),

  // Quick SOS & Guest SOS
  quickSos: (body: {
    latitude: number; longitude: number; requesterLatitude?: number; requesterLongitude?: number;
    hospitalId?: string; situationType?: string; category?: string; location?: string; landmark?: string;
    isForSomeoneElse?: boolean; patientIdentityUnknown?: boolean; familyProfileId?: string;
    patientName?: string; patientPhone?: string; patientAge?: number; callbackPhone?: string;
    accessibilityNeeds?: string; symptomsSummary?: string; idempotencyKey?: string;
  }) => request<{ id: string; requestCode: string; status: string; hospitalId: string; hospitalName?: string; pickupOtp?: string; acknowledgedAt: string }>('/emergencies/quick-sos', { method: 'POST', body: JSON.stringify(body) }),
  updateEmergencyDetails: (id: string, body: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/emergencies/${encodeURIComponent(id)}/details`, { method: 'PATCH', body: JSON.stringify(body) }),
  guestSos: (body: Record<string, unknown>) =>
    request<{ id: string; requestCode: string; status: string; hospitalId: string; hospitalName?: string; pickupOtp?: string; acknowledgedAt: string; guestToken?: string }>('/public/sos', { method: 'POST', body: JSON.stringify(body) }, false),
  guestStatus: (token: string) =>
    request<{ id: string; requestCode: string; status: string; tripStatus: string | null; pickupOtp?: string; hospital: { id: string; name: string; address?: string; phone?: string } | null; ambulance: { vehicleNumber: string; ambulanceType: string; latitude: number | null; longitude: number | null; locationUpdatedAt: string | null } | null }>(`/public/sos/${encodeURIComponent(token)}`, {}, false),

  // Live Tracking Share
  createTrackingShare: (emergencyId: string, body: { recipientLabel?: string; expiresInMinutes?: number }) =>
    request<{ id: string; shareToken: string; expiresAt: string; recipientLabel: string | null }>(`/emergencies/${encodeURIComponent(emergencyId)}/share`, { method: 'POST', body: JSON.stringify(body) }),
  listTrackingShares: (emergencyId: string) =>
    request<{ items: Array<{ _id: string; recipientLabel?: string; expiresAt: string; revokedAt?: string; createdAt: string }> }>(`/emergencies/${encodeURIComponent(emergencyId)}/shares`),
  revokeTrackingShare: (emergencyId: string, tokenId: string) =>
    request<Record<string, unknown>>(`/emergencies/${encodeURIComponent(emergencyId)}/shares/${encodeURIComponent(tokenId)}`, { method: 'DELETE' }),
  publicSharedTracking: (token: string) =>
    request<{ requestCode: string; emergencyStatus: string; tripStatus: string | null; hospitalName: string | null; hospitalAddress: string | null; etaMinutes: number | null; ambulance: { vehicleNumber: string; ambulanceType: string; latitude: number | null; longitude: number | null; locationUpdatedAt: string | null } | null; expiresAt: string }>(`/public/track/${encodeURIComponent(token)}`, {}, false),

  // Family Care
  listFamily: () => request<{ items: FamilyProfile[] }>('/users/family'),
  createFamily: (body: Omit<FamilyProfile, '_id' | 'isSelfReported' | 'isVerifiedRecord'>) =>
    request<FamilyProfile>('/users/family', { method: 'POST', body: JSON.stringify(body) }),
  updateFamily: (id: string, body: Partial<FamilyProfile>) =>
    request<FamilyProfile>(`/users/family/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteFamily: (id: string) =>
    request<{ deleted: boolean }>(`/users/family/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Emergency Contacts
  listContacts: () => request<{ items: EmergencyContactItem[] }>('/users/emergency-contacts'),
  createContact: (body: Omit<EmergencyContactItem, '_id' | 'verified'>) =>
    request<EmergencyContactItem>('/users/emergency-contacts', { method: 'POST', body: JSON.stringify(body) }),
  updateContact: (id: string, body: Partial<EmergencyContactItem>) =>
    request<EmergencyContactItem>(`/users/emergency-contacts/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteContact: (id: string) =>
    request<{ deleted: boolean }>(`/users/emergency-contacts/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Medical ID
  getMedicalId: () => request<MedicalIdRecord | null>('/users/medical-id'),
  upsertMedicalId: (body: Omit<MedicalIdRecord, 'selfReported' | 'shareExpiresAt'>) =>
    request<MedicalIdRecord>('/users/medical-id', { method: 'PUT', body: JSON.stringify(body) }),
  shareMedicalId: () => request<{ shareToken: string; expiresAt: string }>('/users/medical-id/share', { method: 'POST', body: '{}' }),
  revokeMedicalIdShare: () => request<{ revoked: boolean }>('/users/medical-id/share', { method: 'DELETE' }),
  publicMedicalId: (token: string) => request<MedicalIdRecord>(`/public/medical-id/${encodeURIComponent(token)}`, {}, false),

  // Scheduled Transport
  listScheduledTransports: () => request<{ items: Array<Record<string, unknown>> }>('/users/scheduled-transports'),
  createScheduledTransport: (body: Record<string, unknown>) =>
    request<Record<string, unknown>>('/users/scheduled-transports', { method: 'POST', body: JSON.stringify(body) }),
  rescheduleScheduledTransport: (id: string, scheduledFor: string) =>
    request<Record<string, unknown>>(`/users/scheduled-transports/${encodeURIComponent(id)}/reschedule`, { method: 'PATCH', body: JSON.stringify({ scheduledFor }) }),
  cancelScheduledTransport: (id: string, reason?: string) =>
    request<Record<string, unknown>>(`/users/scheduled-transports/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),

  // Medical Documents
  listDocuments: () => request<{ items: Array<Record<string, unknown>> }>('/users/medical-documents'),
  uploadDocument: (body: Record<string, unknown>) =>
    request<Record<string, unknown>>('/users/medical-documents', { method: 'POST', body: JSON.stringify(body) }),
  downloadDocument: (id: string) =>
    request<{ fileName: string; mimeType: string; contentBase64: string }>(`/users/medical-documents/${encodeURIComponent(id)}/download`),
  deleteDocument: (id: string) =>
    request<{ deleted: boolean }>(`/users/medical-documents/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Support Tickets
  listSupportTickets: () => request<{ items: Array<Record<string, unknown>> }>('/users/support-tickets'),
  createSupportTicket: (body: { category: string; subject: string; description: string; emergencyRequestId?: string; rating?: number }) =>
    request<Record<string, unknown>>('/users/support-tickets', { method: 'POST', body: JSON.stringify(body) }),

  // Preferences
  getPreferences: () => request<UserPreferences>('/users/preferences'),
  updatePreferences: (body: Partial<UserPreferences>) =>
    request<UserPreferences>('/users/preferences', { method: 'PATCH', body: JSON.stringify(body) }),

  // Ambulances
  ambulances: () => request<{ items: UserAmbulanceItem[] }>('/users/ambulances'),

  // DPDP Consent Withdrawal, Account Erasure & Public Grievance
  withdrawConsent: () =>
    request<{ withdrawn: boolean; withdrawnAt: string }>('/users/consent/withdraw', { method: 'POST' }),
  eraseAccount: () =>
    request<{ erased: boolean }>('/users/profile', { method: 'DELETE' }),
  submitPublicGrievance: (body: {
    contactName: string;
    contactEmail: string;
    category?: 'PRIVACY_GRIEVANCE' | 'GENERAL';
    subject: string;
    description: string;
  }) => request<{ id: string; reference: string; status: string }>('/public/grievance', {
    method: 'POST',
    body: JSON.stringify(body),
  }),
};
