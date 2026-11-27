import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getPool } from '../../../src/persistence/postgres/pool.js';
import { withTransaction } from '../../../src/persistence/postgres/transaction.js';
import { goldLedgerRepository } from '../../../src/persistence/repositories/rewards/gold-ledger.repository.js';
import { redemptionsRepository } from '../../../src/persistence/repositories/rewards/redemptions.repository.js';
import { redemptionValidationRepository } from '../../../src/persistence/repositories/rewards/redemption-validation.repository.js';
import { createRedemptionService } from '../../../src/business/application/rewards/redemption.service.js';

const databaseUrl = process.env.REWARDS_TEST_DATABASE_URL;
if (databaseUrl) {
  process.env.SUPABASE_DB_URL = databaseUrl;
  process.env.DATABASE_URL = databaseUrl;
}

async function createFixture({ stock = 2, price = 100, userCount = 1, balance = 500 } = {}) {
  const suffix = randomUUID();
  const users = [];
  let reward;

  await withTransaction(async (tx) => {
    for (let index = 0; index < userCount; index += 1) {
      const rows = await tx.unsafe(
        `INSERT INTO public.users (name, email, password_hash)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [`Resgate ${index}`, `resgate-${suffix}-${index}@example.test`, 'test-only-password-hash'],
      );
      const user = { id: Number(rows[0].id) };
      users.push(user);
      if (balance > 0) {
        await goldLedgerRepository.createCredit({
          userId: user.id,
          amount: balance,
          sourceEventId: `fixture:${suffix}:${index}`,
          description: 'Crédito para teste de integração',
        }, tx);
      }
    }

    const rewardRows = await tx.unsafe(
      `INSERT INTO public.rewards
         (codigo, nome, descricao, custo_gold, categoria, tipo_beneficio,
          limite_semanal, ativa, estoque)
       VALUES ($1, $2, $3, $4, 'teste', 'teste', NULL, TRUE, $5)
       RETURNING id, codigo, nome, custo_gold, ativa, estoque`,
      [`resgate-${suffix}`, 'Recompensa de teste', 'Fixture de integração', price, stock],
    );
    reward = {
      id: rewardRows[0].id,
      codigo: rewardRows[0].codigo,
      nome: rewardRows[0].nome,
      custoGold: Number(rewardRows[0].custo_gold),
      ativa: rewardRows[0].ativa,
      estoque: Number(rewardRows[0].estoque),
    };
  });

  return {
    users,
    reward,
    service: createRedemptionService({
      rewardsRepository: redemptionValidationRepository,
      goldLedgerRepository,
      redemptionsRepository,
      transaction: withTransaction,
    }),
    async readState() {
      const rows = await getPool().unsafe(
        `SELECT u.id,
                COALESCE(SUM(CASE WHEN l.type = 'CREDIT' THEN l.amount ELSE -l.amount END), 0) AS balance,
                r.estoque,
                (SELECT COUNT(*) FROM public.redemptions d
                  WHERE d.user_id = u.id AND d.reward_id = $2) AS redemption_count
           FROM public.users u
           JOIN public.rewards r ON r.id = $2
           LEFT JOIN public.gold_ledger l ON l.user_id = u.id
          WHERE u.id = ANY($1::bigint[])
          GROUP BY u.id, r.estoque
          ORDER BY u.id`,
        [users.map(({ id }) => id), reward.id],
      );
      return rows.map((row) => ({
        userId: Number(row.id),
        balance: Number(row.balance),
        stock: Number(row.estoque),
        redemptionCount: Number(row.redemption_count),
      }));
    },
    async cleanup() {
      await withTransaction(async (tx) => {
        const ids = users.map(({ id }) => id);
        await tx.unsafe('DELETE FROM public.redemptions WHERE user_id = ANY($1::bigint[])', [ids]);
        await tx.unsafe('DELETE FROM public.gold_ledger WHERE user_id = ANY($1::bigint[])', [ids]);
        await tx.unsafe('DELETE FROM public.rewards WHERE id = $1', [reward.id]);
        await tx.unsafe('DELETE FROM public.users WHERE id = ANY($1::bigint[])', [ids]);
      });
    },
  };
}

test('resgate transacional no PostgreSQL', {
  skip: !databaseUrl && 'Configure REWARDS_TEST_DATABASE_URL após aplicar as migrations 004, 005, 006 e 007.',
}, async (t) => {
  t.after(async () => getPool().end());

  await t.test('debita preço atual, baixa uma unidade e grava preço e data', async () => {
    const fixture = await createFixture({ price: 125 });
    try {
      const result = await fixture.service.redeemReward(
        fixture.users[0].id,
        fixture.reward.id,
        `success-${randomUUID()}`,
      );
      const [state] = await fixture.readState();

      assert.equal(result.pricePaid, 125);
      assert.ok(result.createdAt instanceof Date);
      assert.equal(state.balance, 375);
      assert.equal(state.stock, 1);
      assert.equal(state.redemptionCount, 1);
    } finally {
      await fixture.cleanup();
    }
  });

  await t.test('reverte estoque e histórico se falhar ao gravar o débito', async () => {
    const fixture = await createFixture();
    const initial = await fixture.readState();
    const failingService = createRedemptionService({
      rewardsRepository: redemptionValidationRepository,
      redemptionsRepository,
      transaction: withTransaction,
      goldLedgerRepository: {
        ...goldLedgerRepository,
        async createDebit(args, tx) {
          await goldLedgerRepository.createDebit(args, tx);
          throw new Error('Falha simulada ao gravar o débito.');
        },
      },
    });

    try {
      await assert.rejects(
        failingService.redeemReward(
          fixture.users[0].id,
          fixture.reward.id,
          `rollback-${randomUUID()}`,
        ),
        /Falha simulada/,
      );
      assert.deepEqual(await fixture.readState(), initial);
    } finally {
      await fixture.cleanup();
    }
  });

  await t.test('somente um aluno consome a última unidade', async () => {
    const fixture = await createFixture({ stock: 1, userCount: 2 });
    try {
      const results = await Promise.allSettled(fixture.users.map((user) =>
        fixture.service.redeemReward(user.id, fixture.reward.id, `race-${user.id}-${randomUUID()}`),
      ));
      const state = await fixture.readState();
      const successes = results.filter((result) => result.status === 'fulfilled');
      const failures = results.filter((result) => result.status === 'rejected');

      assert.equal(successes.length, 1);
      assert.equal(failures.length, 1);
      assert.equal(failures[0].reason.code, 'REWARD_UNAVAILABLE');
      assert.equal(state.filter(({ balance }) => balance === 400).length, 1);
      assert.equal(state.filter(({ balance }) => balance === 500).length, 1);
      assert.equal(state[0].stock, 0);
      assert.equal(state.reduce((sum, item) => sum + item.redemptionCount, 0), 1);
    } finally {
      await fixture.cleanup();
    }
  });

  await t.test('duas requisições com a mesma chave só debitam uma vez', async () => {
    const fixture = await createFixture();
    try {
      const userId = fixture.users[0].id;
      const key = `duplicate-${randomUUID()}`;
      const results = await Promise.all([
        fixture.service.redeemReward(userId, fixture.reward.id, key),
        fixture.service.redeemReward(userId, fixture.reward.id, key),
      ]);
      const [state] = await fixture.readState();

      assert.equal(results.filter(({ idempotent }) => !idempotent).length, 1);
      assert.equal(results.filter(({ idempotent }) => idempotent).length, 1);
      assert.equal(state.balance, 400);
      assert.equal(state.stock, 1);
      assert.equal(state.redemptionCount, 1);
    } finally {
      await fixture.cleanup();
    }
  });

  await t.test('revalida recompensa desativada, estoque zerado e saldo após validação inicial', async () => {
    const fixture = await createFixture({ stock: 1 });
    const userId = fixture.users[0].id;
    try {
      await getPool().unsafe('UPDATE public.rewards SET ativa = FALSE WHERE id = $1', [fixture.reward.id]);
      await assert.rejects(
        fixture.service.redeemReward(userId, fixture.reward.id, `inactive-${randomUUID()}`),
        { code: 'REWARD_UNAVAILABLE' },
      );

      await getPool().unsafe(
        'UPDATE public.rewards SET ativa = TRUE, estoque = 0 WHERE id = $1',
        [fixture.reward.id],
      );
      await assert.rejects(
        fixture.service.redeemReward(userId, fixture.reward.id, `stock-${randomUUID()}`),
        { code: 'REWARD_UNAVAILABLE' },
      );

      await getPool().unsafe(
        `INSERT INTO public.gold_ledger (user_id, type, amount, source_event_id, description)
         VALUES ($1, 'DEBIT', 450, $2, 'Débito de fixture')`,
        [userId, `fixture-debit:${randomUUID()}`],
      );
      await getPool().unsafe('UPDATE public.rewards SET estoque = 1 WHERE id = $1', [fixture.reward.id]);
      const before = await fixture.readState();
      await assert.rejects(
        fixture.service.redeemReward(userId, fixture.reward.id, `balance-${randomUUID()}`),
        { code: 'INSUFFICIENT_GOLD' },
      );
      assert.deepEqual(await fixture.readState(), before);
    } finally {
      await fixture.cleanup();
    }
  });
});
