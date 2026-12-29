/**
 * Pure JS calculator for special in-round events (chặt heo, tới trắng, cóng, thối, đền bài).
 * Every valid event strictly satisfies zero-sum (sum === 0) and rejects self-transfers.
 */

import { safeInt } from './validators.js';

export function applySpecialEvents({
  activePlayerIds = [],
  baseScores = {},
  events = [],
}) {
  const finalScores = {};
  for (const id of activePlayerIds) {
    finalScores[id] = safeInt(baseScores[id], 0);
  }
  for (const [id, val] of Object.entries(baseScores)) {
    if (finalScores[id] === undefined) {
      finalScores[id] = safeInt(val, 0);
    }
  }

  const applied = [];
  for (const ev of events) {
    const amount = Math.abs(safeInt(ev?.amount, 0));
    if (amount <= 0) continue;

    const kind = ev?.kind || 'pair';
    const label = String(ev?.label || 'Sự kiện đặc biệt');

    if (kind === 'pair') {
      const fromId = ev?.fromId;
      const toId = ev?.toId;
      if (!fromId || !toId || fromId === toId) {
        throw new Error(`Sự kiện "${label}" phải chọn 2 người khác nhau.`);
      }
      finalScores[fromId] = (finalScores[fromId] || 0) - amount;
      finalScores[toId] = (finalScores[toId] || 0) + amount;
      applied.push({ ...ev, kind, amount, label });
    } else if (kind === 'all_to_one') {
      const toId = ev?.toId;
      if (!toId) continue;
      let total = 0;
      for (const pid of activePlayerIds) {
        if (pid === toId) continue;
        finalScores[pid] = (finalScores[pid] || 0) - amount;
        total += amount;
      }
      finalScores[toId] = (finalScores[toId] || 0) + total;
      applied.push({ ...ev, kind, amount, label });
    } else if (kind === 'one_to_all') {
      const fromId = ev?.fromId;
      if (!fromId) continue;
      let total = 0;
      for (const pid of activePlayerIds) {
        if (pid === fromId) continue;
        finalScores[pid] = (finalScores[pid] || 0) + amount;
        total += amount;
      }
      finalScores[fromId] = (finalScores[fromId] || 0) - total;
      applied.push({ ...ev, kind, amount, label });
    }
  }

  return { finalScores, appliedEvents: applied };
}
