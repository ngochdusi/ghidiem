/**
 * Greedy Debt Simplifier (Minimum Cash-Flow Settlement).
 * Minimizes the number of transfers between net debtors and net creditors.
 */

import { safeInt } from './validators.js';

export function computeSettlement(balances = []) {
  const debtors = [];
  const creditors = [];

  for (const item of balances) {
    const net = safeInt(item.totalScore, 0);
    if (net < 0) debtors.push({ playerId: item.playerId, name: item.name, amount: -net });
    else if (net > 0) creditors.push({ playerId: item.playerId, name: item.name, amount: net });
  }

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const transfers = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const pay = Math.min(d.amount, c.amount);

    if (pay > 0) {
      transfers.push({
        fromPlayerId: d.playerId,
        fromName: d.name,
        toPlayerId: c.playerId,
        toName: c.name,
        amount: pay,
      });
    }

    d.amount -= pay;
    c.amount -= pay;

    if (d.amount === 0) i++;
    if (c.amount === 0) j++;
  }

  const totalTransferred = transfers.reduce((acc, t) => acc + t.amount, 0);
  const totalPositive = balances.reduce((acc, b) => acc + Math.max(0, safeInt(b.totalScore, 0)), 0);
  const totalNegative = balances.reduce((acc, b) => acc + Math.max(0, -safeInt(b.totalScore, 0)), 0);

  return {
    transfers,
    totalTransferred,
    unbalancedDelta: totalPositive - totalNegative,
  };
}
