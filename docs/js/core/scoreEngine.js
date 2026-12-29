/**
 * Pure JS unified score dispatcher across all game types.
 */

import { calculateCountingScores, calculateRankScores } from './games/tienLen.js';
import { calculateDealerRoundScores } from './games/xiLach.js';
import { applySpecialEvents } from './eventCalculator.js';
import { safeInt, validateZeroSum } from './validators.js';

export function computeRoundResult({
  mode = 'rank',
  activePlayerIds = [],
  baseInput = {},
  events = [],
  kittyAmount = 0,
}) {
  let baseScores = {};

  if (mode === 'rank') {
    baseScores = calculateRankScores({
      orderedPlayerIds: baseInput.orderedPlayerIds || activePlayerIds,
      stake: baseInput.stake,
      presetId: baseInput.presetId,
      customWeights: baseInput.customWeights,
    });
  } else if (mode === 'counting') {
    baseScores = calculateCountingScores({
      activePlayerIds,
      winnerId: baseInput.winnerId,
      cardsByPlayer: baseInput.cardsByPlayer || {},
      congPlayerIds: baseInput.congPlayerIds || [],
      stakePerCard: baseInput.stakePerCard ?? baseInput.stake,
      congMultiplier: baseInput.congMultiplier,
    });
  } else if (mode === 'dealer') {
    baseScores = calculateDealerRoundScores({
      dealerId: baseInput.dealerId,
      entries: baseInput.entries || [],
      defaultStake: baseInput.defaultStake ?? baseInput.stake,
    });
  } else {
    // custom mode: direct signed integer per active player
    const rawMap = baseInput.customScores || {};
    for (const pid of activePlayerIds) {
      baseScores[pid] = safeInt(rawMap[pid], 0);
    }
  }

  const { finalScores, appliedEvents } = applySpecialEvents({
    activePlayerIds,
    baseScores,
    events,
  });

  const check = validateZeroSum(finalScores, kittyAmount);

  return {
    baseScores,
    finalScores,
    events: appliedEvents,
    kittyAmount: check.kittyAmount,
    netSum: check.net,
    isBalanced: check.isBalanced,
  };
}
