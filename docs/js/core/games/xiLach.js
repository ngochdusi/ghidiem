/**
 * Pure JS Xì Lách / Xì Dách & Ba Cây (Dealer vs Players) scoring module.
 * Invariant: dealerScore = -sum(all active child players' scores) => sum === 0.
 */

import { safeInt } from '../validators.js';

/**
 * @param {object} params
 * @param {string} params.dealerId - Player ID acting as Nhà cái
 * @param {Array<{playerId: string, outcome: 'win'|'lose'|'draw', stake?: number, multiplier?: number}>} params.entries
 * @param {number} params.defaultStake - Default bet per seat (e.g. 10000)
 */
export function calculateDealerRoundScores({
  dealerId,
  entries = [],
  defaultStake = 10000,
}) {
  const scores = {};
  if (!dealerId) {
    throw new Error('Vui lòng chọn Nhà cái.');
  }

  const baseStake = Math.max(0, safeInt(defaultStake, 0));
  let dealerNet = 0;

  for (const entry of entries) {
    const pid = entry?.playerId;
    if (!pid || pid === dealerId) continue; // Guard against dealer listed as child

    const stake = entry.stake !== undefined && entry.stake !== null
      ? Math.max(0, safeInt(entry.stake, baseStake))
      : baseStake;
    const multiplier = Math.max(1, safeInt(entry.multiplier, 1));
    const outcome = entry.outcome || 'draw';

    let childDelta = 0;
    if (outcome === 'win') childDelta = stake * multiplier;
    else if (outcome === 'lose') childDelta = -(stake * multiplier);
    else childDelta = 0;

    scores[pid] = childDelta;
    dealerNet -= childDelta;
  }

  scores[dealerId] = dealerNet;
  return scores;
}
