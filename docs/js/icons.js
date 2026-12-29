/**
 * Clean 1.8px-stroke monochrome SVG icons (zero emojis).
 */

function svg(body, cls = 'ico') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export const ICON = {
  plus: (c) => svg('<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>', c),
  back: (c) => svg('<polyline points="15 18 9 12 15 6"/>', c),
  close: (c) => svg('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>', c),
  edit: (c) => svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>', c),
  trash: (c) => svg('<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>', c),
  userPlus: (c) => svg('<circle cx="9" cy="8" r="3.5"/><path d="M2 19a7 7 0 0 1 14 0"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="16" y1="11" x2="22" y2="11"/>', c),
  check: (c) => svg('<polyline points="20 6 9 17 4 12"/>', c),
  checkBox: (c) => svg('<rect x="3" y="3" width="18" height="18" rx="4" fill="currentColor" stroke="none"/><polyline points="7.5 12.5 10.5 15.5 16.5 8.5" stroke="#fff" stroke-width="2.2"/>', c),
  emptyBox: (c) => svg('<rect x="3" y="3" width="18" height="18" rx="4"/>', c),
  copy: (c) => svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>', c),
  image: (c) => svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="9" r="1.5"/><path d="M21 15l-5-5L5 20"/>', c),
  camera: (c) => svg('<path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/><circle cx="12" cy="13" r="3.5"/>', c),
  wallet: (c) => svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18"/><path d="M7 15h4"/>', c),
  download: (c) => svg('<path d="M12 3v12"/><polyline points="7 10 12 15 17 10"/><path d="M4 19h16"/>', c),
  upload: (c) => svg('<path d="M12 15V3"/><polyline points="7 8 12 3 17 8"/><path d="M4 19h16"/>', c),
  grid: (c) => svg('<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/>', c),
  list: (c) => svg('<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/>', c),
  arrowRight: (c) => svg('<line x1="5" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/>', c),
  play: (c) => svg('<polygon points="7 5 19 12 7 19 7 5" fill="currentColor" stroke="none"/>', c),
  chevron: (c) => svg('<polyline points="9 6 15 12 9 18"/>', c),
};

export const GAME_SUIT = {
  tien_len_mn: { mark: '♠', color: '#184E3C' },
  tien_len_dem_la: { mark: '♣', color: '#0F766E' },
  xi_lach: { mark: '♦', color: '#9E2A2B' },
  ba_cay: { mark: '♥', color: '#B4342F' },
  sam_loc: { mark: 'S', color: '#1D4ED8' },
  tien_len_mb: { mark: 'B', color: '#166534' },
  phom: { mark: 'P', color: '#0369A1' },
  custom: { mark: '+', color: '#5E5E59' },
};
