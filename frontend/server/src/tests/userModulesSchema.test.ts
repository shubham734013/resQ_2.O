import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { familyProfileUpdateSchema } from '../schemas/userModules.js';

describe('family profile update schema', () => {
  it('requires guardian consent when a minor enables emergency sharing', () => {
    const invalidUpdate = familyProfileUpdateSchema.safeParse({
      age: 12,
      consentToShareInEmergency: true,
    });
    const validUpdate = familyProfileUpdateSchema.safeParse({
      age: 12,
      consentToShareInEmergency: true,
      guardianConsentConfirmed: true,
    });

    assert.equal(invalidUpdate.success, false);
    assert.equal(validUpdate.success, true);
  });
});
