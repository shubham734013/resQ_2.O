import type { UserRole } from '../types/auth';

/**
 * Single Source of Truth for all ResQ Route Paths.
 */
export const ROUTES = {
  PUBLIC: {
    HOME: '/',
    EXPLORE: '/explore',
    ABOUT: '/about',
    CONTACT: '/contact',
    HELP: '/help',
    PRIVACY: '/privacy',
    TERMS: '/terms',
    LOGIN: '/login',
    ADMIN_LOGIN: '/admin/login',
    HOSPITAL_STAFF_ACCESS: '/hospital/staff/access',
    REGISTER: '/register',
    REGISTER_USER: '/register/user',
    REGISTER_HOSPITAL: '/hospital/register',
    REGISTER_DRIVER: '/driver/register',
    REGISTER_DRIVER_LEGACY: '/ambulance-driver/register',
    FORGOT_PASSWORD: '/forgot-password',
    RESET_PASSWORD: '/reset-password',
    UNAUTHORIZED: '/unauthorized',
    GUEST_SOS: '/sos',
    PUBLIC_TRACK: (token: string = ':token') => `/track/${token}`,
    PUBLIC_MEDICAL_ID: (token: string = ':token') => `/medical-id/${token}`,
  },
  USER: {
    BASE: '/user',
    DASHBOARD: '/user/dashboard',
    HOSPITALS: '/user/hospitals',
    HOSPITAL_DETAIL: (id: string = ':hospitalId') => `/user/hospitals/${id}`,
    APPOINTMENTS: '/user/appointments',
    APPOINTMENT_DETAIL: (id: string = ':appointmentId') => `/user/appointments/${id}`,
    CARE_INQUIRIES: '/user/care-inquiries',
    REQUESTS: '/user/requests',
    REQUEST_DETAIL: (id: string = ':requestId') => `/user/requests/${id}`,
    EMERGENCY: '/user/emergency',
    EMERGENCY_DETAIL: (id: string = ':requestId') => `/user/emergency/${id}`,
    SOS: '/user/sos',
    EMERGENCIES: '/user/emergencies',
    AMBULANCES: '/user/ambulances',
    AMBULANCES_BOOK: '/user/ambulances/book',
    FAMILY: '/user/family',
    MEDICAL_ID: '/user/medical-id',
    MEDICAL_DOCUMENTS: '/user/medical-documents',
    EMERGENCY_CONTACTS: '/user/emergency-contacts',
    SUPPORT: '/user/support',
    ROUTE: '/user/route',
    ROUTE_DETAIL: (id: string = ':facilityId') => `/user/route/${id}`,
    SAVED: '/user/saved',
    TRACKING: (id: string = ':requestId') => `/user/tracking/${id}`,
    HISTORY: '/user/requests',
    NOTIFICATIONS: '/user/notifications',
    PROFILE: '/user/profile',
    SETTINGS: '/user/settings',
  },
  HOSPITAL: {
    BASE: '/hospital',
    DASHBOARD: '/hospital/dashboard',
    REQUESTS: '/hospital/requests',
    REQUEST_DETAIL: (id: string = ':requestId') => `/hospital/requests/${id}`,
    CARE_REQUESTS: '/hospital/care-requests',
    CARE_REQUEST_DETAIL: (id: string = ':requestId') => `/hospital/care-requests/${id}`,
    APPOINTMENTS: '/hospital/appointments',
    APPOINTMENT_DETAIL: (id: string = ':appointmentId') => `/hospital/appointments/${id}`,
    EMERGENCY: '/hospital/emergency',
    PATIENTS: '/hospital/patients',
    SERVICES: '/hospital/services',
    AVAILABILITY: '/hospital/availability',
    BEDS: '/hospital/beds',
    DEPARTMENTS: '/hospital/departments',
    EQUIPMENT: '/hospital/equipment',
    HANDOVER: '/hospital/handover',
    TRANSFERS: '/hospital/transfers',
    STAFF: '/hospital/staff',
    SHIFTS: '/hospital/shifts',
    INCIDENTS: '/hospital/incidents',
    DOCUMENTS: '/hospital/documents',
    ANALYTICS: '/hospital/analytics',
    NOTIFICATIONS: '/hospital/notifications',
    PROFILE: '/hospital/profile',
    SETTINGS: '/hospital/settings',
  },
  DRIVER: {
    BASE: '/driver',
    DASHBOARD: '/driver/dashboard',
    ASSIGNMENTS: '/driver/assignments',
    ASSIGNMENT_DETAIL: (id: string = ':assignmentId') => `/driver/assignments/${id}`,
    NAVIGATION: (id: string = ':assignmentId') => `/driver/navigation/${id}`,
    TRIPS: '/driver/trips',
    TRIP_DETAIL: (id: string = ':tripId') => `/driver/trips/${id}`,
    NOTIFICATIONS: '/driver/notifications',
    PROFILE: '/driver/profile',
    SETTINGS: '/driver/settings',
    INSPECTION: '/driver/inspection',
    AMBULANCE: '/driver/ambulance',
    EQUIPMENT: '/driver/equipment',
    SHIFTS: '/driver/shifts',
    INCIDENTS: '/driver/incidents',
    DOCUMENTS: '/driver/documents',
    ANALYTICS: '/driver/analytics',
    SUPPORT: '/driver/support',
  },
  ADMIN: {
    BASE: '/admin',
    DASHBOARD: '/admin/dashboard',
    DISPATCH: '/admin/dispatch',
    INCIDENTS: '/admin/incidents',
    FLEET: '/admin/fleet',
    PROVIDERS: '/admin/providers',
    SERVICE_ZONES: '/admin/service-zones',
    VERIFICATION: '/admin/verification',
    ADMINS: '/admin/admins',
    SECURITY: '/admin/security',
    FEATURE_FLAGS: '/admin/feature-flags',
    SUPPORT: '/admin/support',
    SYSTEM_HEALTH: '/admin/system-health',
    NOTIFICATIONS: '/admin/notifications',
    FORECASTING: '/admin/forecasting',
    USERS: '/admin/users',
    USER_DETAIL: (id: string = ':userId') => `/admin/users/${id}`,
    HOSPITALS: '/admin/hospitals',
    HOSPITAL_DETAIL: (id: string = ':hospitalId') => `/admin/hospitals/${id}`,
    DRIVERS: '/admin/drivers',
    DRIVER_DETAIL: (id: string = ':driverId') => `/admin/drivers/${id}`,
    AMBULANCES: '/admin/ambulances',
    AMBULANCE_DETAIL: (id: string = ':ambulanceId') => `/admin/ambulances/${id}`,
    REQUESTS: '/admin/requests',
    REQUEST_DETAIL: (id: string = ':requestId') => `/admin/requests/${id}`,
    APPOINTMENTS: '/admin/appointments',
    ANALYTICS: '/admin/analytics',
    AUDIT_LOGS: '/admin/audit-logs',
    SETTINGS: '/admin/settings',
  },
} as const;

/**
 * Maps each user role to their dedicated canonical home dashboard.
 */
export const ROLE_HOMES: Record<UserRole, string> = {
  USER: ROUTES.USER.DASHBOARD,
  HOSPITAL: ROUTES.HOSPITAL.DASHBOARD,
  AMBULANCE_DRIVER: ROUTES.DRIVER.DASHBOARD,
  ADMIN: ROUTES.ADMIN.DASHBOARD,
};

export const getRoleHome = (role?: UserRole | null): string => {
  if (!role) return ROUTES.PUBLIC.HOME;
  return ROLE_HOMES[role] ?? ROUTES.PUBLIC.HOME;
};

/**
 * Checks whether an incoming path is permitted for a given user role.
 */
export const isPathAllowedForRole = (role: UserRole, pathname: string): boolean => {
  if (role === 'ADMIN') {
    return pathname.startsWith('/admin');
  }
  if (role === 'HOSPITAL') {
    return pathname.startsWith('/hospital');
  }
  if (role === 'AMBULANCE_DRIVER') {
    return pathname.startsWith('/driver') || pathname.startsWith('/ambulance');
  }
  if (role === 'USER') {
    return pathname.startsWith('/user') || pathname === '/' || pathname.startsWith('/about') || pathname.startsWith('/contact') || pathname.startsWith('/help');
  }
  return false;
};
