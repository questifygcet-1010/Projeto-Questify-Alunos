import { getPool } from '../../postgres/pool.js';

export const redemptionValidationRepository = {
  async lockUser(userId, tx) {
    const rows = await tx.unsafe(
      'SELECT id FROM public.users WHERE id = $1 FOR UPDATE',
      [userId],
    );
    return rows.length > 0;
  },

  async lockRewardForRedemption(rewardId, tx) {
    const rows = await tx.unsafe(
      `SELECT id, codigo, nome, custo_gold, ativa, estoque
         FROM public.rewards
        WHERE id = $1
        FOR UPDATE`,
      [rewardId],
    );
    if (!rows[0]) return null;

    return {
      id: rows[0].id,
      codigo: rows[0].codigo,
      nome: rows[0].nome,
      custoGold: Number(rows[0].custo_gold),
      ativa: rows[0].ativa,
      estoque: Number(rows[0].estoque),
    };
  },

  async decrementStock(rewardId, tx) {
    const rows = await tx.unsafe(
      `UPDATE public.rewards
          SET estoque = estoque - 1
        WHERE id = $1 AND ativa IS TRUE AND estoque > 0
        RETURNING estoque`,
      [rewardId],
    );
    return rows[0] ? Number(rows[0].estoque) : null;
  },

  async findRewardForValidation(rewardId, tx = getPool()) {
    const rows = await tx.unsafe(
      `SELECT id, codigo, nome, custo_gold, ativa, estoque
         FROM public.rewards
        WHERE id = $1
        FOR UPDATE`,
      [rewardId],
    );
    if (!rows[0]) return null;

    return {
      id: rows[0].id,
      codigo: rows[0].codigo,
      nome: rows[0].nome,
      custoGold: Number(rows[0].custo_gold),
      ativa: rows[0].ativa,
      estoque: Number(rows[0].estoque),
    };
  },

};
