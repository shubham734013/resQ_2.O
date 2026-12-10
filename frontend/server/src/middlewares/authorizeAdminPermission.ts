import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { AuthenticatedRequest } from '../types/auth.js';
import { UserModel } from '../models/User.js';
import {
  ADMIN_PROFILE_ROLES,
  hasAdminPermission,
  resolveAdminPermissions,
  type AdminPermission,
  type AdminProfileRole,
} from '../constants/adminRbac.js';

export interface AdminContext {
  adminRole: AdminProfileRole;
  permissions: AdminPermission[];
  assignedRegions: string[];
  mfaEnabled: boolean;
}

export interface AdminAuthorizedRequest extends AuthenticatedRequest {
  adminContext?: AdminContext;
}

/**
 * Enforces least-privilege administrative permissions on `/api/v1/admin/*` routes.
 * Preserves compatibility with legacy `ADMIN` accounts (defaulting to `SUPER_ADMIN`
 * unless an explicit `adminProfile.adminRole` is configured).
 */
export const authorizeAdminPermission = (required: AdminPermission | readonly AdminPermission[]) =>
  (async (request: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const req = request as AdminAuthorizedRequest;
      if (!req.auth || req.auth.role !== 'ADMIN') {
        res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Administrative privileges are required.' },
        });
        return;
      }

      if (!req.adminContext) {
        const admin = await UserModel.findById(req.auth.id)
          .select('role accountStatus adminProfile mfaEnabled')
          .lean()
          .exec();

        if (!admin || admin.role !== 'ADMIN' || admin.accountStatus !== 'ACTIVE') {
          res.status(403).json({
            success: false,
            error: { code: 'FORBIDDEN', message: 'Active administrative account required.' },
          });
          return;
        }

        const storedRole: unknown = admin.adminProfile?.adminRole;
        const adminRole: AdminProfileRole | undefined =
          storedRole === undefined || storedRole === null
            ? 'SUPER_ADMIN'
            : ADMIN_PROFILE_ROLES.includes(storedRole as AdminProfileRole)
              ? (storedRole as AdminProfileRole)
              : undefined;
        if (!adminRole) {
          res.status(403).json({
            success: false,
            error: { code: 'INVALID_ADMIN_PROFILE', message: 'This administrator profile is not configured correctly.' },
          });
          return;
        }
        const permissions = resolveAdminPermissions(adminRole, admin.adminProfile?.permissions ?? []);
        req.adminContext = {
          adminRole,
          permissions,
          assignedRegions: admin.adminProfile?.assignedRegions ?? [],
          mfaEnabled: Boolean(admin.mfaEnabled),
        };
      }

      if (!hasAdminPermission(req.adminContext.permissions, required)) {
        res.status(403).json({
          success: false,
          error: {
            code: 'INSUFFICIENT_ADMIN_PERMISSION',
            message: 'You do not have permission to perform this administrative action.',
          },
        });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  }) satisfies RequestHandler;
