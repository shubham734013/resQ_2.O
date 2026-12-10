export const ADMIN_PROFILE_ROLES = [
  'SUPER_ADMIN',
  'OPERATIONS_ADMIN',
  'DISPATCHER',
  'FLEET_MANAGER',
  'VERIFICATION_OFFICER',
  'SUPPORT_EXECUTIVE',
  'SECURITY_ADMIN',
  'ANALYST',
  'AUDITOR',
] as const;

export type AdminProfileRole = (typeof ADMIN_PROFILE_ROLES)[number];

export const ADMIN_PERMISSIONS = [
  'overview:read',
  'emergencies:read',
  'emergencies:intervene',
  'emergencies:close',
  'dispatch:read',
  'dispatch:write',
  'incidents:read',
  'incidents:write',
  'fleet:read',
  'fleet:write',
  'providers:read',
  'providers:verify',
  'providers:write',
  'hospitals:read',
  'hospitals:verify',
  'hospitals:write',
  'drivers:read',
  'drivers:verify',
  'drivers:write',
  'users:read',
  'users:write',
  'appointments:read',
  'verification:read',
  'verification:write',
  'support:read',
  'support:write',
  'zones:read',
  'zones:write',
  'notifications:read',
  'notifications:write',
  'analytics:read',
  'reports:export',
  'audit:read',
  'security:read',
  'security:write',
  'health:read',
  'flags:read',
  'flags:write',
  'settings:read',
  'settings:write',
  'admins:read',
  'admins:write',
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

export const ROLE_PERMISSION_MATRIX: Record<AdminProfileRole, readonly AdminPermission[]> = {
  SUPER_ADMIN: ADMIN_PERMISSIONS,
  OPERATIONS_ADMIN: [
    'overview:read',
    'emergencies:read',
    'emergencies:intervene',
    'emergencies:close',
    'dispatch:read',
    'dispatch:write',
    'incidents:read',
    'incidents:write',
    'fleet:read',
    'fleet:write',
    'providers:read',
    'hospitals:read',
    'drivers:read',
    'users:read',
    'appointments:read',
    'zones:read',
    'zones:write',
    'notifications:read',
    'notifications:write',
    'analytics:read',
    'health:read',
    'audit:read',
  ],
  DISPATCHER: [
    'overview:read',
    'emergencies:read',
    'emergencies:intervene',
    'dispatch:read',
    'dispatch:write',
    'incidents:read',
    'incidents:write',
    'fleet:read',
    'hospitals:read',
    'drivers:read',
    'zones:read',
    'notifications:read',
  ],
  FLEET_MANAGER: [
    'overview:read',
    'fleet:read',
    'fleet:write',
    'providers:read',
    'providers:write',
    'drivers:read',
    'drivers:write',
    'incidents:read',
    'incidents:write',
    'zones:read',
    'analytics:read',
  ],
  VERIFICATION_OFFICER: [
    'overview:read',
    'verification:read',
    'verification:write',
    'hospitals:read',
    'hospitals:verify',
    'providers:read',
    'providers:verify',
    'drivers:read',
    'drivers:verify',
    'fleet:read',
    'audit:read',
  ],
  SUPPORT_EXECUTIVE: [
    'overview:read',
    'support:read',
    'support:write',
    'users:read',
    'appointments:read',
    'emergencies:read',
    'notifications:read',
  ],
  SECURITY_ADMIN: [
    'overview:read',
    'security:read',
    'security:write',
    'audit:read',
    'users:read',
    'users:write',
    'admins:read',
    'admins:write',
    'health:read',
    'settings:read',
    'flags:read',
  ],
  ANALYST: [
    'overview:read',
    'analytics:read',
    'reports:export',
    'emergencies:read',
    'appointments:read',
    'hospitals:read',
    'fleet:read',
    'providers:read',
    'drivers:read',
    'zones:read',
  ],
  AUDITOR: [
    'overview:read',
    'audit:read',
    'security:read',
    'verification:read',
    'emergencies:read',
    'appointments:read',
    'users:read',
    'hospitals:read',
    'providers:read',
    'drivers:read',
    'fleet:read',
    'analytics:read',
    'health:read',
    'settings:read',
    'flags:read',
  ],
};

export const resolveAdminPermissions = (
  adminRole: AdminProfileRole = 'SUPER_ADMIN',
  customPermissions: readonly string[] = [],
): AdminPermission[] => {
  if (adminRole === 'SUPER_ADMIN') {
    return [...ADMIN_PERMISSIONS];
  }
  const validSet = new Set<string>(ADMIN_PERMISSIONS);
  const base = ROLE_PERMISSION_MATRIX[adminRole] ?? [];
  const merged = new Set<AdminPermission>(base);
  for (const perm of customPermissions) {
    if (validSet.has(perm)) {
      merged.add(perm as AdminPermission);
    }
  }
  return Array.from(merged);
};

export const hasAdminPermission = (
  granted: readonly string[],
  required: AdminPermission | readonly AdminPermission[],
): boolean => {
  const set = new Set(granted);
  if (typeof required === 'string') {
    return set.has(required);
  }
  return required.some((perm) => set.has(perm));
};
