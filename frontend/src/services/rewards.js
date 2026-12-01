import { apiGet, apiPost } from './http';

export async function getRewardCatalog() {
  const data = await apiGet('/api/v1/rewards');
  return data.rewards;
}

export function validateRewardRedemption(rewardId) {
  return apiPost(`/api/v1/rewards/${encodeURIComponent(rewardId)}/validate`, {});
}

export function redeemReward(rewardId, idempotencyKey) {
  return apiPost(
    `/api/v1/rewards/${encodeURIComponent(rewardId)}/redeem`,
    {},
    { headers: { 'Idempotency-Key': idempotencyKey } },
  );
}

export async function getWalletBalance() {
  const data = await apiGet('/api/v1/wallet');
  return data.balance;
}

export async function getWalletMovements() {
  const data = await apiGet('/api/v1/wallet/movements?limit=100');
  return data.movements;
}

export async function getPurchasesHistory() {
  const data = await apiGet('/api/v1/purchases-history');
  return data.purchases;
}
