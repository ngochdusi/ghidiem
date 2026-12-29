/**
 * Offline PWA Store for GHI ĐIỂM BÀI PRO (matches SQLite repo semantics 1:1).
 * Persists safely in localStorage with schemaVersion, auditLogs, and soft-delete Trash.
 */

import { QUICK_AMOUNT_DEFAULTS, formatMoney } from './core/index.js';

const STORAGE_KEY = 'ghidiem_bai_pro_full_v2';

export const AVATAR_PALETTE = [
  '#14533D', '#991B1B', '#1D4ED8', '#B8862D', '#6D28D9', '#0F766E',
  '#C2410C', '#BE185D', '#374151', '#0369A1', '#15803D', '#7C2D12',
];

export const DEFAULT_GROUPS = [
  { id: 'grp_family', name: 'Gia đình', colorHex: '#14533D' },
  { id: 'grp_friends', name: 'Hội bạn', colorHex: '#1D4ED8' },
  { id: 'grp_work', name: 'Công ty', colorHex: '#B8862D' },
];

export const DEFAULT_SETTINGS = {
  themeMode: 'light', // light | dark | system
  largeText: false,
  compactNumbers: true, // true -> 10k, false -> 10.000
  quickAmounts: QUICK_AMOUNT_DEFAULTS,
  defaultStake: 10000,
  defaultUnitLabel: 'đ',
};

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function nowIso() {
  return new Date().toISOString();
}

export function formatDateShort(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function createEmptyDb() {
  return {
    app: 'GhiDiemBaiPro',
    schemaVersion: 2,
    settings: { ...DEFAULT_SETTINGS },
    groups: [...DEFAULT_GROUPS],
    players: [],
    matches: [],
    rounds: [],
    debts: [],
    repayments: [],
    auditLogs: [],
  };
}

export function loadDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyDb();
    const parsed = JSON.parse(raw);
    const base = createEmptyDb();
    return {
      ...base,
      ...parsed,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
        quickAmounts:
          Array.isArray(parsed.settings?.quickAmounts) && parsed.settings.quickAmounts.length > 0
            ? parsed.settings.quickAmounts
            : QUICK_AMOUNT_DEFAULTS,
      },
      groups: Array.isArray(parsed.groups) && parsed.groups.length > 0 ? parsed.groups : [...DEFAULT_GROUPS],
      players: Array.isArray(parsed.players) ? parsed.players : [],
      matches: Array.isArray(parsed.matches) ? parsed.matches : [],
      rounds: Array.isArray(parsed.rounds) ? parsed.rounds : [],
      debts: Array.isArray(parsed.debts) ? parsed.debts : [],
      repayments: Array.isArray(parsed.repayments) ? parsed.repayments : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
  } catch {
    return createEmptyDb();
  }
}

export function saveDb(db) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    return true;
  } catch {
    return false;
  }
}

export function pushAudit(db, { entityType, entityId, matchId = null, action, summary }) {
  db.auditLogs.unshift({
    id: uid('aud'),
    entityType,
    entityId,
    matchId,
    action,
    summary,
    createdAt: nowIso(),
  });
  if (db.auditLogs.length > 250) {
    db.auditLogs = db.auditLogs.slice(0, 250);
  }
}

/**
 * Center-crop picked image to square 1:1 & compress to compact JPEG dataURL (160x160).
 */
export function compressAvatarFile(file, size = 160, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ.'));
      img.onload = () => {
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function loadImageSafe(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Generate a crisp branded PNG summary card via HTML5 Canvas (works on iPhone Safari!).
 */
export async function generateSummaryPngBlob({ match, gameName, leaders, settlement, compact }) {
  const rowH = 52;
  const headerH = 126;
  const settleH = settlement.transfers.length > 0 ? 54 + settlement.transfers.length * 28 : 0;
  const bodyH = 44 + leaders.length * rowH + settleH + 56;
  const width = 680;
  const height = headerH + bodyH;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Card background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Emerald gradient header
  const grad = ctx.createLinearGradient(0, 0, width, headerH);
  grad.addColorStop(0, '#166548');
  grad.addColorStop(1, '#0D3829');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, headerH);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#E3B857';
  ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('GHI ĐIỂM BÀI PRO', width / 2, 38);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 30px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(match.title, width / 2, 76);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '16px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`${gameName} · ${leaders[0]?.roundsPlayed ?? match.roundCount ?? 0} ván · ${formatDateShort(match.updatedAt)}`, width / 2, 106);

  // Leaderboard rows
  let y = headerH + 34;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#14533D';
  ctx.font = 'bold 18px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Bảng xếp hạng chung cuộc', 32, y);
  y += 20;

  for (const p of leaders) {
    const cy = y + rowH / 2;
    ctx.fillStyle = p.rank === 1 ? '#B8862D' : '#665E56';
    ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`#${p.rank}`, 32, cy + 7);

    // Avatar
    const ax = 96;
    const ar = 19;
    const img = await loadImageSafe(p.avatarUri);
    ctx.save();
    ctx.beginPath();
    ctx.arc(ax, cy, ar, 0, Math.PI * 2);
    ctx.clip();
    if (img) {
      ctx.drawImage(img, ax - ar, cy - ar, ar * 2, ar * 2);
    } else {
      ctx.fillStyle = p.colorHex || '#14533D';
      ctx.fillRect(ax - ar, cy - ar, ar * 2, ar * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 14px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(getInitials(p.name), ax, cy + 5);
    }
    ctx.restore();

    if (p.rank <= 3) {
      ctx.strokeStyle = p.rank === 1 ? '#D4AF37' : p.rank === 2 ? '#9CA3AF' : '#B87333';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ax, cy, ar + 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Name
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1C1917';
    ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(p.name, 130, cy + 7);

    // Score
    ctx.textAlign = 'right';
    ctx.fillStyle = p.totalScore > 0 ? '#15803D' : p.totalScore < 0 ? '#C02A2A' : '#1C1917';
    ctx.font = 'bold 22px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(formatMoney(p.totalScore, { compact, signed: true, unit: match.unitLabel }), width - 32, cy + 8);

    y += rowH;
    ctx.strokeStyle = '#E4DFD5';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(32, y);
    ctx.lineTo(width - 32, y);
    ctx.stroke();
  }

  // Settlement box
  if (settlement.transfers.length > 0) {
    y += 18;
    const boxH = 38 + settlement.transfers.length * 28;
    ctx.fillStyle = '#F7F5F0';
    ctx.fillRect(32, y, width - 64, boxH);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#14533D';
    ctx.font = 'bold 17px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('Chốt sổ đối trừ tối giản', 48, y + 26);
    let ty = y + 52;
    ctx.fillStyle = '#1C1917';
    ctx.font = '17px -apple-system, BlinkMacSystemFont, sans-serif';
    for (const t of settlement.transfers) {
      ctx.fillText(`• ${t.fromName} → ${t.toName}: ${formatMoney(t.amount, { compact, unit: match.unitLabel })}`, 48, ty);
      ty += 28;
    }
    y += boxH;
  }

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#948B81';
  ctx.font = '14px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Phát triển bởi Nguyễn Đức Ngọc · Bản quyền © 2026', width / 2, height - 20);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}
