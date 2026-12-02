import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GOLD_FROM_XP_PERCENT,
  GOLD_FROM_XP_RATE,
  xpToGold,
} from '../../../src/business/domain/rewards/xp-to-gold-policy.js';

test('converte 70% do XP em Gold arredondando para baixo', () => {
  assert.equal(GOLD_FROM_XP_PERCENT, 70);
  assert.equal(GOLD_FROM_XP_RATE, 0.7);
  assert.equal(xpToGold(7), 4);
  assert.equal(xpToGold(10), 7);
  assert.equal(xpToGold(100), 70);
  assert.equal(xpToGold(150), 105);
});

test('não gera Gold para XP inválido ou menor que 1 Gold', () => {
  assert.equal(xpToGold(0), 0);
  assert.equal(xpToGold(-5), 0);
  assert.equal(xpToGold(1), 0);
  assert.equal(xpToGold(1.5), 0);
  assert.equal(xpToGold('10'), 0);
  assert.equal(xpToGold(undefined), 0);
});
