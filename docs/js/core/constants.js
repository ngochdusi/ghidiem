/**
 * Core domain constants for GHI ĐIỂM BÀI PRO (100% Pure JS).
 */

export const QUICK_AMOUNT_DEFAULTS = [1000, 2000, 5000, 10000, 20000, 50000];

export const GAME_TYPES = [
  {
    id: 'tien_len_mn',
    name: 'Tiến Lên Miền Nam',
    shortName: 'Tiến Lên',
    icon: 'layers',
    mode: 'rank',
    color: '#14533D',
    tint: '#E6F2ED',
    darkTint: '#17382B',
    description: 'Xếp hạng Nhất · Nhì · Ba · Bét, chặt heo/hàng, tới trắng, cóng.',
    quickOrder: 1,
  },
  {
    id: 'tien_len_dem_la',
    name: 'Tiến Lên Đếm Lá',
    shortName: 'Đếm lá',
    icon: 'albums',
    mode: 'counting',
    color: '#0F766E',
    tint: '#E6F5F3',
    darkTint: '#133735',
    description: 'Nhất ăn toàn bộ số lá còn lại, hỗ trợ cóng ×2 & thối heo/hàng.',
    quickOrder: 2,
  },
  {
    id: 'xi_lach',
    name: 'Xì Lách / Xì Dách',
    shortName: 'Xì Lách',
    icon: 'diamond',
    mode: 'dealer',
    color: '#991B1B',
    tint: '#FBECEC',
    darkTint: '#3A1C1C',
    description: 'Nhà cái vs Người con, hệ số ×2/×3 (Xì dách, Xì bàn, Ngũ linh).',
    quickOrder: 3,
  },
  {
    id: 'ba_cay',
    name: 'Ba Cây / Bài Cào',
    shortName: 'Ba Cây',
    icon: 'sparkles',
    mode: 'dealer',
    color: '#C2410C',
    tint: '#FDF0E8',
    darkTint: '#3B2316',
    description: 'Nhà cái vs Con hoặc Cào rùa, sáp/9 nút hệ số ×2/×3.',
    quickOrder: 4,
  },
  {
    id: 'sam_loc',
    name: 'Sâm Lốc',
    shortName: 'Sâm Lốc',
    icon: 'flash',
    mode: 'counting',
    color: '#1D4ED8',
    tint: '#EAF0FD',
    darkTint: '#182849',
    description: 'Đếm lá còn lại, báo sâm thành công / đền sâm, thối 2.',
    quickOrder: 5,
  },
  {
    id: 'tien_len_mb',
    name: 'Tiến Lên Miền Bắc',
    shortName: 'TL Miền Bắc',
    icon: 'shield-checkmark',
    mode: 'rank',
    color: '#166534',
    tint: '#E8F4EC',
    darkTint: '#183623',
    description: 'Xếp hạng đồng chất/đồng màu theo luật bàn riêng.',
    quickOrder: 6,
  },
  {
    id: 'phom',
    name: 'Phỏm / Tá Lả',
    shortName: 'Phỏm',
    icon: 'grid',
    mode: 'custom',
    color: '#0369A1',
    tint: '#E6F2FA',
    darkTint: '#142D3E',
    description: 'Ù, Ù tròn, Ù khan, móm/cháy, ăn chốt, tái lượt.',
    quickOrder: 7,
  },
  {
    id: 'custom',
    name: 'Tự do / Trò khác',
    shortName: 'Tự do',
    icon: 'create',
    mode: 'custom',
    color: '#6D28D9',
    tint: '#F2ECFD',
    darkTint: '#2B1D44',
    description: 'Nhập trực tiếp cộng/trừ cho Liêng, Mậu Binh, cờ, board game...',
    quickOrder: 8,
  },
];

export const GAME_TYPE_MAP = Object.fromEntries(GAME_TYPES.map((g) => [g.id, g]));

export function getGameType(id) {
  return GAME_TYPE_MAP[id] || GAME_TYPE_MAP.custom;
}

export const DEBT_STATUS = {
  UNPAID: 'unpaid',
  PARTIAL: 'partial',
  PAID: 'paid',
  VOIDED: 'voided',
};

export const DEBT_STATUS_LABELS = {
  unpaid: 'Chưa trả',
  partial: 'Trả 1 phần',
  paid: 'Đã trả',
  voided: 'Đã hủy / Tha',
};

export const SPECIAL_EVENT_TEMPLATES = {
  tien_len: [
    { key: 'chat_heo_den', label: 'Chặt heo đen', kind: 'pair', defaultMultiplier: 1 },
    { key: 'chat_heo_do', label: 'Chặt heo đỏ', kind: 'pair', defaultMultiplier: 2 },
    { key: 'chat_hang', label: 'Chặt hàng / Tứ quý', kind: 'pair', defaultMultiplier: 3 },
    { key: 'thoi_heo', label: 'Thối heo / hàng', kind: 'pair', defaultMultiplier: 1 },
    { key: 'toi_trang', label: 'Tới trắng (cả làng)', kind: 'all_to_one', defaultMultiplier: 2 },
    { key: 'cong', label: 'Cóng (cháy bài)', kind: 'pair', defaultMultiplier: 2 },
    { key: 'den_bai', label: 'Đền bài / Đền cả làng', kind: 'one_to_all', defaultMultiplier: 1 },
  ],
  xi_lach: [
    { key: 'xi_ban', label: 'Xì bàn (×3)', multiplier: 3 },
    { key: 'xi_dach', label: 'Xì dách (×2)', multiplier: 2 },
    { key: 'ngu_linh', label: 'Ngũ linh (×2)', multiplier: 2 },
    { key: 'den_lang', label: 'Đền làng', multiplier: 2 },
  ],
};

export const XI_LACH_OUTCOMES = [
  { id: 'lose', label: 'Thua', sign: -1 },
  { id: 'draw', label: 'Hòa', sign: 0 },
  { id: 'win', label: 'Thắng', sign: 1 },
];
