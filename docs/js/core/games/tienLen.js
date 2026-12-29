/**
 * Pure JS Tiến Lên scoring module (Miền Nam xếp hạng, Đếm lá, Miền Bắc).
 */

import { safeInt } from '../validators.js';

export const TIEN_LEN_RANK_PRESETS = {
  '3_1_1_3': {
    id: '3_1_1_3',
    name: 'Miền Nam 3-1-1-3',
    weights: {
      2: [1, -1],
      3: [2, 0, -2],
      4: [3, 1, -1, -3],
    },
  },
  '2_1_1_2': {
    id: '2_1_1_2',
    name: 'Miền Nam 2-1-1-2',
    weights: {
      2: [1, -1],
      3: [1, 0, -1],
      4: [2, 1, -1, -2],
    },
  },
  winner_takes_all: {
    id: 'winner_takes_all',
    name: 'Nhất ăn tất',
    weights: {
      2: [1, -1],
      3: [2, -1, -1],
      4: [3, -1, -1, -1],
    },
  },
};

/**
 * Compute base rank scores for active players given ordered winner->loser IDs.
 * Always produces exact zero-sum scores when count matches weight table.
 */
export function calculateRankScores({
  orderedPlayerIds = [],
  stake = 10000,
  presetId = '3_1_1_3',
  customWeights = null,
}) {
  const ids = orderedPlayerIds.filter(Boolean);
  const count = ids.length;
  const unit = safeInt(stake, 1);
  const scores = {};

  if (count < 2) {
    ids.forEach((id) => {
      scores[id] = 0;
    });
    return scores;
  }

  let weights = null;
  if (Array.isArray(customWeights) && customWeights.length === count) {
    weights = customWeights.map((w) => safeInt(w, 0));
  } else {
    const preset = TIEN_LEN_RANK_PRESETS[presetId] || TIEN_LEN_RANK_PRESETS['3_1_1_3'];
    if (preset.weights[count]) {
      weights = preset.weights[count];
    } else {
      // Generalized balanced weights for 5–12 active players: winner takes 1 from every loser
      weights = ids.map((_, idx) => (idx === 0 ? count - 1 : -1));
    }
  }

  ids.forEach((id, idx) => {
    scores[id] = weights[idx] * unit;
  });

  return scores;
}

/**
 * Compute Tiến Lên Đếm Lá / Sâm Lốc scores.
 * Winner takes sum of all active losers' remaining card penalties.
 * Always guarantees exact zero-sum.
 */
export function calculateCountingScores({
  activePlayerIds = [],
  winnerId,
  cardsByPlayer = {},
  congPlayerIds = [],
  stakePerCard = 1000,
  congMultiplier = 2,
}) {
  const ids = activePlayerIds.filter(Boolean);
  const unit = safeInt(stakePerCard, 1);
  const mult = Math.max(1, safeInt(congMultiplier, 2));
  const congSet = new Set(congPlayerIds);
  const scores = {};

  ids.forEach((id) => {
    scores[id] = 0;
  });

  if (ids.length < 2 || !winnerId || !ids.includes(winnerId)) {
    return scores;
  }

  let winnerGain = 0;
  for (const id of ids) {
    if (id === winnerId) continue;
    const rawCards = Math.max(0, safeInt(cardsByPlayer[id], 0));
    const effectiveCards = congSet.has(id) ? (rawCards > 0 ? rawCards : 13) * mult : rawCards;
    const loss = effectiveCards * unit;
    scores[id] = -loss;
    winnerGain += loss;
  }
  scores[winnerId] = winnerGain;
  return scores;
}
