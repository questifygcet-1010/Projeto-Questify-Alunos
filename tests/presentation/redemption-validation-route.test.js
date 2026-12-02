import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRedemptionValidationRoute } from '../../src/presentation/http/redemption-validation-route.js';
import { UnauthenticatedError } from '../../src/shared/errors.js';

const REWARD_ID = 'b99f70c1-3ae5-4e16-b25b-8fc0485d1b94';

test('POST autenticado encaminha validação e devolve aprovação sem efetivação', async () => {
  let received;
  const route = createRedemptionValidationRoute({
    requireUser: async () => 12,
    service: {
      async validateRequest(...args) {
        received = args;
        return { approved: true, balance: 150 };
      },
    },
  });

  const result = await route.validate({ method: 'POST', headers: {}, rewardId: REWARD_ID });

  assert.equal(result.status, 200);
  assert.deepEqual(received, [12, REWARD_ID]);
  assert.deepEqual(result.body, { approved: true, balance: 150 });
});

test('rejeita autenticação antes de invocar o serviço', async () => {
  let called = false;
  const route = createRedemptionValidationRoute({
    requireUser: async () => { throw new UnauthenticatedError(); },
    service: { async validateRequest() { called = true; } },
  });

  const result = await route.validate({ method: 'POST', headers: {}, rewardId: REWARD_ID });

  assert.equal(result.status, 401);
  assert.equal(called, false);
});

test('rejeita origem não permitida sem invocar o serviço', async () => {
  let called = false;
  const route = createRedemptionValidationRoute({
    requireUser: async () => 12,
    service: { async validateRequest() { called = true; } },
  });

  const result = await route.validate({
    method: 'POST',
    headers: { origin: 'https://attacker.example', host: 'questify.example' },
    rewardId: REWARD_ID,
  });

  assert.equal(result.status, 403);
  assert.equal(called, false);
});
