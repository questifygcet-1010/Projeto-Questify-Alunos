import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRedemptionService } from '../../../src/business/application/rewards/redemption.service.js';

const REWARD_ID = 'b99f70c1-3ae5-4e16-b25b-8fc0485d1b94';
const reward = {
  id: REWARD_ID,
  codigo: 'prazo-extra',
  nome: 'Prazo extra',
  custoGold: 100,
  ativa: true,
  estoque: 2,
};

function createHarness({
  rewardRecord = reward,
  balance = 150,
  finalBalance = 50,
  previous = null,
  stockAfterUpdate = 1,
} = {}) {
  const calls = [];
  const service = createRedemptionService({
    rewardsRepository: {
      async lockUser(...args) {
        calls.push(['lockUser', ...args]);
        return true;
      },
      async lockRewardForRedemption(...args) {
        calls.push(['lockRewardForRedemption', ...args]);
        return rewardRecord;
      },
      async decrementStock(...args) {
        calls.push(['decrementStock', ...args]);
        return stockAfterUpdate;
      },
    },
    goldLedgerRepository: {
      async findBalanceByUserId(...args) {
        calls.push(['findBalanceByUserId', ...args]);
        return calls.filter(([name]) => name === 'findBalanceByUserId').length === 1
          ? balance
          : finalBalance;
      },
      async createDebit(...args) {
        calls.push(['createDebit', ...args]);
        return { id: 33 };
      },
    },
    redemptionsRepository: {
      async findByIdempotencyKey(...args) {
        calls.push(['findByIdempotencyKey', ...args]);
        return previous;
      },
      async create(...args) {
        calls.push(['create', ...args]);
        return {
          id: 33,
          userId: 12,
          rewardId: REWARD_ID,
          pricePaid: 100,
          createdAt: new Date('2026-11-27T14:00:00.000Z'),
        };
      },
    },
    transaction: async (work) => work({ transaction: true }),
  });
  return { service, calls };
}

test('efetiva resgate debitando o preço atual e reduzindo estoque', async () => {
  const { service, calls } = createHarness();

  const result = await service.redeemReward(12, REWARD_ID, 'request-key-0001');

  assert.equal(result.pricePaid, reward.custoGold);
  assert.equal(result.estoque, 1);
  assert.equal(result.balance, 50);
  assert.equal(result.idempotent, false);
  assert.deepEqual(calls.map(([name]) => name), [
    'lockUser',
    'findByIdempotencyKey',
    'lockRewardForRedemption',
    'findBalanceByUserId',
    'decrementStock',
    'create',
    'createDebit',
    'findBalanceByUserId',
  ]);
  assert.deepEqual(calls.find(([name]) => name === 'createDebit')[1], {
    userId: 12,
    amount: 100,
    sourceEventId: 'reward-redemption:33',
    description: 'Resgate da recompensa: Prazo extra',
  });
});

test('rejeita Gold insuficiente antes de alterar estoque ou criar histórico', async () => {
  const { service, calls } = createHarness({ balance: 99 });

  await assert.rejects(service.redeemReward(12, REWARD_ID, 'request-key-0001'), {
    code: 'INSUFFICIENT_GOLD',
  });
  assert.equal(calls.some(([name]) => name === 'decrementStock'), false);
  assert.equal(calls.some(([name]) => name === 'create'), false);
  assert.equal(calls.some(([name]) => name === 'createDebit'), false);
});

test('rejeita recompensa inativa antes de consultar saldo ou gravar', async () => {
  const { service, calls } = createHarness({ rewardRecord: { ...reward, ativa: false } });

  await assert.rejects(service.redeemReward(12, REWARD_ID, 'request-key-0001'), {
    code: 'REWARD_UNAVAILABLE',
  });
  assert.equal(calls.some(([name]) => name === 'findBalanceByUserId'), false);
  assert.equal(calls.some(([name]) => name === 'decrementStock'), false);
  assert.equal(calls.some(([name]) => name === 'create'), false);
});

test('rejeita estoque indisponível antes de consultar saldo ou gravar', async () => {
  const { service, calls } = createHarness({ rewardRecord: { ...reward, estoque: 0 } });

  await assert.rejects(service.redeemReward(12, REWARD_ID, 'request-key-0001'), {
    code: 'REWARD_UNAVAILABLE',
  });
  assert.equal(calls.some(([name]) => name === 'findBalanceByUserId'), false);
  assert.equal(calls.some(([name]) => name === 'decrementStock'), false);
  assert.equal(calls.some(([name]) => name === 'createDebit'), false);
});

test('revalida o estado atual e rejeita alteração ocorrida depois da validação', async () => {
  const { service, calls } = createHarness({ rewardRecord: { ...reward, estoque: 0 } });

  await assert.rejects(service.redeemReward(12, REWARD_ID, 'request-key-0001'), {
    code: 'REWARD_UNAVAILABLE',
  });
  assert.equal(calls.some(([name]) => name === 'createDebit'), false);
});

test('retorna o resgate anterior sem debitar ou baixar estoque novamente', async () => {
  const previous = {
    id: 33,
    userId: 12,
    rewardId: REWARD_ID,
    pricePaid: 100,
  };
  const { service, calls } = createHarness({ previous, rewardRecord: null });

  const result = await service.redeemReward(12, REWARD_ID, 'request-key-0001');

  assert.deepEqual(result, { ...previous, balance: 150, idempotent: true });
  assert.equal(calls.some(([name]) => name === 'lockRewardForRedemption'), false);
  assert.equal(calls.some(([name]) => name === 'decrementStock'), false);
  assert.equal(calls.some(([name]) => name === 'createDebit'), false);
});

test('não permite reutilizar a mesma chave para outra recompensa', async () => {
  const previous = { id: 33, rewardId: '742718c5-e989-46f2-a761-b47b8cab1a06' };
  const { service, calls } = createHarness({ previous });

  await assert.rejects(service.redeemReward(12, REWARD_ID, 'request-key-0001'), {
    code: 'IDEMPOTENCY_KEY_REUSED',
  });
  assert.equal(calls.some(([name]) => name === 'createDebit'), false);
});

test('rejeita tentativa de débito sem chave de idempotência válida', async () => {
  const { service, calls } = createHarness();

  await assert.rejects(service.redeemReward(12, REWARD_ID, 'short'), {
    code: 'VALIDATION_ERROR',
  });
  assert.equal(calls.length, 0);
});
