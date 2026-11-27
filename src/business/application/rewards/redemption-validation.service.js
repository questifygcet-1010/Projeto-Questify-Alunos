import { UnauthenticatedError, ValidationError } from '../../../shared/errors.js';
import { withTransaction as defaultWithTransaction } from '../../../persistence/postgres/transaction.js';
import { goldLedgerRepository as defaultGoldLedgerRepository } from '../../../persistence/repositories/rewards/gold-ledger.repository.js';
import { redemptionValidationRepository as defaultRepository } from '../../../persistence/repositories/rewards/redemption-validation.repository.js';
import {
  assertRewardAvailable,
  assertSufficientGold,
  parseRewardId,
  REDEMPTION_MESSAGES,
} from '../../domain/rewards/redemption-policy.js';

export function createRedemptionValidationService({
  repository = defaultRepository,
  goldLedgerRepository = defaultGoldLedgerRepository,
  transaction = defaultWithTransaction,
} = {}) {
  return {
    async validateRequest(userId, rawRewardId) {
      if (!Number.isSafeInteger(userId) || userId <= 0) throw new UnauthenticatedError();

      const rewardId = parseRewardId(rawRewardId);
      if (!rewardId) {
        throw new ValidationError({ rewardId: REDEMPTION_MESSAGES.REWARD_ID_INVALID });
      }

      return transaction(async (tx) => {
        if (!(await repository.lockUser(userId, tx))) throw new UnauthenticatedError();
        const reward = await repository.findRewardForValidation(rewardId, tx);
        assertRewardAvailable(reward);

        const balance = await goldLedgerRepository.findBalanceByUserId(userId, tx);
        assertSufficientGold(balance, reward.custoGold);

        return {
          approved: true,
          userId,
          reward: {
            id: reward.id,
            codigo: reward.codigo,
            nome: reward.nome,
            custoGold: reward.custoGold,
            estoque: reward.estoque,
          },
          balance,
        };
      });
    },
  };
}

export const redemptionValidationService = createRedemptionValidationService();
