import { requireUser as defaultRequireUser } from '../../security/require-user.js';
import { redemptionsRepository as defaultRepository } from '../../persistence/repositories/rewards/redemptions.repository.js';

export function createPurchasesHistoryRoute({ requireUser = defaultRequireUser, repository = defaultRepository } = {}) {
  async function getHistory({ method, headers } = {}) {
    if (method !== 'GET') return { status: 405, body: { code: 'METHOD_NOT_ALLOWED' } };
    try {
      const userId = await requireUser(headers);
      return { status: 200, body: { purchases: await repository.findByUserId(userId, 100) } };
    } catch (error) {
      if (error?.code === 'UNAUTHENTICATED') return { status: 401, body: { code: error.code, message: error.message } };
      console.error('Purchases history request failed:', error);
      return { status: 500, body: { code: 'INTERNAL_ERROR', message: 'Erro interno do servidor.' } };
    }
  }
  return { getHistory };
}
