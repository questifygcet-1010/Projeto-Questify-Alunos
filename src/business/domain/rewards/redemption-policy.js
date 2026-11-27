import { ConflictError, NotFoundError } from '../../../shared/errors.js';

export const REDEMPTION_MESSAGES = Object.freeze({
  REWARD_ID_INVALID: 'Informe uma recompensa válida.',
  REWARD_NOT_FOUND: 'Recompensa não encontrada.',
  REWARD_UNAVAILABLE: 'Esta recompensa está inativa ou sem estoque.',
  INSUFFICIENT_GOLD: 'Gold insuficiente para resgatar esta recompensa.',
  IDEMPOTENCY_KEY_INVALID: 'Informe uma chave de idempotência válida.',
  IDEMPOTENCY_KEY_REUSED: 'Esta chave de idempotência já foi usada em outro resgate.',
});

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseRewardId(raw) {
  return typeof raw === 'string' && UUID_PATTERN.test(raw.trim()) ? raw.trim() : null;
}

export function parseIdempotencyKey(raw) {
  if (typeof raw !== 'string') return null;
  const key = raw.trim();
  return key.length >= 8 && key.length <= 128 ? key : null;
}

export function assertRewardAvailable(reward) {
  if (!reward) {
    throw new NotFoundError('REWARD_NOT_FOUND', REDEMPTION_MESSAGES.REWARD_NOT_FOUND);
  }
  if (reward.ativa !== true || !Number.isSafeInteger(reward.estoque) || reward.estoque <= 0) {
    throw new ConflictError('REWARD_UNAVAILABLE', REDEMPTION_MESSAGES.REWARD_UNAVAILABLE);
  }
}

export function assertSufficientGold(balance, price) {
  if (!Number.isSafeInteger(balance) || !Number.isSafeInteger(price) || price <= 0 || balance < price) {
    throw new ConflictError('INSUFFICIENT_GOLD', REDEMPTION_MESSAGES.INSUFFICIENT_GOLD);
  }
}
