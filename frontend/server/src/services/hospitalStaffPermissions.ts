import type { Request } from 'express';
import type { AuthenticatedIdentity } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';

export const HOSPITAL_PERMISSIONS = [
  'hospital:profile:read',
  'hospital:profile:manage',
  'hospital:resources:read',
  'hospital:resources:manage',
  'emergency:read',
  'emergency:manage',
  'emergency:coordinate',
  'patient:read',
  'ambulance:read',
  'notifications:read',
  'care-requests:read',
  'care-requests:manage',
  'appointments:read',
  'appointments:manage',
  'handover:manage',
  'beds:read',
  'beds:manage',
  'departments:read',
  'departments:manage',
  'triage:read',
  'triage:manage',
  'diversions:read',
  'diversions:manage',
  'transfers:read',
  'transfers:manage',
  'staff:manage',
  'documents:read',
  'documents:manage',
  'mci:read',
  'mci:manage',
  'settings:read',
  'settings:manage',
  'analytics:read',
] as const;

export type HospitalPermission = (typeof HOSPITAL_PERMISSIONS)[number];

const rolePermissions: Record<string, readonly HospitalPermission[]> = {
  HOSPITAL_ADMIN: HOSPITAL_PERMISSIONS,
  EMERGENCY_COORDINATOR: [
    'hospital:profile:read', 'hospital:resources:read', 'emergency:read', 'emergency:manage',
    'emergency:coordinate', 'ambulance:read', 'notifications:read', 'care-requests:read',
    'care-requests:manage', 'transfers:read', 'transfers:manage', 'mci:read', 'mci:manage',
  ],
  DOCTOR: [
    'hospital:profile:read', 'hospital:resources:read', 'emergency:read', 'patient:read',
    'care-requests:read', 'appointments:read', 'appointments:manage', 'handover:manage',
    'beds:read', 'triage:read', 'triage:manage', 'transfers:read', 'transfers:manage',
  ],
  TRIAGE_NURSE: [
    'hospital:profile:read', 'hospital:resources:read', 'emergency:read', 'patient:read',
    'care-requests:read', 'handover:manage', 'beds:read', 'triage:read', 'triage:manage',
  ],
  BED_MANAGER: ['hospital:profile:read', 'hospital:resources:read', 'beds:read', 'beds:manage', 'departments:read'],
  RECEPTIONIST: [
    'hospital:profile:read', 'hospital:resources:read', 'care-requests:read',
    'care-requests:manage', 'appointments:read', 'appointments:manage',
  ],
  AMBULANCE_COORDINATOR: [
    'hospital:profile:read', 'hospital:resources:read', 'emergency:read',
    'emergency:coordinate', 'ambulance:read', 'notifications:read',
    'transfers:read', 'transfers:manage',
  ],
  RESOURCE_MANAGER: [
    'hospital:profile:read', 'hospital:resources:read', 'hospital:resources:manage',
    'beds:read', 'beds:manage', 'departments:read', 'departments:manage',
  ],
  ANALYST: ['hospital:profile:read', 'analytics:read'],
};

export const permissionsForStaffRole = (role: string): HospitalPermission[] =>
  [...(rolePermissions[role] ?? [])];

export const validateStaffPermissions = (role: string, permissions: readonly string[]): HospitalPermission[] => {
  const allowed = new Set(permissionsForStaffRole(role));
  if (permissions.some((permission) => !allowed.has(permission as HospitalPermission))) {
    throw new AppError('INVALID_STAFF_PERMISSION', 'Permissions must be within the selected staff role.', 400);
  }
  return [...new Set(permissions)] as HospitalPermission[];
};

const routePermissions: Array<{ method: string; path: RegExp; permission: HospitalPermission }> = [
  { method: 'GET', path: /^\/api\/v1\/hospital\/profile$/, permission: 'hospital:profile:read' },
  { method: 'PATCH', path: /^\/api\/v1\/hospital\/profile$/, permission: 'hospital:profile:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/beds$/, permission: 'beds:read' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/beds\/summary$/, permission: 'beds:read' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/beds\/qr\/[^/]+$/, permission: 'beds:read' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/beds\/[^/]+$/, permission: 'beds:read' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/departments$/, permission: 'departments:read' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/resource-items$/, permission: 'hospital:resources:read' },
  { method: 'PUT', path: /^\/api\/v1\/hospital\/resource-items$/, permission: 'hospital:resources:manage' },
  { method: 'PUT', path: /^\/api\/v1\/hospital\/departments$/, permission: 'departments:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/(?:services|capabilities|availability|resources|resource-items|beds|departments)$/, permission: 'hospital:resources:read' },
  { method: 'PATCH', path: /^\/api\/v1\/hospital\/(?:services|capabilities|availability|resources)$/, permission: 'hospital:resources:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/beds$/, permission: 'beds:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/beds\/bulk$/, permission: 'beds:manage' },
  { method: 'PATCH', path: /^\/api\/v1\/hospital\/beds\/[^/]+$/, permission: 'beds:manage' },
  { method: 'DELETE', path: /^\/api\/v1\/hospital\/beds\/[^/]+$/, permission: 'beds:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/beds\/[^/]+\/reserve$/, permission: 'beds:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/beds\/[^/]+\/reservation\/extend$/, permission: 'beds:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/beds\/[^/]+\/reservation\/cancel$/, permission: 'beds:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/beds\/[^/]+\/allocate$/, permission: 'beds:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/beds\/[^/]+\/transfer$/, permission: 'beds:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/beds\/[^/]+\/release$/, permission: 'beds:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/beds\/[^/]+\/qr\/regenerate$/, permission: 'beds:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/beds\/[^/]+\/qr\/revoke$/, permission: 'beds:manage' },
  { method: 'PATCH', path: /^\/api\/v1\/hospital\/beds\/[^/]+\/status$/, permission: 'beds:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/emergencies(?:\/summary|\/[^/]+)?$/, permission: 'emergency:read' },
  { method: 'PATCH', path: /^\/api\/v1\/hospital\/emergencies\/[^/]+\/status$/, permission: 'emergency:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/patients(?:\/[^/]+)?$/, permission: 'patient:read' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/ambulances(?:\/[^/]+)?$/, permission: 'ambulance:read' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/coordination\/(?:notifications|emergencies\/[^/]+)$/, permission: 'emergency:read' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/coordination\/notifications\/[^/]+\/(?:acknowledge|cancel-acknowledgement|accept)$/, permission: 'emergency:coordinate' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/notifications(?:\/[^/]+\/read)?$/, permission: 'notifications:read' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/notifications\/[^/]+\/read$/, permission: 'notifications:read' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/care-requests(?:\/[^/]+)?$/, permission: 'care-requests:read' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/care-requests\/[^/]+\/respond$/, permission: 'care-requests:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/appointments(?:\/[^/]+)?$/, permission: 'appointments:read' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/appointments\/[^/]+\/(?:confirm|reject|propose-alternative|complete)$/, permission: 'appointments:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/appointment-availability$/, permission: 'appointments:read' },
  { method: 'PUT', path: /^\/api\/v1\/hospital\/appointment-availability$/, permission: 'appointments:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/trips\/[^/]+\/(?:acknowledge|handover)$/, permission: 'handover:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/triage$/, permission: 'triage:read' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/triage$/, permission: 'triage:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/diversions$/, permission: 'diversions:read' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/diversions$/, permission: 'diversions:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/transfers$/, permission: 'transfers:read' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/transfers$/, permission: 'transfers:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/transfers\/[^/]+\/respond$/, permission: 'transfers:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/staff$/, permission: 'staff:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/staff\/activity$/, permission: 'staff:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/staff\/permission-options$/, permission: 'staff:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/staff$/, permission: 'staff:manage' },
  { method: 'PATCH', path: /^\/api\/v1\/hospital\/staff\/[^/]+$/, permission: 'staff:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/staff\/[^/]+\/shift$/, permission: 'staff:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/staff\/[^/]+\/resend-invitation$/, permission: 'staff:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/staff\/[^/]+\/reset-mfa$/, permission: 'staff:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/documents$/, permission: 'documents:read' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/documents$/, permission: 'documents:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/mci$/, permission: 'mci:read' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/mci$/, permission: 'mci:manage' },
  { method: 'POST', path: /^\/api\/v1\/hospital\/mci\/[^/]+\/close$/, permission: 'mci:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/settings$/, permission: 'settings:read' },
  { method: 'PATCH', path: /^\/api\/v1\/hospital\/settings$/, permission: 'settings:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital\/command-analytics$/, permission: 'analytics:read' },
  { method: 'GET', path: /^\/api\/v1\/hospital-requests\/incoming$/, permission: 'care-requests:read' },
  { method: 'POST', path: /^\/api\/v1\/hospital-requests\/[^/]+\/respond$/, permission: 'care-requests:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital-requests\/[^/]+$/, permission: 'care-requests:read' },
  { method: 'GET', path: /^\/api\/v1\/hospital-appointments(?:\/[^/]+)?$/, permission: 'appointments:read' },
  { method: 'POST', path: /^\/api\/v1\/hospital-appointments\/[^/]+\/(?:confirm|reject|propose-alternative|complete)$/, permission: 'appointments:manage' },
  { method: 'GET', path: /^\/api\/v1\/hospital-appointments\/settings\/availability$/, permission: 'appointments:read' },
  { method: 'PUT', path: /^\/api\/v1\/hospital-appointments\/settings\/availability$/, permission: 'appointments:manage' },
  { method: 'GET', path: /^\/api\/v1\/appointments\/[^/]+$/, permission: 'appointments:read' },
];

export const assertHospitalStaffRequestPermission = (
  identity: AuthenticatedIdentity,
  method: string,
  path: string,
): void => {
  if (!identity.staffMemberId) return;
  const normalizedPath = path.replace(/\/+$/, '') || '/';
  const route = routePermissions.find((item) => item.method === method.toUpperCase() && item.path.test(normalizedPath));
  if (!route || !identity.permissions?.includes(route.permission)) {
    throw new AppError('FORBIDDEN', 'Your hospital staff role does not allow this action.', 403);
  }
};

export const assertHospitalStaffRequest = (req: Request, identity: AuthenticatedIdentity): void => {
  const path = `${req.baseUrl}${req.path}`;
  assertHospitalStaffRequestPermission(identity, req.method, path);
};
