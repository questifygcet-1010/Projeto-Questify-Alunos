import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRewardsCatalogRoute } from '../../src/presentation/http/rewards-catalog-route.js';

test('GET retorna o catálogo de recompensas', async () => {
  const rewards = [{ id: 'reward-1', nome: 'XP em dobro', estoque: 4 }];
  const route = createRewardsCatalogRoute({ listCatalog: async () => rewards });

  const result = await route.list({ method: 'GET' });

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { rewards });
});

test('métodos diferentes de GET não consultam o catálogo', async () => {
  const route = createRewardsCatalogRoute({
    listCatalog: async () => { throw new Error('não deveria consultar'); },
  });

  const result = await route.list({ method: 'POST' });

  assert.equal(result.status, 405);
  assert.equal(result.headers.Allow, 'GET');
});
