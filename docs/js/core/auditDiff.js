/**
 * Pure JS audit diff builder — creates clear human-readable "trước → sau" descriptions.
 */

import { formatMoney, safeInt } from './validators.js';

export function buildRoundEditSummary(roundNumber, beforeScores = {}, afterScores = {}, nameMap = {}, compact = true) {
  const keys = Array.from(new Set([...Object.keys(beforeScores || {}), ...Object.keys(afterScores || {})]));
  const changes = [];

  for (const pid of keys) {
    const prev = safeInt(beforeScores?.[pid], 0);
    const next = safeInt(afterScores?.[pid], 0);
    if (prev !== next) {
      const name = nameMap[pid] || pid;
      const pTxt = formatMoney(prev, { compact, signed: true });
      const nTxt = formatMoney(next, { compact, signed: true });
      changes.push(`${name}: ${pTxt} → ${nTxt}`);
    }
  }

  if (changes.length === 0) {
    return `Cập nhật ghi chú/thông tin ván #${roundNumber}`;
  }
  return `Sửa ván #${roundNumber}: ${changes.join(', ')}`;
}

export function buildDebtEditSummary(fromName, toName, prevAmount, nextAmount, compact = true) {
  const pTxt = formatMoney(prevAmount, { compact });
  const nTxt = formatMoney(nextAmount, { compact });
  return `Sửa khoản nợ ${fromName} → ${toName}: ${pTxt} → ${nTxt}`;
}
