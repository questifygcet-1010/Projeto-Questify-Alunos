'use strict';
let routePromise;
function getRoute() {
  routePromise ??= import('../../src/presentation/http/purchases-history-route.js')
    .then((module) => module.createPurchasesHistoryRoute())
    .catch((error) => { routePromise = undefined; throw error; });
  return routePromise;
}
function send(res, result) {
  const payload = JSON.stringify(result.body);
  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Length', Buffer.byteLength(payload));
  return res.end(payload);
}
exports.purchasesHistory = async (req, res) => {
  try {
    const route = await getRoute();
    return send(res, await route.getHistory({ method: req.method, headers: req.headers }));
  } catch (error) {
    console.error('Purchases history adapter failed:', error);
    return send(res, { status: 500, body: { code: 'INTERNAL_ERROR', message: 'Erro interno do servidor.' } });
  }
};
