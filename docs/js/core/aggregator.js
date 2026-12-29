/**
 * Single Source of Truth match aggregator.
 * Recomputes totals, last-round delta, wins, streaks, and matrix rows from raw non-deleted rounds.
 */

import { rankPlayers } from './ranking.js';
import { safeInt } from './validators.js';

export function recomputeMatchSummary(matchPlayers = [], rounds = []) {
  const activeRounds = rounds
    .filter((r) => !r.isDeleted)
    .sort((a, b) => (a.roundNumber || 0) - (b.roundNumber || 0));

  const statsMap = {};
  for (const mp of matchPlayers) {
    statsMap[mp.playerId] = {
      playerId: mp.playerId,
      name: mp.name || 'Người chơi',
      nickname: mp.nickname || '',
      colorHex: mp.colorHex || '#14533D',
      avatarUri: mp.avatarUri || null,
      seatOrder: mp.seatOrder ?? 0,
      totalScore: 0,
      lastDelta: 0,
      roundsPlayed: 0,
      wins: 0,
      losses: 0,
      bestRound: null,
      worstRound: null,
      currentStreak: 0,
    };
  }

  let totalKitty = 0;
  const lastRound = activeRounds.length > 0 ? activeRounds[activeRounds.length - 1] : null;

  for (const r of activeRounds) {
    totalKitty += safeInt(r.kittyAmount, 0);
    const scores = r.finalScores || {};
    const activeIds = Array.isArray(r.activePlayerIds) && r.activePlayerIds.length > 0
      ? r.activePlayerIds
      : Object.keys(scores);

    for (const pid of activeIds) {
      if (!statsMap[pid]) continue;
      const delta = safeInt(scores[pid], 0);
      const st = statsMap[pid];
      st.totalScore += delta;
      st.roundsPlayed += 1;
      if (delta > 0) {
        st.wins += 1;
        st.currentStreak = st.currentStreak >= 0 ? st.currentStreak + 1 : 1;
      } else if (delta < 0) {
        st.losses += 1;
        st.currentStreak = st.currentStreak <= 0 ? st.currentStreak - 1 : -1;
      }
      if (st.bestRound === null || delta > st.bestRound) st.bestRound = delta;
      if (st.worstRound === null || delta < st.worstRound) st.worstRound = delta;
    }
  }

  if (lastRound) {
    const lastScores = lastRound.finalScores || {};
    for (const [pid, st] of Object.entries(statsMap)) {
      st.lastDelta = safeInt(lastScores[pid], 0);
    }
  }

  const leaderboard = rankPlayers(Object.values(statsMap));

  return {
    roundCount: activeRounds.length,
    totalKitty,
    lastRound,
    leaderboard,
    rounds: activeRounds,
  };
}
