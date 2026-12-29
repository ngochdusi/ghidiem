/**
 * Pure JS ranking with standard competition tie-break (#1, #1, #3).
 */

export function rankPlayers(rows = []) {
  const sorted = [...rows].sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if ((b.wins || 0) !== (a.wins || 0)) return (b.wins || 0) - (a.wins || 0);
    return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
  });

  let currentRank = 0;
  let lastScore = null;
  const topScore = sorted.length > 0 ? sorted[0].totalScore : 0;

  return sorted.map((row, idx) => {
    if (lastScore === null || row.totalScore !== lastScore) {
      currentRank = idx + 1;
      lastScore = row.totalScore;
    }
    return {
      ...row,
      rank: currentRank,
      gapToTop: row.totalScore - topScore,
    };
  });
}
