/**
 * Single Source of Truth Debt Ledger engine.
 * Status is ALWAYS derived from principal - sum(non-deleted repayments) unless voided.
 */

import { DEBT_STATUS } from './constants.js';
import { formatMoney, safeInt } from './validators.js';

export function computeDebtView(debt, repayments = []) {
  const principal = Math.max(0, safeInt(debt.principalAmount, 0));
  const validRepayments = repayments.filter((r) => !r.isDeleted && r.debtId === debt.id);
  const paidAmount = validRepayments.reduce((sum, r) => sum + Math.max(0, safeInt(r.amount, 0)), 0);
  const remainingAmount = Math.max(0, principal - paidAmount);

  let status = DEBT_STATUS.UNPAID;
  if (debt.statusOverride === DEBT_STATUS.VOIDED) {
    status = DEBT_STATUS.VOIDED;
  } else if (principal > 0 && remainingAmount === 0) {
    status = DEBT_STATUS.PAID;
  } else if (paidAmount > 0 && remainingAmount > 0) {
    status = DEBT_STATUS.PARTIAL;
  }

  const progress = principal > 0 ? Math.min(1, paidAmount / principal) : 0;

  return {
    ...debt,
    principalAmount: principal,
    paidAmount,
    remainingAmount: status === DEBT_STATUS.VOIDED ? 0 : remainingAmount,
    status,
    progress,
    repayments: validRepayments.sort((a, b) => String(b.paidAt || '').localeCompare(String(a.paidAt || ''))),
  };
}

export function validateRepayment(debtView, amount) {
  const amt = safeInt(amount, 0);
  if (debtView.status === DEBT_STATUS.VOIDED) {
    return { ok: false, error: 'Khoản nợ này đã bị hủy / tha.' };
  }
  if (amt <= 0) {
    return { ok: false, error: 'Số tiền trả phải lớn hơn 0.' };
  }
  if (amt > debtView.remainingAmount) {
    return { ok: false, error: 'Số tiền trả vượt quá số còn nợ.' };
  }
  return { ok: true, amount: amt };
}

/**
 * Aggregate debt summary relative to `mePlayerId` ("Ai đang nợ tôi" vs "Tôi đang nợ ai").
 * Strictly excludes deleted and voided debts from totals.
 */
export function computeLedgerSummary(debtViews = [], mePlayerId = null) {
  let receivable = 0; // People owe ME
  let payable = 0;    // I owe people
  let collected = 0;  // Actual paid amounts (EXCLUDING voided!)
  let openCount = 0;
  let partialCount = 0;
  let paidCount = 0;
  let voidedCount = 0;
  const byCounterparty = {};

  for (const d of debtViews) {
    if (d.isDeleted) continue;

    if (d.status === DEBT_STATUS.VOIDED) {
      voidedCount++;
      continue;
    }

    collected += d.paidAmount;

    if (d.status === DEBT_STATUS.PAID) paidCount++;
    else if (d.status === DEBT_STATUS.PARTIAL) partialCount++;
    else openCount++;

    if (mePlayerId && d.remainingAmount > 0) {
      if (d.toPlayerId === mePlayerId && d.fromPlayerId !== mePlayerId) {
        receivable += d.remainingAmount;
        byCounterparty[d.fromPlayerId] = (byCounterparty[d.fromPlayerId] || 0) + d.remainingAmount;
      } else if (d.fromPlayerId === mePlayerId && d.toPlayerId !== mePlayerId) {
        payable += d.remainingAmount;
        byCounterparty[d.toPlayerId] = (byCounterparty[d.toPlayerId] || 0) - d.remainingAmount;
      }
    }
  }

  return {
    receivable,
    payable,
    netWithMe: receivable - payable,
    collected,
    openCount,
    partialCount,
    paidCount,
    voidedCount,
    byCounterparty,
  };
}

/**
 * Find mutual offsetting opportunities between pairs (A owes B AND B owes A).
 */
export function findPairwiseOffsetSuggestions(debtViews = []) {
  const pairNet = new Map();

  for (const d of debtViews) {
    if (d.isDeleted || d.status === DEBT_STATUS.VOIDED || d.remainingAmount <= 0) continue;
    const [a, b] = [d.fromPlayerId, d.toPlayerId].sort();
    const key = `${a}__${b}`;
    const entry = pairNet.get(key) || { a, b, aToB: 0, bToA: 0 };
    if (d.fromPlayerId === a) entry.aToB += d.remainingAmount;
    else entry.bToA += d.remainingAmount;
    pairNet.set(key, entry);
  }

  const suggestions = [];
  for (const entry of pairNet.values()) {
    if (entry.aToB > 0 && entry.bToA > 0) {
      const offset = Math.min(entry.aToB, entry.bToA);
      suggestions.push({
        playerA: entry.a,
        playerB: entry.b,
        aToB: entry.aToB,
        bToA: entry.bToA,
        offsetAmount: offset,
      });
    }
  }
  return suggestions;
}

export function buildDebtReminderText(debtView, fromName, toName, compact = true) {
  const remaining = formatMoney(debtView.remainingAmount, { compact, unit: debtView.unitLabel || '' });
  const total = formatMoney(debtView.principalAmount, { compact, unit: debtView.unitLabel || '' });
  const notePart = debtView.note ? ` (${debtView.note})` : '';
  return `Nhắc nhẹ công nợ: ${fromName} gửi ${toName} còn ${remaining} / ${total}${notePart}. Khi nào tiện chuyển giúp nhé, cảm ơn!`;
}
