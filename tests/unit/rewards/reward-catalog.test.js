import { test } from 'node:test';
import assert from 'node:assert/strict';

import { REWARD_CATALOG } from '../../../src/business/domain/rewards/reward-catalog.js';
import { Categoria, TipoBeneficio } from '../../../src/business/domain/rewards/reward-types.js';

test('catálogo possui códigos únicos e configurações válidas', () => {
  const codigos = REWARD_CATALOG.map((reward) => reward.codigo);

  assert.equal(new Set(codigos).size, codigos.length);

  for (const reward of REWARD_CATALOG) {
    assert.ok(Number.isSafeInteger(reward.custoGold));
    assert.ok(reward.custoGold > 0);
    assert.ok(Object.values(Categoria).includes(reward.categoria));
    assert.ok(Object.values(TipoBeneficio).includes(reward.tipoBeneficio));

    if (reward.limiteSemanal != null) {
      assert.ok(Number.isSafeInteger(reward.limiteSemanal));
      assert.ok(reward.limiteSemanal > 0);
    }
  }
});

test('dia de folga possui preço, categoria e limite corretos', () => {
  const reward = REWARD_CATALOG.find(
    (item) => item.codigo === 'dia-de-folga'
  );

  assert.ok(reward);
  assert.equal(reward.custoGold, 500);
  assert.equal(reward.categoria, Categoria.DESCANSO);
  assert.equal(reward.tipoBeneficio, TipoBeneficio.DIA_DE_FOLGA);
  assert.equal(reward.limiteSemanal, 1);
});

test('hora livre possui preço, categoria e limite corretos', () => {
  const reward = REWARD_CATALOG.find(
    (item) => item.codigo === 'hora-livre'
  );

  assert.ok(reward);
  assert.equal(reward.custoGold, 350);
  assert.equal(reward.categoria, Categoria.DESCANSO);
  assert.equal(reward.tipoBeneficio, TipoBeneficio.HORA_LIVRE);
  assert.equal(reward.limiteSemanal, 1);
});
