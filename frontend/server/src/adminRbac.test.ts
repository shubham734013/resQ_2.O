import test from 'node:test';
import assert from 'node:assert/strict';
import { hasAdminPermission, resolveAdminPermissions } from './constants/adminRbac.js';

test('dispatcher permissions allow intervention but not closing emergencies', () => {
  const permissions = resolveAdminPermissions('DISPATCHER');
  assert.equal(hasAdminPermission(permissions, 'emergencies:intervene'), true);
  assert.equal(hasAdminPermission(permissions, 'dispatch:write'), true);
  assert.equal(hasAdminPermission(permissions, 'emergencies:close'), false);
});

test('role boundaries reject invalid permission grants and keep emergency closure privileged', () => {
  const operations = resolveAdminPermissions('OPERATIONS_ADMIN', ['not-a-permission']);
  const security = resolveAdminPermissions('SECURITY_ADMIN');
  assert.equal(operations.includes('emergencies:close'), true);
  assert.deepEqual(operations, resolveAdminPermissions('OPERATIONS_ADMIN'));
  assert.equal(hasAdminPermission(security, 'emergencies:close'), false);
});
