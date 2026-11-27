import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRedemptionRoute } from '../../src/presentation/http/redemption-route.js';
import { UnauthenticatedError } from '../../src/shared/errors.js';

const REWARD_ID = 'b99f70c1-3ae5-4e16-b25b-8fc0485d1b94';

test('POST autenticado efetiva resgate usando Idempotency-Key', async () => {
  let received;
  const route = createRedemptionRoute({
    requireUser: async () => 12,
    service: {
      async redeemReward(...args) {
        received = args;
        return { id: 33, idempotent: false };
      },
    },
  });

  const result = await route.redeem({
    method: 'POST',
    headers: { 'idempotency-key': 'request-key-0001' },
    rewardId: REWARD_ID,
  });

  assert.equal(result.status, 201);
  assert.deepEqual(received, [12, REWARD_ID, 'request-key-0001']);
});

test('retentativa idempotente retorna o resgate anterior sem nova criação', async () => {
  const route = createRedemptionRoute({
    requireUser: async () => 12,
    service: { async redeemReward() { return { id: 33, idempotent: true }; } },
  });

  const result = await route.redeem({
    method: 'POST',
    headers: { 'Idempotency-Key': 'request-key-0001' },
    rewardId: REWARD_ID,
  });

  assert.equal(result.status, 200);
});

test('retorna 401 antes de chamar o serviço para usuário não autenticado', async () => {
  let called = false;
  const route = createRedemptionRoute({
    requireUser: async () => { throw new UnauthenticatedError(); },
    service: { async redeemReward() { called = true; } },
  });

  const result = await route.redeem({ method: 'POST', headers: {}, rewardId: REWARD_ID });

  assert.equal(result.status, 401);
  assert.equal(called, false);
});

test('rejeita método diferente de POST', async () => {
  const route = createRedemptionRoute({ requireUser: async () => 12 });

  const result = await route.redeem({ method: 'GET', headers: {}, rewardId: REWARD_ID });

  assert.equal(result.status, 405);
  assert.equal(result.headers.Allow, 'POST');
});
