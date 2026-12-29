/**
 * Pure JS integer/validation helpers (NO React/RN/Expo imports).
 */

export const DECIMAL_SCALE = 100;

export function safeInt(val, fallback = 0) {
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return fallback;
    return Math.trunc(val);
  }
  if (typeof val === 'string') {
    const cleaned = val.replace(/[.,\s_]/g, '').trim();
    if (!cleaned || cleaned === '-') return fallback;
    const n = Number(cleaned);
    if (!Number.isFinite(n)) return fallback;
    return Math.trunc(n);
  }
  return fallback;
}

export function safePositiveInt(val, fallback = 0) {
  const n = safeInt(val, fallback);
  return n > 0 ? n : fallback;
}

/**
 * Format compact Vietnamese denomination (10000 -> "10k", 2500 -> "2.5k", 500 -> "500").
 */
export function formatCompactNumber(value) {
  const num = Number(value) || 0;
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (abs >= 1000000) {
    const m = abs / 1000000;
    return `${sign}${Number.isInteger(m) ? m : Number(m.toFixed(1))}tr`;
  }
  if (abs >= 1000) {
    const k = abs / 1000;
    return `${sign}${Number.isInteger(k) ? k : Number(k.toFixed(1))}k`;
  }
  return `${sign}${formatFullNumber(abs)}`;
}

/**
 * Format full Vietnamese number with dot thousand separators (10000 -> "10.000").
 */
export function formatFullNumber(value) {
  const num = Math.trunc(Number(value) || 0);
  const sign = num < 0 ? '-' : '';
  const str = String(Math.abs(num)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${str}`;
}

/**
 * Format score/amount according to user's compact preference and signed option.
 */
export function formatMoney(value, { compact = true, signed = false, unit = '' } = {}) {
  const num = Math.trunc(Number(value) || 0);
  const prefix = signed && num > 0 ? '+' : '';
  const body = compact ? formatCompactNumber(num) : formatFullNumber(num);
  const unitSuffix = unit && unit !== 'điểm' && unit !== 'đ' ? ` ${unit}` : unit === 'đ' && !compact ? 'đ' : '';
  return `${prefix}${body}${unitSuffix}`;
}

export function sumScoresMap(scoresMap = {}) {
  let total = 0;
  for (const val of Object.values(scoresMap)) {
    total += safeInt(val, 0);
  }
  return total;
}

export function validateZeroSum(scoresMap = {}, kittyAmount = 0) {
  const playersSum = sumScoresMap(scoresMap);
  const kitty = safeInt(kittyAmount, 0);
  const net = playersSum + kitty;
  return {
    playersSum,
    kittyAmount: kitty,
    net,
    isBalanced: net === 0,
  };
}

export function parseCustomNumberInput(raw) {
  if (typeof raw !== 'string') return safeInt(raw, 0);
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const negative = trimmed.startsWith('-');
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const n = Math.trunc(Number(digits));
  if (!Number.isFinite(n)) return 0;
  return negative ? -n : n;
}
