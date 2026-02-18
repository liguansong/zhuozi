export type Transfer = {
  fromPlayerId: string;
  toPlayerId: string;
  amountCents: number;
};

/**
 * 贪心结算：每笔转账尽量让“付款方或收款方”其中一方结清，从而尽量减少转账次数。
 * 对 4 人场景非常直观且足够稳定。
 */
export function computeTransfersGreedy(balances: { playerId: string; balanceCents: number }[]): Transfer[] {
  const debtors = balances
    .filter((b) => b.balanceCents < 0)
    .map((b) => ({ playerId: b.playerId, owe: -b.balanceCents }))
    .sort((a, b) => b.owe - a.owe);

  const creditors = balances
    .filter((b) => b.balanceCents > 0)
    .map((b) => ({ playerId: b.playerId, due: b.balanceCents }))
    .sort((a, b) => b.due - a.due);

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const amt = Math.min(d.owe, c.due);
    if (amt > 0) {
      transfers.push({ fromPlayerId: d.playerId, toPlayerId: c.playerId, amountCents: amt });
    }
    d.owe -= amt;
    c.due -= amt;
    if (d.owe === 0) i += 1;
    if (c.due === 0) j += 1;
  }

  return transfers;
}

