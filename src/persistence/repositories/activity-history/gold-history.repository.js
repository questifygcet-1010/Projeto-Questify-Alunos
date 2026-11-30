// Consulta o histórico de Gold diretamente no ledger real do PostgreSQL.
// O ledger é a fonte oficial das movimentações da carteira.

async function findByUserId(userId) {
  const { goldLedgerRepository } = await import("../rewards/gold-ledger.repository.js");

  const movements = await goldLedgerRepository.findByUserId(userId, 100);

  return movements.map((movement) => {
    const amount = Number(movement.amount);
    const isDebit = movement.type === "DEBIT";

    return {
      id: movement.id,
      userId: Number(movement.user_id),
      description: movement.description ?? "Movimentação de Gold",
      type: movement.type,
      amount: isDebit ? -amount : amount,
      sourceEventId: movement.source_event_id,
      date: new Date(movement.created_at).toISOString(),
    };
  });
}

module.exports = {
  findByUserId,
};
