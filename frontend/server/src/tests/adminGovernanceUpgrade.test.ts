import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { connectTestDatabase } from '../config/testDatabase.js';
import { env } from '../config/env.js';
import { app } from '../app.js';
import { UserModel } from '../models/User.js';
import { PlatformSettingsModel } from '../models/PlatformSettings.js';
import { FeatureFlagModel } from '../models/FeatureFlag.js';
import { ServiceZoneModel } from '../models/ServiceZone.js';
import { AuditLogModel } from '../models/AuditLog.js';
import { AuthSessionModel } from '../models/AuthSession.js';
import {
  createAdminAccount,
  updateAdminAccount,
  updatePlatformSettings,
  upsertFeatureFlag,
  createServiceZone,
  listOperationalIncidents,
  listVerificationQueue,
  listNotificationDeliveries,
  sendAdminBroadcast,
  getSystemHealthAndIntegrations,
  getOperationalForecasting,
  type GovernanceActor,
} from '../services/adminGovernanceService.js';
import { resolveAdminPermissions } from '../constants/adminRbac.js';
import { login } from '../services/authService.js';
import { AppError } from '../utils/AppError.js';

describe('Admin Governance, Central Operations & RBAC Upgrade', () => {
  let superAdminActor: GovernanceActor;
  let dispatcherActor: GovernanceActor;
  let adminToken: string;
  let userToken: string;

  before(async () => {
    await connectTestDatabase();
    const passHash = await bcrypt.hash('GovTestPass123!', 10);
    const ts = Date.now();

    const user = await UserModel.create({
      name: 'Gov Test Citizen',
      email: `gov-user-${ts}@test.com`,
      phone: `951${String(ts).slice(-7)}`,
      passwordHash: passHash,
      accountStatus: 'ACTIVE',
      role: 'USER',
    });

    const superAdmin = await UserModel.create({
      name: 'Super Admin Test',
      email: `gov-super-${ts}@test.com`,
      phone: `952${String(ts).slice(-7)}`,
      passwordHash: passHash,
      accountStatus: 'ACTIVE',
      role: 'ADMIN',
      adminProfile: {
        adminRole: 'SUPER_ADMIN',
        permissions: resolveAdminPermissions('SUPER_ADMIN'),
        assignedRegions: [],
      },
    });

    superAdminActor = {
      id: String(superAdmin._id),
      role: 'ADMIN',
      adminRole: 'SUPER_ADMIN',
      permissions: resolveAdminPermissions('SUPER_ADMIN'),
      assignedRegions: [],
    };

    dispatcherActor = {
      id: String(superAdmin._id),
      role: 'ADMIN',
      adminRole: 'DISPATCHER',
      permissions: resolveAdminPermissions('DISPATCHER'),
      assignedRegions: [],
    };

    userToken = (await login({ email: user.email, password: 'GovTestPass123!' })).accessToken;
    // Direct admin token via UserModel update if needed, or login if RESQ_ADMIN_EMAIL matches
    await AuthSessionModel.create({
      accountId: String(superAdmin._id),
      role: 'ADMIN',
      tokenId: 'test-gov-session',
      tokenHash: `test-hash-${ts}`,
      expiresAt: new Date(Date.now() + 900_000),
    });
    const jwt = await import('jsonwebtoken');
    adminToken = jwt.default.sign(
      {
        sub: String(superAdmin._id),
        email: superAdmin.email,
        name: superAdmin.name,
        role: 'ADMIN',
        accountStatus: 'ACTIVE',
        type: 'access',
        sid: 'test-gov-session',
      },
      env.JWT_SECRET,
      { expiresIn: '15m' },
    );
  });

  beforeEach(async () => {
    await Promise.all([
      PlatformSettingsModel.deleteMany({ key: 'GLOBAL' }).exec(),
      FeatureFlagModel.deleteMany({ key: /^test_flag_/ }).exec(),
      ServiceZoneModel.deleteMany({ code: /^TST-/ }).exec(),
    ]);
  });

  after(async () => {
    await mongoose.disconnect();
  });

  it('enforces Super Admin authority and protects the last active SUPER_ADMIN', async () => {
    await assert.rejects(
      () =>
        createAdminAccount(dispatcherActor, {
          name: 'Unauthorized Admin',
          email: `unauth-adm-${Date.now()}@test.com`,
          password: 'StrongPassword123!',
          adminRole: 'ANALYST',
        }),
      (err: unknown) => err instanceof AppError && err.code === 'INSUFFICIENT_ADMIN_PERMISSION',
    );

    const created = await createAdminAccount(superAdminActor, {
      name: 'Ops Dispatcher',
      email: `ops-disp-${Date.now()}@test.com`,
      password: 'StrongPassword123!',
      adminRole: 'DISPATCHER',
      assignedRegions: ['Jaipur'],
    });
    assert.equal(created.adminProfile.adminRole, 'DISPATCHER');

    const superCount = await UserModel.countDocuments({
      role: 'ADMIN',
      accountStatus: 'ACTIVE',
      $or: [
        { 'adminProfile.adminRole': 'SUPER_ADMIN' },
        { 'adminProfile.adminRole': { $exists: false } },
      ],
    }).exec();

    if (superCount === 1) {
      await assert.rejects(
        () => updateAdminAccount(superAdminActor, superAdminActor.id, { accountStatus: 'SUSPENDED' }),
        (err: unknown) => err instanceof AppError && err.code === 'LAST_SUPER_ADMIN_PROTECTED',
      );
    }
  });

  it('persists versioned PlatformSettings, FeatureFlags, and GeoJSON ServiceZones with audit logs', async () => {
    const settings = await updatePlatformSettings(
      superAdminActor,
      {
        dispatchOfferExpirySeconds: 60,
        dispatchMaxRetries: 4,
      },
      'Operational tuning',
    );
    assert.equal(settings.dispatchOfferExpirySeconds, 60);
    assert.ok(settings.version >= 2);

    const flag = await upsertFeatureFlag(superAdminActor, {
      key: `test_flag_${Date.now()}`,
      name: 'Test Flag',
      enabled: true,
      scope: 'GLOBAL',
      environment: 'ALL',
      reason: 'Unit test',
    });
    assert.equal(flag.enabled, true);

    const zone = await createServiceZone(superAdminActor, {
      name: 'Test Jaipur Central',
      code: `TST-${Date.now()}`,
      city: 'Jaipur',
      zoneType: 'CITY',
      coordinates: [[[75.75, 26.85], [75.85, 26.85], [75.85, 26.95], [75.75, 26.95], [75.75, 26.85]]],
    });
    assert.equal(zone.isActive, true);
  });

  it('aggregates incidents, verification queue, notification broadcasts, system health, and forecasting', async () => {
    const [incidents, queue, health, forecast] = await Promise.all([
      listOperationalIncidents(),
      listVerificationQueue(),
      getSystemHealthAndIntegrations(),
      getOperationalForecasting(),
    ]);
    assert.ok(Array.isArray(incidents.driverIncidents));
    assert.ok(Array.isArray(queue.hospitals));
    assert.ok(Array.isArray(health.services));
    assert.ok(health.services.some((s) => s.key === 'mongodb' && s.status === 'OPERATIONAL'));
    assert.ok(typeof forecast.advisoryNotice === 'string');

    const broadcast = await sendAdminBroadcast(superAdminActor, {
      audience: 'DRIVERS',
      title: 'Test Alert',
      message: 'Simulated drill notice for QA verification.',
    });
    assert.equal(broadcast.audience, 'DRIVERS');

    const deliveries = await listNotificationDeliveries();
    assert.ok(deliveries.broadcasts.length >= 1);
    const auditHit = await AuditLogModel.exists({ entityType: 'NOTIFICATION_BROADCAST', action: 'NOTIFICATION_BROADCAST_SENT' }).exec();
    assert.ok(auditHit);
  });

  it('enforces ADMIN role authorization on new governance HTTP routes', async () => {
    const server: Server = app.listen(0);
    const { port } = server.address() as AddressInfo;
    try {
      const forbidden = await fetch(`http://127.0.0.1:${port}/api/v1/admin/incidents`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      assert.equal(forbidden.status, 403);

      const allowed = await fetch(`http://127.0.0.1:${port}/api/v1/admin/system-health`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(allowed.status, 200);
    } finally {
      server.close();
    }
  });
});
