/**
 * GHI ĐIỂM BÀI PRO — Full 5-Tab Web App / PWA for iPhone & Android
 * Uses the EXACT same pure JS core engine (`./js/core/`) as the Android APK.
 * Phát triển bởi Nguyễn Đức Ngọc · Bản quyền © 2026 Nguyễn Đức Ngọc
 */

import {
  GAME_TYPES,
  getGameType,
  TIEN_LEN_RANK_PRESETS,
  SPECIAL_EVENT_TEMPLATES,
  XI_LACH_OUTCOMES,
  DEBT_STATUS,
  DEBT_STATUS_LABELS,
  computeRoundResult,
  recomputeMatchSummary,
  computeSettlement,
  computeDebtView,
  validateRepayment,
  computeLedgerSummary,
  findPairwiseOffsetSuggestions,
  buildDebtReminderText,
  buildRoundEditSummary,
  buildDebtEditSummary,
  formatCompactNumber,
  formatFullNumber,
  formatMoney,
  parseCustomNumberInput,
} from './js/core/index.js';

import {
  AVATAR_PALETTE,
  loadDb,
  saveDb,
  pushAudit,
  uid,
  nowIso,
  formatDateShort,
  getInitials,
  compressAvatarFile,
  generateSummaryPngBlob,
} from './js/store.js';

import { ICON, GAME_SUIT } from './js/icons.js';

// ---------- APP STATE ----------
let db = loadDb();
let currentTab = 'home'; // home | debts | history | players | settings
let currentMatchId = null; // when viewing a match board
let boardViewMode = 'rank'; // rank | matrix
let debtFilter = 'all';
let historyTab = 'matches'; // matches | audit
let playerGroupFilter = 'all';
let deferredPrompt = null;
let toastTimer = null;
let avatarCallback = null;

const APK_URL = 'https://github.com/ngochdusi/ghidiem/releases/latest/download/GhiDiemBaiPro-release.apk';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(value, opts = {}) {
  return formatMoney(value, { compact: db.settings.compactNumbers, ...opts });
}

function chipLabel(n) {
  return db.settings.compactNumbers ? formatCompactNumber(n) : formatFullNumber(n);
}

function getPlayers(includeArchived = false) {
  return includeArchived ? db.players : db.players.filter((p) => !p.isArchived);
}

function getPlayerMap() {
  return Object.fromEntries(db.players.map((p) => [p.id, p]));
}

function getMePlayer() {
  return db.players.find((p) => !p.isArchived && p.isMe) || null;
}

function getMatchFull(matchId) {
  const m = db.matches.find((x) => x.id === matchId);
  if (!m) return null;
  const pMap = getPlayerMap();
  const members = (m.playerIds || []).map((pid, idx) => {
    const p = pMap[pid];
    return {
      playerId: pid,
      seatOrder: idx,
      name: p?.name || 'Đã ẩn',
      nickname: p?.nickname || '',
      colorHex: p?.colorHex || '#374151',
      avatarUri: p?.avatarUri || null,
      isMe: p?.isMe || false,
    };
  });
  const mRounds = db.rounds.filter((r) => r.matchId === m.id);
  const summary = recomputeMatchSummary(members, mRounds);
  return { ...m, players: members, allRounds: mRounds, summary };
}

function getMatchesFull(includeDeleted = false) {
  return db.matches
    .filter((m) => (includeDeleted ? true : !m.isDeleted))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    .map((m) => getMatchFull(m.id));
}

function getDebtsFull(includeDeleted = false) {
  return db.debts
    .filter((d) => (includeDeleted ? true : !d.isDeleted))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    .map((d) => computeDebtView(d, db.repayments));
}

function hasDebtsForMatch(matchId) {
  return db.debts.some((d) => d.sourceMatchId === matchId && !d.isDeleted);
}

function applyTheme() {
  const mode = db.settings.themeMode || 'light';
  const sysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = mode === 'dark' || (mode === 'system' && sysDark);
  document.body.classList.toggle('dark', isDark);
  document.body.classList.toggle('large-text', Boolean(db.settings.largeText));
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', isDark ? '#0E0F0F' : '#F4F4F2');
}

function showToast(msg, type = 'info', opts = {}) {
  const wrap = document.getElementById('toastRoot');
  if (toastTimer) clearTimeout(toastTimer);
  const cls = type === 'success' ? 'success' : type === 'error' ? 'error' : type === 'warning' ? 'warning' : '';
  wrap.classList.remove('hidden');
  wrap.innerHTML = `
    <div class="toast-pill ${cls}">
      <span>${esc(msg)}</span>
      ${opts.actionLabel ? `<button class="toast-action" id="toastActBtn" type="button">${esc(opts.actionLabel)}</button>` : ''}
    </div>
  `;
  if (opts.actionLabel && opts.onAction) {
    document.getElementById('toastActBtn').onclick = () => {
      wrap.classList.add('hidden');
      opts.onAction();
    };
  }
  toastTimer = setTimeout(() => wrap.classList.add('hidden'), opts.actionLabel ? 4200 : 2500);
}

function avatarHtml(name, uri, colorHex = '#14533D', size = 36, ring = null) {
  const ringStyle = ring ? `border:2px solid ${ring};` : '';
  if (uri) {
    return `<img class="avatar" src="${esc(uri)}" alt="${esc(name)}" style="width:${size}px;height:${size}px;${ringStyle}" />`;
  }
  const fs = Math.max(10, Math.round(size * 0.36));
  return `<div class="avatar" style="width:${size}px;height:${size}px;background:${esc(colorHex)};font-size:${fs}px;${ringStyle}">${esc(getInitials(name))}</div>`;
}

function gameBadgeHtml(gameType) {
  const g = getGameType(gameType);
  const s = GAME_SUIT[g.id] || GAME_SUIT.custom;
  return `<span class="badge b-muted"><span style="color:${s.color};font-weight:800">${s.mark}</span> ${esc(g.shortName)}</span>`;
}

function quickChipsHtml(idPrefix, currentVal, { dense = false, allowAdd = false, maxAmount = null, fullLabel = null } = {}) {
  const chips = db.settings.quickAmounts.map((amt) => {
    const active = !allowAdd && Number(currentVal) === amt;
    return `<button class="chip ${dense ? 'dense' : ''} ${active ? 'active' : ''}" data-qchip="${idPrefix}" data-amt="${amt}" type="button">${allowAdd ? '+' : ''}${chipLabel(amt)}</button>`;
  }).join('');
  const fullBtn = fullLabel && maxAmount ? `<button class="chip ${dense ? 'dense' : ''} pos" data-qfill="${idPrefix}" data-amt="${maxAmount}" type="button">${esc(fullLabel)}</button>` : '';
  const resetBtn = allowAdd && currentVal > 0 ? `<button class="chip ${dense ? 'dense' : ''} neg" data-qreset="${idPrefix}" type="button">Đặt lại</button>` : '';
  const customBtn = `<button class="chip ${dense ? 'dense' : ''} gold" data-qcustom="${idPrefix}" type="button">Tùy chỉnh</button>`;
  return `<div class="hscroll">${chips}${fullBtn}${customBtn}${resetBtn}</div>`;
}

function bindQuickChips(container, idPrefix, onChange, { allowAdd = false, maxAmount = null, getVal = () => 0 } = {}) {
  container.querySelectorAll(`[data-qchip="${idPrefix}"]`).forEach((btn) => {
    btn.onclick = () => {
      const amt = Number(btn.dataset.amt);
      let next = allowAdd ? Number(getVal() || 0) + amt : amt;
      if (maxAmount && next > maxAmount) next = maxAmount;
      onChange(next);
    };
  });
  container.querySelectorAll(`[data-qfill="${idPrefix}"]`).forEach((btn) => {
    btn.onclick = () => onChange(Number(btn.dataset.amt));
  });
  container.querySelectorAll(`[data-qreset="${idPrefix}"]`).forEach((btn) => {
    btn.onclick = () => onChange(0);
  });
  container.querySelectorAll(`[data-qcustom="${idPrefix}"]`).forEach((btn) => {
    btn.onclick = () => {
      const raw = prompt('Nhập mức tiền / điểm tùy chỉnh (vd: 15000):', String(getVal() || ''));
      if (raw === null) return;
      let n = Math.abs(parseCustomNumberInput(raw));
      if (maxAmount && n > maxAmount) n = maxAmount;
      onChange(n);
    };
  });
}

function openModal(html) {
  const root = document.getElementById('modalRoot');
  root.classList.remove('hidden');
  root.innerHTML = `<div class="modal-sheet">${html}</div>`;
  root.onclick = (e) => { if (e.target === root) closeModal(); };
  return root.querySelector('.modal-sheet');
}

function closeModal() {
  const root = document.getElementById('modalRoot');
  root.classList.add('hidden');
  root.innerHTML = '';
}

function copyText(text, okMsg = 'Đã sao chép!') {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(okMsg, 'success')).catch(() => fallbackCopy(text, okMsg));
  } else {
    fallbackCopy(text, okMsg);
  }
}

function fallbackCopy(text, okMsg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); showToast(okMsg, 'success'); } catch { showToast('Không sao chép được', 'error'); }
  ta.remove();
}

// ---------- RENDER ROUTER ----------
function render() {
  applyTheme();
  const root = document.getElementById('screenRoot');
  const tabBar = document.getElementById('tabBar');

  document.querySelectorAll('#tabBar .tab-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === currentTab);
  });

  if (currentMatchId) {
    tabBar.classList.remove('hidden');
    renderMatchBoard(root, currentMatchId);
    return;
  }

  tabBar.classList.remove('hidden');
  if (currentTab === 'home') renderHome(root);
  else if (currentTab === 'debts') renderDebts(root);
  else if (currentTab === 'history') renderHistory(root);
  else if (currentTab === 'players') renderPlayers(root);
  else if (currentTab === 'settings') renderSettings(root);
}

// ---------- TAB 1: HOME ----------
function renderHome(root) {
  const allMatches = getMatchesFull(false);
  const activeMatches = allMatches.filter((m) => m.status === 'in_progress');
  const hero = activeMatches[0] || null;
  const quickGames = GAME_TYPES.slice(0, 3);

  const heroHtml = hero
    ? `
      <div class="active-sheet">
        <div class="active-meta">
          <span class="live-tag"><span class="live-dot"></span>Đang chơi</span>
          <span>${hero.summary.roundCount} ván · ${hero.players.length} người</span>
        </div>
        <h2 class="active-title">${esc(hero.title)}</h2>
        <div class="active-rows">
          ${hero.summary.leaderboard.slice(0, 3).map((p) => `
            <div class="active-player-line">
              ${avatarHtml(p.name, p.avatarUri, p.colorHex, 26, p.rank === 1 ? '#8F6419' : null)}
              <span style="flex:1;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</span>
              <strong class="tnum ${p.totalScore > 0 ? 'pos' : p.totalScore < 0 ? 'neg' : 'sec'}">${fmt(p.totalScore, { signed: true })}</strong>
            </div>
          `).join('')}
        </div>
        <div class="row" style="margin-top:4px">
          <button class="btn btn-primary btn-sm" id="heroContinue" style="flex:1.4" type="button">${ICON.play('ico ico-sm')} Tiếp tục bàn</button>
          <button class="btn btn-outline btn-sm" id="heroNew" style="flex:1" type="button">Bàn mới</button>
        </div>
      </div>`
    : `
      <div class="active-sheet">
        <div class="active-meta"><span>Chưa có bàn đang mở</span><span>Offline</span></div>
        <h2 class="active-title">Bắt đầu ghi điểm</h2>
        <div class="sec" style="font-size:13px">Chọn trò chơi bên dưới hoặc tạo bàn mới để theo dõi điểm và công nợ.</div>
        <div class="row" style="margin-top:4px">
          <button class="btn btn-primary btn-sm" id="heroNew" type="button">${ICON.plus('ico ico-sm')} Tạo bàn mới</button>
          <a class="btn btn-outline btn-sm" href="${APK_URL}" rel="noopener">${ICON.download('ico ico-sm')} APK Android</a>
        </div>
      </div>`;

  const matchesHtml = allMatches.length === 0
    ? `<div class="group"><div class="empty"><strong>Chưa có lịch sử bàn chơi</strong><span>Các bàn bạn tạo sẽ được lưu tại đây.</span></div></div>`
    : `<div class="group">${allMatches.slice(0, 12).map((m) => {
        const leader = m.summary.leaderboard[0];
        return `
          <div class="group-item" data-open-match="${m.id}" style="flex-direction:column;align-items:stretch;gap:6px">
            <div class="between">
              <strong style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(m.title)}</strong>
              <span class="badge ${m.status === 'in_progress' ? 'b-primary' : 'b-muted'}">${m.status === 'in_progress' ? 'Đang chơi' : 'Đã chốt'}</span>
            </div>
            <div class="between">
              ${gameBadgeHtml(m.gameType)}
              <span class="muted" style="font-size:11.5px">${m.summary.roundCount} ván · ${formatDateShort(m.updatedAt)}</span>
            </div>
            <div class="between">
              <div class="avatar-overlap">
                ${m.players.slice(0, 5).map((p) => avatarHtml(p.name, p.avatarUri, p.colorHex, 22)).join('')}
              </div>
              ${leader && m.summary.roundCount > 0 ? `<span class="sec" style="font-size:12px">#1 ${esc(leader.name)} <strong class="tnum ${leader.totalScore >= 0 ? 'pos' : 'neg'}">${fmt(leader.totalScore, { signed: true })}</strong></span>` : ''}
            </div>
          </div>
        `;
      }).join('')}</div>`;

  root.innerHTML = `
    <div class="top-row">
      <div>
        <h1 class="page-title">Bàn chơi</h1>
        <div class="page-sub">Sổ ghi điểm cá nhân</div>
      </div>
      <button class="icon-btn primary-fill" id="topNewBtn" aria-label="Tạo bàn mới" type="button">${ICON.plus()}</button>
    </div>
    ${heroHtml}
    <div class="sec-row">
      <h3 class="sec-title">Tạo nhanh</h3>
      <button class="btn-soft" id="moreGamesBtn" style="border:none;border-radius:7px;padding:4px 10px;font-family:inherit;font-size:12px;font-weight:600;color:var(--text-sec);cursor:pointer" type="button">Tất cả trò</button>
    </div>
    <div class="quick-grid">
      ${quickGames.map((g) => {
        const suit = GAME_SUIT[g.id] || GAME_SUIT.custom;
        return `
          <div class="quick-tile" data-new-game="${g.id}">
            <div class="suit-mark" style="color:${suit.color}">${suit.mark}</div>
            <div class="quick-name">${esc(g.shortName)}</div>
            <div class="quick-sub">${g.mode === 'dealer' ? 'Nhà cái' : g.mode === 'counting' ? 'Đếm lá' : 'Xếp hạng'}</div>
          </div>`;
      }).join('')}
    </div>
    <div class="sec-row"><h3 class="sec-title">Bàn gần đây</h3></div>
    ${matchesHtml}
  `;

  document.getElementById('topNewBtn').onclick = () => openNewMatchModal('tien_len_mn');
  document.getElementById('heroNew').onclick = () => openNewMatchModal('tien_len_mn');
  document.getElementById('moreGamesBtn').onclick = () => openNewMatchModal('custom');
  if (hero) {
    document.getElementById('heroContinue').onclick = () => { currentMatchId = hero.id; render(); };
  }
  root.querySelectorAll('[data-new-game]').forEach((el) => {
    el.onclick = () => openNewMatchModal(el.dataset.newGame);
  });
  root.querySelectorAll('[data-open-match]').forEach((el) => {
    el.onclick = () => { currentMatchId = el.dataset.openMatch; render(); };
  });
}

// ---------- NEW MATCH MODAL ----------
function openNewMatchModal(initialGameType = 'tien_len_mn') {
  const players = getPlayers();
  let state = {
    gameType: initialGameType,
    title: '',
    stake: db.settings.defaultStake || 10000,
    unitLabel: db.settings.defaultUnitLabel || 'đ',
    presetId: '3_1_1_3',
    useKitty: false,
    selectedIds: players.slice(0, 4).map((p) => p.id),
  };

  function draw() {
    const g = getGameType(state.gameType);
    const activePlayers = getPlayers();
    const sheet = openModal(`
      <div class="modal-head">
        <h3>Tạo bàn mới</h3>
        <button class="icon-btn" id="mClose" type="button">${ICON.close()}</button>
      </div>
      <div class="modal-body">
        <div class="sec-label" style="margin:0">Chọn trò chơi</div>
        <div class="hscroll" style="flex-wrap:wrap">
          ${GAME_TYPES.map((gt) => {
            const s = GAME_SUIT[gt.id] || GAME_SUIT.custom;
            return `<button class="chip ${gt.id === state.gameType ? 'active' : ''}" data-gt="${gt.id}" type="button">${gt.id === state.gameType ? '' : `<span style="color:${s.color};margin-right:3px">${s.mark}</span>`}${esc(gt.shortName)}</button>`;
          }).join('')}
        </div>
        <div class="sec" style="font-size:12px">${esc(g.description)}</div>

        <input class="input" id="nmTitle" placeholder="Tên bàn (vd: ${esc(g.shortName)} tối thứ 7)" value="${esc(state.title)}" />

        <div class="between">
          <strong>Mức mặc định / đơn vị</strong>
          <strong class="tnum" style="color:var(--primary)">${fmt(state.stake, { unit: state.unitLabel })}</strong>
        </div>
        ${quickChipsHtml('nmStake', state.stake)}

        <div class="row">
          ${['đ', 'điểm', 'k', 'xu'].map((u) => `<button class="chip dense ${state.unitLabel === u ? 'active' : ''}" data-unit="${u}" type="button">${u}</button>`).join('')}
        </div>

        ${g.mode === 'rank' ? `
          <div class="sec-label" style="margin:0">Tỉ lệ xếp hạng</div>
          <div class="hscroll">
            ${Object.values(TIEN_LEN_RANK_PRESETS).map((pr) => `<button class="chip dense ${state.presetId === pr.id ? 'active' : ''}" data-preset="${pr.id}" type="button">${esc(pr.name)}</button>`).join('')}
          </div>
        ` : ''}

        <div class="card">
          <label class="toggle-row">
            <div>
              <strong>Dùng Quỹ bàn (tiền nước chung)</strong>
              <div class="muted" style="font-size:11px">Công thức cân bằng: ∑người chơi + quỹ bàn = 0</div>
            </div>
            <input type="checkbox" class="switch" id="nmKitty" ${state.useKitty ? 'checked' : ''} />
          </label>
        </div>

        <div class="between">
          <strong>Chọn người chơi (${state.selectedIds.length})</strong>
          <span class="muted" style="font-size:11px">Tối thiểu 2</span>
        </div>
        <div class="row">
          <input class="input" id="nmQuickName" placeholder="Thêm nhanh tên bạn mới..." />
          <button class="btn btn-primary btn-sm" id="nmQuickAdd" type="button">+ Thêm</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${activePlayers.map((p) => {
            const sel = state.selectedIds.includes(p.id);
            return `
              <div class="card card-row" data-toggle-p="${p.id}" style="cursor:pointer;padding:10px 12px;border-color:${sel ? 'var(--primary)' : 'var(--border)'};background:${sel ? 'var(--primary-soft)' : 'var(--surface)'}">
                ${avatarHtml(p.name, p.avatarUri, p.colorHex, 34)}
                <strong style="flex:1">${esc(p.name)}${p.isMe ? ' (Tôi)' : ''}</strong>
                <span style="color:${sel ? 'var(--primary)' : 'var(--text-muted)'}">${sel ? ICON.checkBox('ico') : ICON.emptyBox('ico')}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-primary btn-block" id="nmCreate" type="button">Bắt đầu chơi (${state.selectedIds.length} người)</button>
      </div>
    `);

    sheet.querySelector('#mClose').onclick = closeModal;
    sheet.querySelector('#nmTitle').oninput = (e) => { state.title = e.target.value; };
    sheet.querySelector('#nmKitty').onchange = (e) => { state.useKitty = e.target.checked; };
    sheet.querySelectorAll('[data-gt]').forEach((b) => { b.onclick = () => { state.gameType = b.dataset.gt; draw(); }; });
    sheet.querySelectorAll('[data-unit]').forEach((b) => { b.onclick = () => { state.unitLabel = b.dataset.unit; draw(); }; });
    sheet.querySelectorAll('[data-preset]').forEach((b) => { b.onclick = () => { state.presetId = b.dataset.preset; draw(); }; });
    bindQuickChips(sheet, 'nmStake', (v) => { state.stake = v; draw(); }, { getVal: () => state.stake });

    sheet.querySelector('#nmQuickAdd').onclick = () => {
      const name = sheet.querySelector('#nmQuickName').value.trim();
      if (!name) return;
      const newP = {
        id: uid('ply'),
        name,
        nickname: '',
        groupId: db.groups[0]?.id || null,
        isMe: db.players.length === 0,
        colorHex: AVATAR_PALETTE[db.players.length % AVATAR_PALETTE.length],
        avatarUri: null,
        isArchived: false,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      db.players.push(newP);
      state.selectedIds.push(newP.id);
      saveDb(db);
      showToast(`Đã thêm "${name}"`, 'success');
      draw();
    };

    sheet.querySelectorAll('[data-toggle-p]').forEach((el) => {
      el.onclick = () => {
        const pid = el.dataset.toggleP;
        state.selectedIds = state.selectedIds.includes(pid)
          ? state.selectedIds.filter((id) => id !== pid)
          : [...state.selectedIds, pid];
        draw();
      };
    });

    sheet.querySelector('#nmCreate').onclick = () => {
      if (state.selectedIds.length < 2) {
        showToast('Chọn ít nhất 2 người chơi.', 'warning');
        return;
      }
      const now = new Date();
      const autoTitle = state.title.trim() || `${g.shortName} · ${now.getDate()}/${now.getMonth() + 1}`;
      const m = {
        id: uid('mtc'),
        title: autoTitle,
        gameType: state.gameType,
        mode: g.mode,
        unitLabel: state.unitLabel,
        defaultStake: state.stake,
        useKitty: state.useKitty,
        presetId: state.presetId,
        dealerPlayerId: state.selectedIds[0],
        playerIds: [...state.selectedIds],
        status: 'in_progress',
        isDeleted: false,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      db.matches.push(m);
      pushAudit(db, {
        entityType: 'match',
        entityId: m.id,
        matchId: m.id,
        action: 'create',
        summary: `Tạo bàn mới "${autoTitle}" (${state.selectedIds.length} người chơi)`,
      });
      saveDb(db);
      closeModal();
      currentMatchId = m.id;
      currentTab = 'home';
      render();
      showToast('Đã tạo bàn mới!', 'success');
    };
  }
  draw();
}

// ---------- MATCH BOARD ----------
function renderMatchBoard(root, matchId) {
  const match = getMatchFull(matchId);
  if (!match || match.isDeleted) {
    currentMatchId = null;
    render();
    return;
  }
  const leaders = match.summary.leaderboard;
  const rounds = match.summary.rounds;
  const totalsMap = Object.fromEntries(leaders.map((p) => [p.playerId, p.totalScore]));

  const boardHtml = boardViewMode === 'matrix'
    ? `
      <div class="matrix-wrap">
        <table class="matrix">
          <thead>
            <tr>
              <th>Ván</th>
              ${match.players.map((p) => `<th>${avatarHtml(p.name, p.avatarUri, p.colorHex, 24)}<div style="margin-top:2px;max-width:68px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</div></th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${rounds.length === 0
              ? `<tr><td colspan="${match.players.length + 1}" class="muted" style="padding:20px">Chưa có ván nào</td></tr>`
              : rounds.map((r) => `
                  <tr data-edit-round="${r.id}">
                    <td><strong>#${r.roundNumber}</strong></td>
                    ${match.players.map((p) => {
                      const active = (r.activePlayerIds || []).includes(p.playerId);
                      const v = Number(r.finalScores?.[p.playerId] || 0);
                      const cls = !active ? 'muted' : v > 0 ? 'pos' : v < 0 ? 'neg' : 'sec';
                      return `<td class="${cls}" style="font-weight:700">${!active ? '—' : fmt(v, { signed: true })}</td>`;
                    }).join('')}
                  </tr>
                `).join('')}
          </tbody>
          <tfoot>
            <tr>
              <td style="color:var(--primary)">TỔNG</td>
              ${match.players.map((p) => {
                const t = Number(totalsMap[p.playerId] || 0);
                return `<td class="${t > 0 ? 'pos' : t < 0 ? 'neg' : ''}">${fmt(t, { signed: true })}</td>`;
              }).join('')}
            </tr>
          </tfoot>
        </table>
      </div>
    `
    : `
      ${leaders.map((p) => {
        const ring = p.rank === 1 ? '#D4AF37' : p.rank === 2 ? '#9CA3AF' : p.rank === 3 ? '#B87333' : null;
        const isDealer = match.mode === 'dealer' && match.dealerPlayerId === p.playerId;
        const cls = p.totalScore > 0 ? 'pos' : p.totalScore < 0 ? 'neg' : '';
        return `
          <div class="card card-row ${p.rank === 1 && rounds.length > 0 ? 'card-gold' : ''}">
            <strong class="tnum" style="width:26px;color:${p.rank === 1 ? 'var(--gold)' : 'var(--text-muted)'}">#${p.rank}</strong>
            ${avatarHtml(p.name, p.avatarUri, p.colorHex, 42, ring)}
            <div style="flex:1;min-width:0">
              <div class="row">
                <strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</strong>
                ${isDealer ? '<span class="badge b-dealer">Cái</span>' : ''}
              </div>
              <div class="muted" style="font-size:11px">${p.roundsPlayed} ván · Thắng ${p.wins}${p.lastDelta !== 0 ? ` · Ván trước ${fmt(p.lastDelta, { signed: true })}` : ''}</div>
            </div>
            <strong class="tnum ${cls}" style="font-size:20px">${fmt(p.totalScore, { signed: true })}</strong>
          </div>
        `;
      }).join('')}
    `;

  const roundsHtml = rounds.length === 0
    ? `<div class="empty"><strong>Chưa có ván nào</strong><span>Bấm "+ Ghi ván mới" bên dưới để bắt đầu nhập điểm.</span></div>`
    : [...rounds].reverse().map((r) => `
        <div class="card" style="gap:6px">
          <div class="between">
            <div class="row">
              <strong style="color:var(--primary)">Ván #${r.roundNumber}</strong>
              <span class="muted" style="font-size:11px">${formatDateShort(r.updatedAt)}</span>
              ${r.netSum !== 0 ? `<span class="badge b-warn">Lệch ${fmt(r.netSum, { signed: true })}</span>` : ''}
            </div>
            <div class="row">
              <button class="icon-btn" style="width:32px;height:32px" data-edit-round="${r.id}" aria-label="Sửa" type="button">${ICON.edit('ico ico-sm')}</button>
              <button class="icon-btn" style="width:32px;height:32px;color:var(--negative)" data-del-round="${r.id}" aria-label="Xóa" type="button">${ICON.trash('ico ico-sm')}</button>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${match.players.filter((p) => (r.activePlayerIds || []).includes(p.playerId)).map((p) => {
              const v = Number(r.finalScores?.[p.playerId] || 0);
              return `<span class="badge b-muted">${esc(p.name)}: <strong class="tnum ${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${fmt(v, { signed: true })}</strong></span>`;
            }).join('')}
          </div>
          ${r.events?.length ? `<div style="font-size:11px;color:var(--gold)">Sự kiện: ${r.events.map((e) => `${esc(e.label)} (${fmt(e.amount)})`).join(' · ')}</div>` : ''}
          ${r.note ? `<div class="muted" style="font-size:11px">Ghi chú: ${esc(r.note)}</div>` : ''}
        </div>
      `).join('');

  root.innerHTML = `
    <div class="sub-header">
      <button class="icon-btn" id="mbBack" aria-label="Quay lại" type="button">${ICON.back()}</button>
      <div class="sub-header-title">
        <h2>${esc(match.title)}</h2>
        <div class="sub-header-sub">${gameBadgeHtml(match.gameType)}<span>${rounds.length} ván · ${match.players.length} người</span></div>
      </div>
      <button class="icon-btn" id="mbJoin" title="Thêm người giữa bàn" type="button">${ICON.userPlus('ico')}</button>
      <button class="icon-btn" id="mbDel" style="color:var(--negative)" title="Xóa tạm bàn" type="button">${ICON.trash('ico')}</button>
    </div>

    <div class="segment">
      <button class="seg-btn ${boardViewMode === 'rank' ? 'active' : ''}" id="viewRank" type="button">${ICON.list('ico ico-sm')} Xếp hạng</button>
      <button class="seg-btn ${boardViewMode === 'matrix' ? 'active' : ''}" id="viewMatrix" type="button">${ICON.grid('ico ico-sm')} Bảng kẻ ô</button>
    </div>

    ${match.useKitty || match.summary.totalKitty !== 0 ? `
      <div class="card card-row card-kitty" style="padding:10px 14px">
        <strong style="flex:1;color:var(--gold)">Quỹ bàn tích lũy</strong>
        <strong class="tnum" style="color:var(--gold);font-size:16px">${fmt(match.summary.totalKitty, { unit: match.unitLabel })}</strong>
      </div>
    ` : ''}

    ${boardHtml}

    <h3 class="sec-title" style="margin-top:6px">Lịch sử ván (${rounds.length})</h3>
    <div style="padding-bottom:68px;display:flex;flex-direction:column;gap:8px">${roundsHtml}</div>

    <div class="sticky-actions">
      <button class="btn btn-outline" id="mbSummary" style="flex:1" type="button">${ICON.check('ico ico-sm')} Chốt sổ</button>
      <button class="btn btn-primary" id="mbAddRound" style="flex:1.5" type="button">${ICON.plus('ico ico-sm')} Ghi ván mới</button>
    </div>
  `;

  document.getElementById('mbBack').onclick = () => { currentMatchId = null; render(); };
  document.getElementById('viewRank').onclick = () => { boardViewMode = 'rank'; render(); };
  document.getElementById('viewMatrix').onclick = () => { boardViewMode = 'matrix'; render(); };
  document.getElementById('mbAddRound').onclick = () => openRoundEntryModal(match.id, null);
  document.getElementById('mbSummary').onclick = () => openMatchSummaryModal(match.id);
  document.getElementById('mbJoin').onclick = () => openJoinMidMatchModal(match.id);
  document.getElementById('mbDel').onclick = () => {
    if (!confirm(`Chuyển bàn "${match.title}" vào Thùng rác? (Khôi phục lại được)`)) return;
    const rawM = db.matches.find((x) => x.id === match.id);
    rawM.isDeleted = true;
    rawM.deletedAt = nowIso();
    pushAudit(db, { entityType: 'match', entityId: rawM.id, matchId: rawM.id, action: 'delete', summary: `Chuyển bàn "${rawM.title}" vào Thùng rác` });
    saveDb(db);
    currentMatchId = null;
    render();
    showToast('Đã chuyển bàn vào Thùng rác', 'info');
  };

  root.querySelectorAll('[data-edit-round]').forEach((el) => {
    el.onclick = () => {
      const r = rounds.find((x) => x.id === el.dataset.editRound);
      if (r) openRoundEntryModal(match.id, r);
    };
  });
  root.querySelectorAll('[data-del-round]').forEach((el) => {
    el.onclick = () => {
      const r = db.rounds.find((x) => x.id === el.dataset.delRound);
      if (!r) return;
      const warn = hasDebtsForMatch(match.id)
        ? `Bàn này đã đẩy sang Sổ nợ! Xóa ván #${r.roundNumber} sẽ làm lệch so với công nợ cũ. Tiếp tục?`
        : `Chuyển ván #${r.roundNumber} vào Thùng rác?`;
      if (!confirm(warn)) return;
      r.isDeleted = true;
      r.deletedAt = nowIso();
      const rawM = db.matches.find((x) => x.id === match.id);
      if (rawM) rawM.updatedAt = nowIso();
      pushAudit(db, { entityType: 'round', entityId: r.id, matchId: match.id, action: 'delete', summary: `Xóa tạm ván #${r.roundNumber}` });
      saveDb(db);
      render();
      showToast(`Đã xóa ván #${r.roundNumber}`, 'info', {
        actionLabel: 'Hoàn tác',
        onAction: () => {
          r.isDeleted = false;
          r.deletedAt = null;
          pushAudit(db, { entityType: 'round', entityId: r.id, matchId: match.id, action: 'restore', summary: `Khôi phục ván #${r.roundNumber}` });
          saveDb(db);
          render();
          showToast('Đã hoàn tác xóa ván', 'success');
        },
      });
    };
  });
}

function openJoinMidMatchModal(matchId) {
  const match = getMatchFull(matchId);
  const existing = new Set(match.playerIds);
  const candidates = getPlayers().filter((p) => !existing.has(p.id));
  const sheet = openModal(`
    <div class="modal-head"><h3>Thêm người vào giữa bàn</h3><button class="icon-btn" id="mClose" type="button">${ICON.close()}</button></div>
    <div class="modal-body">
      <div class="sec" style="font-size:12px">Các ván trước đó của người mới sẽ tính là 0 / nghỉ.</div>
      ${candidates.length === 0
        ? '<div class="muted" style="padding:16px;text-align:center">Tất cả người chơi đều đã có mặt ở bàn này.</div>'
        : candidates.map((p) => `
          <div class="card card-row" data-jp="${p.id}" style="cursor:pointer;padding:10px 12px">
            ${avatarHtml(p.name, p.avatarUri, p.colorHex, 34)}
            <strong style="flex:1">${esc(p.name)}</strong>
            <span class="badge b-primary">+ Thêm</span>
          </div>`).join('')}
    </div>
  `);
  sheet.querySelector('#mClose').onclick = closeModal;
  sheet.querySelectorAll('[data-jp]').forEach((el) => {
    el.onclick = () => {
      const rawM = db.matches.find((x) => x.id === matchId);
      rawM.playerIds.push(el.dataset.jp);
      rawM.updatedAt = nowIso();
      saveDb(db);
      closeModal();
      render();
      showToast('Đã thêm người vào giữa bàn!', 'success');
    };
  });
}

// ---------- ROUND ENTRY MODAL (RANK / COUNTING / DEALER XÌ LÁCH / CUSTOM) ----------
function openRoundEntryModal(matchId, editingRound = null) {
  const match = getMatchFull(matchId);
  if (!match) return;
  const allPlayers = match.players;
  const nameMap = Object.fromEntries(allPlayers.map((p) => [p.playerId, p.name]));

  const initActive = editingRound?.activePlayerIds?.length ? [...editingRound.activePlayerIds] : allPlayers.map((p) => p.playerId);
  const st = {
    activeIds: initActive,
    stake: editingRound?.baseInput?.stake ?? match.defaultStake ?? db.settings.defaultStake ?? 10000,
    rankOrder: [...(editingRound?.baseInput?.orderedPlayerIds || initActive)],
    winnerId: editingRound?.baseInput?.winnerId || initActive[0] || '',
    cardsMap: { ...(editingRound?.baseInput?.cardsByPlayer || {}) },
    congIds: [...(editingRound?.baseInput?.congPlayerIds || [])],
    dealerId: editingRound?.dealerPlayerId || match.dealerPlayerId || initActive[0] || '',
    dealerEntries: (() => {
      const map = {};
      for (const e of editingRound?.baseInput?.entries || []) {
        map[e.playerId] = { outcome: e.outcome || 'draw', stake: e.stake ?? match.defaultStake ?? 10000, multiplier: e.multiplier || 1 };
      }
      return map;
    })(),
    customScores: { ...(editingRound?.baseInput?.customScores || editingRound?.baseScores || {}) },
    kittyAmount: editingRound?.kittyAmount || 0,
    events: [...(editingRound?.events || [])],
    note: editingRound?.note || '',
    showEvForm: false,
    evLabel: 'Chặt heo đỏ',
    evKind: 'pair',
    evFrom: initActive[1] || initActive[0] || '',
    evTo: initActive[0] || '',
    evAmount: 10000,
  };

  function calcLive() {
    try {
      let baseInput = { stake: st.stake };
      if (match.mode === 'rank') {
        const ordered = [...st.rankOrder.filter((id) => st.activeIds.includes(id)), ...st.activeIds.filter((id) => !st.rankOrder.includes(id))];
        baseInput = { orderedPlayerIds: ordered, stake: st.stake, presetId: match.presetId };
      } else if (match.mode === 'counting') {
        baseInput = { winnerId: st.winnerId, cardsByPlayer: st.cardsMap, congPlayerIds: st.congIds, stakePerCard: st.stake, congMultiplier: 2 };
      } else if (match.mode === 'dealer') {
        const entries = st.activeIds.filter((id) => id !== st.dealerId).map((pid) => ({
          playerId: pid,
          outcome: st.dealerEntries[pid]?.outcome || 'draw',
          stake: st.dealerEntries[pid]?.stake ?? st.stake,
          multiplier: st.dealerEntries[pid]?.multiplier || 1,
        }));
        baseInput = { dealerId: st.dealerId, entries, defaultStake: st.stake };
      } else {
        baseInput = { customScores: st.customScores };
      }
      const res = computeRoundResult({ mode: match.mode, activePlayerIds: st.activeIds, baseInput, events: st.events, kittyAmount: match.useKitty ? st.kittyAmount : 0 });
      return { ...res, baseInput, error: null };
    } catch (err) {
      return { baseScores: {}, finalScores: {}, netSum: 0, isBalanced: false, events: [], error: err.message };
    }
  }

  function draw() {
    const live = calcLive();
    const activePlayers = allPlayers.filter((p) => st.activeIds.includes(p.playerId));

    let modeHtml = '';
    if (match.mode === 'rank') {
      const ord = st.rankOrder.filter((id) => st.activeIds.includes(id));
      modeHtml = `
        <strong>Chạm theo thứ tự Nhất → Nhì → Ba → Bét</strong>
        ${activePlayers.map((p) => {
          const idx = ord.indexOf(p.playerId);
          const sc = live.finalScores[p.playerId] || 0;
          return `
            <div class="card card-row" data-rank-p="${p.playerId}" style="cursor:pointer;padding:10px 12px;border-color:${idx === 0 ? 'var(--gold)' : 'var(--border)'}">
              <span class="badge ${idx === 0 ? 'b-gold' : idx >= 0 ? 'b-primary' : 'b-muted'}" style="min-width:36px;justify-content:center">${idx >= 0 ? `#${idx + 1}` : '—'}</span>
              ${avatarHtml(p.name, p.avatarUri, p.colorHex, 34)}
              <strong style="flex:1">${esc(p.name)}</strong>
              <strong class="tnum ${sc >= 0 ? 'pos' : 'neg'}">${fmt(sc, { signed: true })}</strong>
            </div>`;
        }).join('')}
      `;
    } else if (match.mode === 'counting') {
      modeHtml = `
        <strong>Chọn người Nhất &amp; số lá còn lại</strong>
        ${activePlayers.map((p) => {
          const isWin = p.playerId === st.winnerId;
          const isCong = st.congIds.includes(p.playerId);
          const sc = live.finalScores[p.playerId] || 0;
          return `
            <div class="card" style="padding:10px 12px;border-color:${isWin ? 'var(--gold)' : 'var(--border)'}">
              <div class="row">
                ${avatarHtml(p.name, p.avatarUri, p.colorHex, 32)}
                <strong style="flex:1">${esc(p.name)}</strong>
                <strong class="tnum ${sc >= 0 ? 'pos' : 'neg'}">${fmt(sc, { signed: true })}</strong>
              </div>
              <div class="row">
                <button class="chip dense ${isWin ? 'gold' : ''}" data-win-p="${p.playerId}" type="button">${isWin ? 'Nhất ★' : 'Chọn Nhất'}</button>
                ${!isWin ? `
                  <input class="input" style="width:78px;min-height:32px;text-align:center" type="number" min="0" inputmode="numeric" placeholder="Số lá" value="${st.cardsMap[p.playerId] ?? ''}" data-card-p="${p.playerId}" />
                  <button class="chip dense ${isCong ? 'neg' : ''}" data-cong-p="${p.playerId}" type="button">Cóng ×2</button>
                ` : ''}
              </div>
            </div>`;
        }).join('')}
      `;
    } else if (match.mode === 'dealer') {
      const dealerScore = live.finalScores[st.dealerId] || 0;
      modeHtml = `
        <div class="card card-dealer">
          <div style="font-size:11px;font-weight:800;color:var(--dealer)">NHÀ CÁI (chạm để đổi Cái)</div>
          <div class="hscroll">
            ${activePlayers.map((p) => `
              <button class="chip dense ${p.playerId === st.dealerId ? 'neg' : ''}" style="${p.playerId === st.dealerId ? 'background:var(--dealer);color:#fff;border-color:var(--dealer)' : ''}" data-dealer-p="${p.playerId}" type="button">${esc(p.name)}</button>
            `).join('')}
          </div>
          <div class="between">
            <span style="font-size:12px;color:var(--dealer)">Tổng Nhà cái (tự tính)</span>
            <strong class="tnum ${dealerScore >= 0 ? 'pos' : 'neg'}" style="font-size:20px">${fmt(dealerScore, { signed: true })}</strong>
          </div>
        </div>
        ${activePlayers.filter((p) => p.playerId !== st.dealerId).map((p) => {
          const e = st.dealerEntries[p.playerId] || { outcome: 'draw', stake: st.stake, multiplier: 1 };
          const sc = live.finalScores[p.playerId] || 0;
          return `
            <div class="card" style="padding:10px 12px">
              <div class="row">
                ${avatarHtml(p.name, p.avatarUri, p.colorHex, 32)}
                <strong style="flex:1">${esc(p.name)}</strong>
                <strong class="tnum ${sc > 0 ? 'pos' : sc < 0 ? 'neg' : 'sec'}">${fmt(sc, { signed: true })}</strong>
              </div>
              <div class="outcome-row">
                ${XI_LACH_OUTCOMES.map((o) => `<button class="outcome-btn ${e.outcome === o.id ? o.id : ''}" data-out-p="${p.playerId}" data-out="${o.id}" type="button">${o.label}</button>`).join('')}
                ${[1, 2, 3].map((m) => `<button class="mult-btn ${(e.multiplier || 1) === m ? 'active' : ''}" data-mult-p="${p.playerId}" data-mult="${m}" type="button">×${m}</button>`).join('')}
              </div>
              ${quickChipsHtml(`seat_${p.playerId}`, e.stake ?? st.stake, { dense: true })}
            </div>`;
        }).join('')}
      `;
    } else {
      modeHtml = `
        <strong>Nhập điểm từng người (+ / −)</strong>
        ${activePlayers.map((p) => {
          const v = Number(st.customScores[p.playerId] || 0);
          return `
            <div class="card" style="padding:10px 12px">
              <div class="row">
                ${avatarHtml(p.name, p.avatarUri, p.colorHex, 32)}
                <strong style="flex:1">${esc(p.name)}</strong>
                <button class="chip dense ${v < 0 ? 'neg' : 'pos'}" data-sign-p="${p.playerId}" type="button">${v < 0 ? '−' : '+'}</button>
                <input class="input tnum" style="width:94px;min-height:36px;text-align:right" inputmode="numeric" placeholder="0" value="${v === 0 ? '' : Math.abs(v)}" data-cust-p="${p.playerId}" />
              </div>
              ${quickChipsHtml(`cust_${p.playerId}`, Math.abs(v), { dense: true, allowAdd: true })}
            </div>`;
        }).join('')}
      `;
    }

    const sheet = openModal(`
      <div class="modal-head">
        <button class="icon-btn" id="mClose" type="button">${ICON.close()}</button>
        <h3>${editingRound ? `Sửa ván #${editingRound.roundNumber}` : `Ghi ván #${match.summary.roundCount + 1}`}</h3>
        <span class="badge ${live.isBalanced ? 'b-pos' : 'b-warn'}">${live.isBalanced ? 'Tổng: 0' : `Lệch ${fmt(live.netSum, { signed: true })}`}</span>
      </div>
      <div class="modal-body">
        ${allPlayers.length > 2 ? `
          <div style="font-size:12px;font-weight:700;color:var(--text-sec)">Tham gia (${st.activeIds.length}/${allPlayers.length})</div>
          <div class="hscroll">
            ${allPlayers.map((p) => `<button class="chip dense ${st.activeIds.includes(p.playerId) ? 'active' : ''}" data-act-p="${p.playerId}" type="button">${esc(p.name)}</button>`).join('')}
          </div>
        ` : ''}

        ${match.mode !== 'custom' ? `
          <div class="between">
            <strong>${match.mode === 'counting' ? 'Mức mỗi lá' : match.mode === 'dealer' ? 'Mức chung mỗi tụ' : 'Mức cơ bản'}</strong>
            <strong class="tnum" style="color:var(--primary)">${fmt(st.stake, { unit: match.unitLabel })}</strong>
          </div>
          ${quickChipsHtml('reStake', st.stake)}
        ` : ''}

        ${modeHtml}

        ${match.useKitty ? `
          <div class="card card-kitty" style="padding:10px 12px">
            <div class="between"><strong style="color:var(--gold)">Quỹ bàn ván này</strong><strong class="tnum" style="color:var(--gold)">${fmt(st.kittyAmount)}</strong></div>
            ${quickChipsHtml('reKitty', st.kittyAmount, { dense: true })}
          </div>
        ` : ''}

        <div class="between">
          <strong>Sự kiện đặc biệt (${st.events.length})</strong>
          <button class="chip dense active" id="toggleEvBtn" type="button">${st.showEvForm ? 'Ẩn' : '+ Thêm sự kiện'}</button>
        </div>
        ${st.events.map((ev, i) => `
          <div class="card card-row" style="padding:8px 12px">
            <span style="flex:1;font-size:12px"><strong>${esc(ev.label)}</strong>: ${ev.kind === 'all_to_one' ? `Cả làng → ${esc(nameMap[ev.toId])}` : ev.kind === 'one_to_all' ? `${esc(nameMap[ev.fromId])} → Cả làng` : `${esc(nameMap[ev.fromId])} → ${esc(nameMap[ev.toId])}`} (${fmt(ev.amount)})</span>
            <button class="icon-btn" style="width:28px;height:28px;color:var(--negative)" data-rm-ev="${i}" type="button">${ICON.close('ico ico-sm')}</button>
          </div>
        `).join('')}
        ${st.showEvForm ? `
          <div class="card" style="border-color:var(--primary)">
            <div class="hscroll">
              ${SPECIAL_EVENT_TEMPLATES.tien_len.map((tpl) => `<button class="chip dense ${st.evLabel === tpl.label ? 'active' : ''}" data-tpl="${esc(tpl.label)}" data-tkind="${tpl.kind}" type="button">${esc(tpl.label)}</button>`).join('')}
            </div>
            ${st.evKind !== 'all_to_one' ? `<div style="font-size:11px;color:var(--text-sec)">Người trả:</div><div class="hscroll">${activePlayers.map((p) => `<button class="chip dense ${st.evFrom === p.playerId ? 'neg' : ''}" data-ev-from="${p.playerId}" type="button">${esc(p.name)}</button>`).join('')}</div>` : ''}
            ${st.evKind !== 'one_to_all' ? `<div style="font-size:11px;color:var(--text-sec)">Người nhận:</div><div class="hscroll">${activePlayers.map((p) => `<button class="chip dense ${st.evTo === p.playerId ? 'pos' : ''}" data-ev-to="${p.playerId}" type="button">${esc(p.name)}</button>`).join('')}</div>` : ''}
            ${quickChipsHtml('reEvAmt', st.evAmount, { dense: true })}
            <button class="btn btn-primary btn-sm" id="addEvConfirm" type="button">Áp dụng (${fmt(st.evAmount)})</button>
          </div>
        ` : ''}

        <input class="input" id="reNote" placeholder="Ghi chú ngắn cho ván này (tùy chọn)..." value="${esc(st.note)}" />
      </div>
      <div class="modal-foot">
        <button class="btn btn-primary btn-block" id="reSave" type="button">${editingRound ? 'Lưu chỉnh sửa' : 'Lưu ván chơi'}</button>
      </div>
    `);

    sheet.querySelector('#mClose').onclick = closeModal;
    sheet.querySelector('#reNote').oninput = (e) => { st.note = e.target.value; };
    sheet.querySelector('#toggleEvBtn').onclick = () => { st.showEvForm = !st.showEvForm; draw(); };
    if (match.mode !== 'custom') bindQuickChips(sheet, 'reStake', (v) => { st.stake = v; draw(); }, { getVal: () => st.stake });
    if (match.useKitty) bindQuickChips(sheet, 'reKitty', (v) => { st.kittyAmount = v; draw(); }, { getVal: () => st.kittyAmount });

    sheet.querySelectorAll('[data-act-p]').forEach((b) => {
      b.onclick = () => {
        const pid = b.dataset.actP;
        st.activeIds = st.activeIds.includes(pid) ? st.activeIds.filter((x) => x !== pid) : [...st.activeIds, pid];
        draw();
      };
    });
    sheet.querySelectorAll('[data-rank-p]').forEach((el) => {
      el.onclick = () => {
        const pid = el.dataset.rankP;
        st.rankOrder = st.rankOrder.includes(pid) ? st.rankOrder.filter((x) => x !== pid) : [...st.rankOrder, pid];
        draw();
      };
    });
    sheet.querySelectorAll('[data-win-p]').forEach((b) => { b.onclick = () => { st.winnerId = b.dataset.winP; draw(); }; });
    sheet.querySelectorAll('[data-cong-p]').forEach((b) => {
      b.onclick = () => {
        const pid = b.dataset.congP;
        st.congIds = st.congIds.includes(pid) ? st.congIds.filter((x) => x !== pid) : [...st.congIds, pid];
        draw();
      };
    });
    sheet.querySelectorAll('[data-card-p]').forEach((inp) => {
      inp.onchange = () => { st.cardsMap[inp.dataset.cardP] = parseCustomNumberInput(inp.value); draw(); };
    });
    sheet.querySelectorAll('[data-dealer-p]').forEach((b) => { b.onclick = () => { st.dealerId = b.dataset.dealerP; draw(); }; });
    sheet.querySelectorAll('[data-out-p]').forEach((b) => {
      b.onclick = () => {
        const pid = b.dataset.outP;
        st.dealerEntries[pid] = { stake: st.stake, multiplier: 1, ...st.dealerEntries[pid], outcome: b.dataset.out };
        draw();
      };
    });
    sheet.querySelectorAll('[data-mult-p]').forEach((b) => {
      b.onclick = () => {
        const pid = b.dataset.multP;
        st.dealerEntries[pid] = { outcome: 'draw', stake: st.stake, multiplier: 1, ...st.dealerEntries[pid], multiplier: Number(b.dataset.mult) };
        draw();
      };
    });
    if (match.mode === 'dealer') {
      activePlayers.filter((p) => p.playerId !== st.dealerId).forEach((p) => {
        bindQuickChips(sheet, `seat_${p.playerId}`, (v) => {
          st.dealerEntries[p.playerId] = { outcome: 'draw', stake: st.stake, multiplier: 1, ...st.dealerEntries[p.playerId], stake: v };
          draw();
        }, { getVal: () => st.dealerEntries[p.playerId]?.stake ?? st.stake });
      });
    }
    if (match.mode === 'custom') {
      sheet.querySelectorAll('[data-sign-p]').forEach((b) => {
        b.onclick = () => { const pid = b.dataset.signP; st.customScores[pid] = -(Number(st.customScores[pid]) || 0); draw(); };
      });
      sheet.querySelectorAll('[data-cust-p]').forEach((inp) => {
        inp.onchange = () => {
          const pid = inp.dataset.custP;
          const prev = Number(st.customScores[pid] || 0);
          const mag = Math.abs(parseCustomNumberInput(inp.value));
          st.customScores[pid] = prev < 0 ? -mag : mag;
          draw();
        };
      });
      activePlayers.forEach((p) => {
        bindQuickChips(sheet, `cust_${p.playerId}`, (mag) => {
          const prev = Number(st.customScores[p.playerId] || 0);
          st.customScores[p.playerId] = prev < 0 ? -mag : mag;
          draw();
        }, { allowAdd: true, getVal: () => Math.abs(Number(st.customScores[p.playerId] || 0)) });
      });
    }
    sheet.querySelectorAll('[data-rm-ev]').forEach((b) => { b.onclick = () => { st.events.splice(Number(b.dataset.rmEv), 1); draw(); }; });
    if (st.showEvForm) {
      sheet.querySelectorAll('[data-tpl]').forEach((b) => { b.onclick = () => { st.evLabel = b.dataset.tpl; st.evKind = b.dataset.tkind; draw(); }; });
      sheet.querySelectorAll('[data-ev-from]').forEach((b) => { b.onclick = () => { st.evFrom = b.dataset.evFrom; draw(); }; });
      sheet.querySelectorAll('[data-ev-to]').forEach((b) => { b.onclick = () => { st.evTo = b.dataset.evTo; draw(); }; });
      bindQuickChips(sheet, 'reEvAmt', (v) => { st.evAmount = v; draw(); }, { getVal: () => st.evAmount });
      sheet.querySelector('#addEvConfirm').onclick = () => {
        if (st.evAmount <= 0) return showToast('Chọn mức tiền sự kiện > 0', 'warning');
        if (st.evKind === 'pair' && st.evFrom === st.evTo) return showToast('Người trả và nhận phải khác nhau.', 'warning');
        st.events.push({ kind: st.evKind, label: st.evLabel, fromId: st.evFrom, toId: st.evTo, amount: st.evAmount });
        st.showEvForm = false;
        draw();
      };
    }

    sheet.querySelector('#reSave').onclick = () => {
      if (live.error) return showToast(live.error, 'error');
      if (st.activeIds.length < 2) return showToast('Cần ít nhất 2 người tham gia.', 'warning');
      if (editingRound && hasDebtsForMatch(match.id)) {
        if (!confirm('Bàn này đã đẩy sang Sổ nợ! Sửa ván cũ sẽ làm lệch so với công nợ đã chốt. Vẫn lưu sửa?')) return;
      }
      const rawM = db.matches.find((x) => x.id === match.id);
      if (editingRound) {
        const target = db.rounds.find((x) => x.id === editingRound.id);
        const prevScores = { ...target.finalScores };
        Object.assign(target, {
          dealerPlayerId: match.mode === 'dealer' ? st.dealerId : null,
          activePlayerIds: [...st.activeIds],
          baseScores: live.baseScores,
          baseInput: live.baseInput,
          kittyAmount: match.useKitty ? st.kittyAmount : 0,
          events: live.events,
          finalScores: live.finalScores,
          netSum: live.netSum,
          note: st.note.trim(),
          updatedAt: nowIso(),
        });
        pushAudit(db, {
          entityType: 'round',
          entityId: target.id,
          matchId: match.id,
          action: 'edit',
          summary: buildRoundEditSummary(target.roundNumber, prevScores, live.finalScores, nameMap, db.settings.compactNumbers),
        });
      } else {
        const maxNum = db.rounds.filter((r) => r.matchId === match.id).reduce((mx, r) => Math.max(mx, r.roundNumber || 0), 0);
        const r = {
          id: uid('rnd'),
          matchId: match.id,
          roundNumber: maxNum + 1,
          gameType: match.gameType,
          dealerPlayerId: match.mode === 'dealer' ? st.dealerId : null,
          activePlayerIds: [...st.activeIds],
          baseScores: live.baseScores,
          baseInput: live.baseInput,
          kittyAmount: match.useKitty ? st.kittyAmount : 0,
          events: live.events,
          finalScores: live.finalScores,
          netSum: live.netSum,
          note: st.note.trim(),
          isDeleted: false,
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };
        db.rounds.push(r);
        pushAudit(db, { entityType: 'round', entityId: r.id, matchId: match.id, action: 'create', summary: `Ghi ván #${r.roundNumber}${st.note.trim() ? ` (${st.note.trim()})` : ''}` });
      }
      if (rawM) {
        if (match.mode === 'dealer') rawM.dealerPlayerId = st.dealerId;
        rawM.updatedAt = nowIso();
      }
      saveDb(db);
      closeModal();
      render();
      showToast(editingRound ? 'Đã cập nhật ván chơi' : 'Đã lưu ván mới!', 'success');
    };
  }
  draw();
}

// ---------- MATCH SUMMARY & SHARE PNG ----------
function openMatchSummaryModal(matchId) {
  const match = getMatchFull(matchId);
  if (!match) return;
  const leaders = match.summary.leaderboard;
  const settlement = computeSettlement(leaders);
  const g = getGameType(match.gameType);

  const sheet = openModal(`
    <div class="modal-head"><h3>Chốt sổ &amp; Chia sẻ</h3><button class="icon-btn" id="mClose" type="button">${ICON.close()}</button></div>
    <div class="modal-body">
      <div class="card" style="text-align:center;align-items:center;gap:4px;background:var(--bg)">
        <span class="sec-label" style="margin:0">GHI ĐIỂM BÀI PRO</span>
        <h3 style="margin:2px 0 0;font-size:18px;letter-spacing:-0.015em">${esc(match.title)}</h3>
        <div class="muted" style="font-size:12px">${esc(g.name)} · ${match.summary.roundCount} ván</div>
      </div>

      <div class="card">
        <strong>Bảng xếp hạng</strong>
        ${leaders.map((p) => `
          <div class="row" style="padding:5px 0;border-bottom:1px solid var(--border)">
            <strong style="width:26px;color:${p.rank === 1 ? 'var(--gold)' : 'var(--text-muted)'}">#${p.rank}</strong>
            ${avatarHtml(p.name, p.avatarUri, p.colorHex, 30)}
            <strong style="flex:1">${esc(p.name)}</strong>
            <strong class="tnum ${p.totalScore > 0 ? 'pos' : p.totalScore < 0 ? 'neg' : ''}">${fmt(p.totalScore, { signed: true, unit: match.unitLabel })}</strong>
          </div>
        `).join('')}
      </div>

      ${settlement.transfers.length > 0 ? `
        <div class="card">
          <strong>Đối trừ tối giản</strong>
          ${settlement.transfers.map((t) => `<div style="font-size:13px">${esc(t.fromName)} → ${esc(t.toName)}: <strong class="tnum" style="color:var(--primary)">${fmt(t.amount, { unit: match.unitLabel })}</strong></div>`).join('')}
        </div>
      ` : ''}

      <div class="row">
        <button class="btn btn-outline" id="sumCopy" style="flex:1" type="button">${ICON.copy('ico ico-sm')} Copy tóm tắt</button>
        <button class="btn btn-primary" id="sumPng" style="flex:1" type="button">${ICON.image('ico ico-sm')} Xuất ảnh PNG</button>
      </div>
      <button class="btn btn-gold btn-block" id="sumPush" type="button">${ICON.wallet('ico ico-sm')} Đẩy sang Sổ nợ &amp; Kết thúc</button>
      ${match.status === 'in_progress' ? `<button class="btn btn-soft btn-block" id="sumFinish" type="button">Chỉ kết thúc bàn</button>` : ''}
    </div>
  `);

  sheet.querySelector('#mClose').onclick = closeModal;
  sheet.querySelector('#sumCopy').onclick = () => {
    const lines = [
      `🎯 ${match.title} (${match.summary.roundCount} ván)`,
      ...leaders.map((p) => `#${p.rank} ${p.name}: ${fmt(p.totalScore, { signed: true, unit: match.unitLabel })}`),
    ];
    if (settlement.transfers.length) {
      lines.push('', '💰 Chốt sổ tối giản:');
      settlement.transfers.forEach((t) => lines.push(`• ${t.fromName} → ${t.toName}: ${fmt(t.amount, { unit: match.unitLabel })}`));
    }
    copyText(lines.join('\n'), 'Đã copy bảng điểm chuẩn Zalo!');
  };

  sheet.querySelector('#sumPng').onclick = async () => {
    const blob = await generateSummaryPngBlob({ match, gameName: g.name, leaders, settlement, compact: db.settings.compactNumbers });
    if (!blob) return showToast('Không tạo được ảnh PNG.', 'error');
    const file = new File([blob], `bang-diem-${Date.now()}.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: match.title });
        return;
      } catch { /* fallback download */ }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast('Đã tải ảnh PNG bảng điểm!', 'success');
  };

  sheet.querySelector('#sumPush').onclick = () => {
    if (settlement.transfers.length === 0) return showToast('Không có chênh lệch để ghi nợ.', 'info');
    if (hasDebtsForMatch(match.id)) {
      if (!confirm('Bàn này đã đẩy sang Sổ nợ rồi. Bạn có chắc muốn tạo thêm một lượt nữa?')) return;
    }
    for (const t of settlement.transfers) {
      const d = {
        id: uid('dbt'),
        sourceMatchId: match.id,
        fromPlayerId: t.fromPlayerId,
        toPlayerId: t.toPlayerId,
        principalAmount: t.amount,
        unitLabel: match.unitLabel,
        statusOverride: null,
        voidReason: '',
        note: `Chốt bàn: ${match.title}`,
        isDeleted: false,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      db.debts.push(d);
      pushAudit(db, { entityType: 'debt', entityId: d.id, matchId: match.id, action: 'create', summary: `Ghi nợ ${t.fromName} → ${t.toName}: ${fmt(t.amount)}` });
    }
    const rawM = db.matches.find((x) => x.id === match.id);
    if (rawM) { rawM.status = 'finished'; rawM.finishedAt = nowIso(); rawM.updatedAt = nowIso(); }
    saveDb(db);
    closeModal();
    currentMatchId = null;
    currentTab = 'debts';
    render();
    showToast(`Đã đẩy ${settlement.transfers.length} khoản sang Sổ nợ!`, 'success');
  };

  const finBtn = sheet.querySelector('#sumFinish');
  if (finBtn) {
    finBtn.onclick = () => {
      const rawM = db.matches.find((x) => x.id === match.id);
      if (rawM) { rawM.status = 'finished'; rawM.finishedAt = nowIso(); rawM.updatedAt = nowIso(); }
      pushAudit(db, { entityType: 'match', entityId: match.id, matchId: match.id, action: 'finish', summary: 'Chốt kết thúc bàn chơi' });
      saveDb(db);
      closeModal();
      render();
      showToast('Đã chốt kết thúc bàn', 'success');
    };
  }
}

// ---------- TAB 2: DEBT LEDGER ----------
function renderDebts(root) {
  const debts = getDebtsFull(false);
  const me = getMePlayer();
  const pMap = getPlayerMap();
  const sum = computeLedgerSummary(debts, me?.id || null);
  const offsets = findPairwiseOffsetSuggestions(debts);
  const filtered = debtFilter === 'all' ? debts : debts.filter((d) => d.status === debtFilter);

  const badgeClass = (s) => s === DEBT_STATUS.PAID ? 'b-pos' : s === DEBT_STATUS.PARTIAL ? 'b-warn' : s === DEBT_STATUS.VOIDED ? 'b-muted' : 'b-neg';

  root.innerHTML = `
    <div class="top-row">
      <div>
        <h1 class="page-title">Ghi nợ</h1>
        <div class="page-sub">${me ? `Theo hồ sơ ${esc(me.name)}` : 'Chọn 1 người là "Tôi" ở mục Người chơi'}</div>
      </div>
      <button class="icon-btn primary-fill" id="addDebtBtn" aria-label="Ghi nợ mới" type="button">${ICON.plus()}</button>
    </div>

    <div class="kpi-strip">
      <div class="kpi-cell">
        <div class="kpi-lbl">Ai nợ tôi</div>
        <div class="kpi-val ${sum.receivable > 0 ? 'pos' : ''}">${fmt(sum.receivable, { unit: db.settings.defaultUnitLabel })}</div>
      </div>
      <div class="kpi-divider"></div>
      <div class="kpi-cell">
        <div class="kpi-lbl">Tôi nợ ai</div>
        <div class="kpi-val ${sum.payable > 0 ? 'neg' : ''}">${fmt(sum.payable, { unit: db.settings.defaultUnitLabel })}</div>
      </div>
    </div>

    <div class="between" style="padding:0 4px;font-size:12px">
      <span class="sec">Đã thu: <strong class="tnum">${fmt(sum.collected)}</strong></span>
      <span class="muted">Đang mở: ${sum.openCount + sum.partialCount} · Đã hủy: ${sum.voidedCount}</span>
    </div>

    ${offsets.length > 0 ? `
      <div class="card card-row card-kitty" style="padding:10px 12px;font-size:12px;color:var(--gold)">
        ⇄ Có ${offsets.length} cặp nợ ngược chiều có thể cấn trừ (${esc(pMap[offsets[0].playerA]?.name)} ↔ ${esc(pMap[offsets[0].playerB]?.name)}: ${fmt(offsets[0].offsetAmount)}).
      </div>
    ` : ''}

    <div class="hscroll">
      ${[
        ['all', 'Tất cả'], [DEBT_STATUS.UNPAID, 'Chưa trả'], [DEBT_STATUS.PARTIAL, 'Trả 1 phần'],
        [DEBT_STATUS.PAID, 'Đã trả'], [DEBT_STATUS.VOIDED, 'Đã hủy'],
      ].map(([id, lbl]) => `<button class="chip ${debtFilter === id ? 'active' : ''}" data-df="${id}" type="button">${lbl}</button>`).join('')}
    </div>

    ${filtered.length === 0
      ? `<div class="group"><div class="empty"><strong>Chưa có khoản nợ nào</strong><span>Chốt sổ bàn chơi hoặc bấm dấu + để ghi nợ mới.</span></div></div>`
      : filtered.map((d) => {
          const f = pMap[d.fromPlayerId];
          const t = pMap[d.toPlayerId];
          return `
            <div class="card" data-open-debt="${d.id}" style="cursor:pointer">
              <div class="between">
                <div class="row">${avatarHtml(f?.name || '?', f?.avatarUri, f?.colorHex, 30)}<span>→</span>${avatarHtml(t?.name || '?', t?.avatarUri, t?.colorHex, 30)}</div>
                <span class="badge ${badgeClass(d.status)}">${DEBT_STATUS_LABELS[d.status]}</span>
              </div>
              <div class="between">
                <div style="min-width:0">
                  <strong>${esc(f?.name || '?')} → ${esc(t?.name || '?')}</strong>
                  ${d.note ? `<div class="muted" style="font-size:11px">${esc(d.note)}</div>` : ''}
                </div>
                <div style="text-align:right">
                  <strong class="tnum ${d.status === DEBT_STATUS.PAID ? 'pos' : d.status === DEBT_STATUS.PARTIAL ? '' : 'neg'}">${fmt(d.status === DEBT_STATUS.PAID ? d.principalAmount : d.remainingAmount, { unit: d.unitLabel })}</strong>
                  ${d.status === DEBT_STATUS.PARTIAL ? `<div class="muted" style="font-size:11px">/ ${fmt(d.principalAmount)}</div>` : ''}
                </div>
              </div>
              ${d.status === DEBT_STATUS.PARTIAL ? `<div class="progress"><div style="width:${Math.round(d.progress * 100)}%"></div></div>` : ''}
              ${(d.status === DEBT_STATUS.UNPAID || d.status === DEBT_STATUS.PARTIAL) ? `
                <div class="between"><span class="muted" style="font-size:11px">Chạm để trả góp / sửa / nhắc nợ</span><button class="chip dense pos" data-qpay="${d.id}" type="button">Trả đủ</button></div>
              ` : ''}
            </div>
          `;
        }).join('')}
  `;

  document.getElementById('addDebtBtn').onclick = openAddDebtModal;
  root.querySelectorAll('[data-df]').forEach((b) => { b.onclick = () => { debtFilter = b.dataset.df; render(); }; });
  root.querySelectorAll('[data-qpay]').forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      const d = debts.find((x) => x.id === b.dataset.qpay);
      if (!d || d.remainingAmount <= 0) return;
      db.repayments.push({ id: uid('rpy'), debtId: d.id, amount: d.remainingAmount, methodNote: 'Trả đủ nhanh', paidAt: nowIso(), isDeleted: false });
      const raw = db.debts.find((x) => x.id === d.id);
      if (raw) raw.updatedAt = nowIso();
      pushAudit(db, { entityType: 'repayment', entityId: d.id, action: 'repay', summary: `Trả đủ nhanh ${fmt(d.remainingAmount)}` });
      saveDb(db);
      render();
      showToast('Đã đánh dấu Đã trả đủ!', 'success');
    };
  });
  root.querySelectorAll('[data-open-debt]').forEach((el) => {
    el.onclick = () => openDebtDetailModal(el.dataset.openDebt);
  });
}

function openAddDebtModal() {
  const players = getPlayers();
  if (players.length < 2) {
    showToast('Thêm ít nhất 2 người chơi ở tab Người chơi trước.', 'warning');
    currentTab = 'players';
    render();
    return;
  }
  const me = getMePlayer();
  let st = {
    toId: me?.id || players[0].id,
    fromId: players.find((p) => p.id !== (me?.id || players[0].id)).id,
    amount: db.settings.defaultStake || 10000,
    note: '',
  };
  function draw() {
    const pMap = getPlayerMap();
    const sheet = openModal(`
      <div class="modal-head"><h3>Ghi nợ mới</h3><button class="icon-btn" id="mClose" type="button">${ICON.close()}</button></div>
      <div class="modal-body">
        <div class="sec-label" style="margin:0">Người nợ (phải trả)</div>
        <div class="hscroll">${players.map((p) => `<button class="chip dense ${st.fromId === p.id ? 'neg' : ''}" data-from="${p.id}" type="button">${esc(p.name)}${p.isMe ? ' (Tôi)' : ''}</button>`).join('')}</div>
        <div class="sec-label" style="margin:0">Người nhận</div>
        <div class="hscroll">${players.map((p) => `<button class="chip dense ${st.toId === p.id ? 'pos' : ''}" data-to="${p.id}" type="button">${esc(p.name)}${p.isMe ? ' (Tôi)' : ''}</button>`).join('')}</div>
        <div class="between"><strong>Số tiền / điểm nợ</strong><strong class="tnum" style="color:var(--primary);font-size:18px">${fmt(st.amount, { unit: db.settings.defaultUnitLabel })}</strong></div>
        ${quickChipsHtml('adAmt', st.amount)}
        <input class="input" id="adNote" placeholder="Ghi chú (vd: Bàn Xì Lách tối qua)" value="${esc(st.note)}" />
      </div>
      <div class="modal-foot">
        <button class="btn btn-primary btn-block" id="adSave" type="button">Lưu ghi nợ</button>
      </div>
    `);
    sheet.querySelector('#mClose').onclick = closeModal;
    sheet.querySelector('#adNote').oninput = (e) => { st.note = e.target.value; };
    sheet.querySelectorAll('[data-from]').forEach((b) => { b.onclick = () => { st.fromId = b.dataset.from; draw(); }; });
    sheet.querySelectorAll('[data-to]').forEach((b) => { b.onclick = () => { st.toId = b.dataset.to; draw(); }; });
    bindQuickChips(sheet, 'adAmt', (v) => { st.amount = v; draw(); }, { getVal: () => st.amount });
    sheet.querySelector('#adSave').onclick = () => {
      if (st.fromId === st.toId) return showToast('Chọn 2 người khác nhau.', 'warning');
      if (st.amount <= 0) return showToast('Số tiền phải > 0.', 'warning');
      const d = {
        id: uid('dbt'), sourceMatchId: null, fromPlayerId: st.fromId, toPlayerId: st.toId,
        principalAmount: st.amount, unitLabel: db.settings.defaultUnitLabel || 'đ',
        statusOverride: null, voidReason: '', note: st.note.trim(), isDeleted: false,
        createdAt: nowIso(), updatedAt: nowIso(),
      };
      db.debts.push(d);
      pushAudit(db, { entityType: 'debt', entityId: d.id, action: 'create', summary: `Ghi nợ ${pMap[st.fromId]?.name} → ${pMap[st.toId]?.name}: ${fmt(st.amount)}` });
      saveDb(db);
      closeModal();
      render();
      showToast('Đã ghi khoản nợ mới!', 'success');
    };
  }
  draw();
}

function openDebtDetailModal(debtId) {
  let payAmt = 0;
  let payNote = 'Chuyển khoản';
  let editMode = false;

  function draw() {
    const raw = db.debts.find((x) => x.id === debtId);
    if (!raw || raw.isDeleted) { closeModal(); render(); return; }
    const d = computeDebtView(raw, db.repayments);
    const pMap = getPlayerMap();
    const f = pMap[d.fromPlayerId];
    const t = pMap[d.toPlayerId];

    const sheet = openModal(`
      <div class="modal-head">
        <h3>Chi tiết công nợ</h3>
        <button class="icon-btn" id="ddEdit" type="button">${ICON.edit('ico ico-sm')}</button>
        <button class="icon-btn" id="ddDel" style="color:var(--negative)" type="button">${ICON.trash('ico ico-sm')}</button>
        <button class="icon-btn" id="mClose" type="button">${ICON.close()}</button>
      </div>
      <div class="modal-body">
        <div class="card" style="text-align:center">
          <div class="row" style="justify-content:center;gap:18px">
            <div>${avatarHtml(f?.name || '?', f?.avatarUri, f?.colorHex, 44)}<div style="font-weight:700;font-size:12px">${esc(f?.name)}</div></div>
            <span style="font-size:20px;color:var(--text-muted)">→</span>
            <div>${avatarHtml(t?.name || '?', t?.avatarUri, t?.colorHex, 44)}<div style="font-weight:700;font-size:12px">${esc(t?.name)}</div></div>
          </div>
          <div class="tnum" style="font-size:28px;font-weight:800;color:${d.remainingAmount === 0 ? 'var(--positive)' : 'var(--negative)'}">
            ${d.status === DEBT_STATUS.VOIDED ? 'Đã hủy / Tha' : fmt(d.remainingAmount, { unit: d.unitLabel })}
          </div>
          <div class="sec" style="font-size:12px">${DEBT_STATUS_LABELS[d.status]} · Đã trả ${fmt(d.paidAmount)} / ${fmt(d.principalAmount)}</div>
          <div class="progress"><div style="width:${Math.round(d.progress * 100)}%"></div></div>
        </div>

        ${editMode ? `
          <div class="card" style="border-color:var(--primary)">
            <strong>Sửa số nợ gốc</strong>
            <input class="input tnum" id="ddNewAmt" type="number" inputmode="numeric" value="${d.principalAmount}" />
            <input class="input" id="ddNewNote" placeholder="Ghi chú..." value="${esc(d.note)}" />
            <button class="btn btn-primary btn-sm" id="ddSaveEdit" type="button">Lưu chỉnh sửa</button>
          </div>
        ` : ''}

        ${(d.status !== DEBT_STATUS.PAID && d.status !== DEBT_STATUS.VOIDED) ? `
          <div class="card">
            <div class="between"><strong>Ghi nhận đã trả</strong><strong class="pos tnum">${fmt(payAmt, { unit: d.unitLabel })}</strong></div>
            ${quickChipsHtml('ddPay', payAmt, { allowAdd: true, maxAmount: d.remainingAmount, fullLabel: 'Trả đủ' })}
            <input class="input" id="ddPayNote" value="${esc(payNote)}" placeholder="Ghi chú (CK, tiền mặt, cấn trừ...)" />
            <button class="btn btn-positive btn-sm" id="ddPayBtn" type="button">Xác nhận đã trả</button>
          </div>
        ` : ''}

        <div class="row">
          <button class="btn btn-outline btn-sm" id="ddRemind" style="flex:1" type="button">${ICON.copy('ico ico-sm')} Copy nhắc nợ</button>
          <button class="btn btn-soft btn-sm" id="ddVoid" style="flex:1" type="button">${d.status === DEBT_STATUS.VOIDED ? 'Bỏ hủy nợ' : 'Tha / Hủy nợ'}</button>
        </div>

        <strong style="margin-top:4px">Lịch sử các lần trả (${d.repayments.length})</strong>
        ${d.repayments.length === 0 ? '<div class="muted" style="font-size:12px">Chưa có lần trả nào.</div>' : d.repayments.map((rp) => `
          <div class="card card-row" style="padding:10px 12px">
            <div style="flex:1"><strong class="pos tnum">+${fmt(rp.amount, { unit: d.unitLabel })}</strong><div class="muted" style="font-size:11px">${esc(rp.methodNote)} · ${formatDateShort(rp.paidAt)}</div></div>
            <button class="icon-btn" style="width:32px;height:32px;color:var(--negative)" data-del-rp="${rp.id}" type="button">${ICON.trash('ico ico-sm')}</button>
          </div>
        `).join('')}
      </div>
    `);

    sheet.querySelector('#mClose').onclick = closeModal;
    sheet.querySelector('#ddEdit').onclick = () => { editMode = !editMode; draw(); };
    sheet.querySelector('#ddRemind').onclick = () => copyText(buildDebtReminderText(d, f?.name || 'Bạn', t?.name || 'mình', db.settings.compactNumbers), 'Đã copy tin nhắn nhắc nợ!');
    sheet.querySelector('#ddVoid').onclick = () => {
      if (d.status === DEBT_STATUS.VOIDED) raw.statusOverride = null;
      else {
        if (!confirm('Tha / Hủy khoản nợ này? (Không tính vào Đã thu thực tế)')) return;
        raw.statusOverride = DEBT_STATUS.VOIDED;
        pushAudit(db, { entityType: 'debt', entityId: raw.id, action: 'void', summary: `Tha / Hủy nợ ${f?.name} → ${t?.name}` });
      }
      raw.updatedAt = nowIso();
      saveDb(db);
      draw();
      render();
    };
    sheet.querySelector('#ddDel').onclick = () => {
      if (!confirm('Chuyển khoản nợ vào Thùng rác?')) return;
      raw.isDeleted = true;
      raw.deletedAt = nowIso();
      pushAudit(db, { entityType: 'debt', entityId: raw.id, action: 'delete', summary: `Xóa tạm khoản nợ ${f?.name} → ${t?.name}` });
      saveDb(db);
      closeModal();
      render();
      showToast('Đã chuyển vào Thùng rác', 'info');
    };
    if (editMode) {
      sheet.querySelector('#ddSaveEdit').onclick = () => {
        const nextAmt = parseCustomNumberInput(sheet.querySelector('#ddNewAmt').value);
        if (nextAmt <= 0) return showToast('Số tiền phải > 0.', 'warning');
        pushAudit(db, { entityType: 'debt', entityId: raw.id, action: 'edit', summary: buildDebtEditSummary(f?.name, t?.name, raw.principalAmount, nextAmt, db.settings.compactNumbers) });
        raw.principalAmount = nextAmt;
        raw.note = sheet.querySelector('#ddNewNote').value.trim();
        raw.updatedAt = nowIso();
        saveDb(db);
        editMode = false;
        draw();
        render();
        showToast('Đã cập nhật khoản nợ', 'success');
      };
    }
    if (d.status !== DEBT_STATUS.PAID && d.status !== DEBT_STATUS.VOIDED) {
      sheet.querySelector('#ddPayNote').oninput = (e) => { payNote = e.target.value; };
      bindQuickChips(sheet, 'ddPay', (v) => { payAmt = v; draw(); }, { allowAdd: true, maxAmount: d.remainingAmount, getVal: () => payAmt });
      sheet.querySelector('#ddPayBtn').onclick = () => {
        const chk = validateRepayment(d, payAmt);
        if (!chk.ok) return showToast(chk.error, 'warning');
        db.repayments.push({ id: uid('rpy'), debtId: d.id, amount: chk.amount, methodNote: payNote.trim() || 'Đã trả', paidAt: nowIso(), isDeleted: false });
        raw.updatedAt = nowIso();
        pushAudit(db, { entityType: 'repayment', entityId: d.id, action: 'repay', summary: `Ghi nhận đã trả ${fmt(chk.amount)} (${payNote.trim()})` });
        payAmt = 0;
        saveDb(db);
        draw();
        render();
        showToast('Đã ghi nhận thanh toán!', 'success');
      };
    }
    sheet.querySelectorAll('[data-del-rp]').forEach((b) => {
      b.onclick = () => {
        const rp = db.repayments.find((x) => x.id === b.dataset.delRp);
        if (!rp) return;
        rp.isDeleted = true;
        raw.updatedAt = nowIso();
        pushAudit(db, { entityType: 'repayment', entityId: rp.id, action: 'delete', summary: `Xóa 1 lần trả ${fmt(rp.amount)}` });
        saveDb(db);
        draw();
        render();
        showToast('Đã xóa lần trả & cập nhật số còn nợ', 'info');
      };
    });
  }
  draw();
}

// ---------- TAB 3: HISTORY & AUDIT & TRASH ----------
function renderHistory(root) {
  const matches = getMatchesFull(false);
  const delM = db.matches.filter((m) => m.isDeleted).length;
  const delR = db.rounds.filter((r) => r.isDeleted).length;
  const delD = db.debts.filter((d) => d.isDeleted).length;
  const trashCount = delM + delR + delD;

  root.innerHTML = `
    <div class="top-row">
      <h1 class="page-title">Lịch sử</h1>
      <button class="icon-btn-text" id="openTrashBtn" type="button">${ICON.trash('ico ico-sm')} Thùng rác (${trashCount})</button>
    </div>
    <div class="segment">
      <button class="seg-btn ${historyTab === 'matches' ? 'active' : ''}" id="htMatches" type="button">Bàn chơi (${matches.length})</button>
      <button class="seg-btn ${historyTab === 'audit' ? 'active' : ''}" id="htAudit" type="button">Sửa / Xóa (${db.auditLogs.length})</button>
    </div>
    ${historyTab === 'matches'
      ? (matches.length === 0 ? '<div class="group"><div class="empty"><strong>Chưa có lịch sử bàn</strong></div></div>' : `<div class="group">${matches.map((m) => {
          const leader = m.summary.leaderboard[0];
          return `<div class="group-item" data-open-match="${m.id}" style="flex-direction:column;align-items:stretch;gap:6px">
            <div class="between"><strong>${esc(m.title)}</strong><span class="muted" style="font-size:11px">${formatDateShort(m.updatedAt)}</span></div>
            <div class="between">${gameBadgeHtml(m.gameType)}<span class="sec" style="font-size:12px">${m.summary.roundCount} ván${leader && m.summary.roundCount > 0 ? ` · #1 ${esc(leader.name)} (${fmt(leader.totalScore, { signed: true })})` : ''}</span></div>
          </div>`;
        }).join('')}</div>`)
      : (db.auditLogs.length === 0 ? '<div class="group"><div class="empty"><strong>Chưa có nhật ký</strong></div></div>' : `<div class="group">${db.auditLogs.slice(0, 80).map((log) => `
          <div class="group-item static" style="flex-direction:column;align-items:stretch;gap:4px">
            <div class="between"><span class="badge ${log.action === 'delete' ? 'b-neg' : log.action === 'edit' ? 'b-warn' : 'b-primary'}">${esc(log.action.toUpperCase())} · ${esc(log.entityType)}</span><span class="muted" style="font-size:11px">${formatDateShort(log.createdAt)}</span></div>
            <div style="font-size:12.5px">${esc(log.summary)}</div>
          </div>
        `).join('')}</div>`)}
  `;

  document.getElementById('htMatches').onclick = () => { historyTab = 'matches'; render(); };
  document.getElementById('htAudit').onclick = () => { historyTab = 'audit'; render(); };
  document.getElementById('openTrashBtn').onclick = openTrashModal;
  root.querySelectorAll('[data-open-match]').forEach((el) => {
    el.onclick = () => { currentMatchId = el.dataset.openMatch; currentTab = 'home'; render(); };
  });
}

function openTrashModal() {
  function draw() {
    const delM = db.matches.filter((m) => m.isDeleted);
    const delR = db.rounds.filter((r) => r.isDeleted);
    const delD = db.debts.filter((d) => d.isDeleted);
    const total = delM.length + delR.length + delD.length;
    const sheet = openModal(`
      <div class="modal-head">
        <h3>Thùng rác khôi phục (${total})</h3>
        ${total > 0 ? '<button class="chip dense neg" id="purgeBtn" type="button">Dọn &gt;30 ngày</button>' : ''}
        <button class="icon-btn" id="mClose" type="button">${ICON.close()}</button>
      </div>
      <div class="modal-body">
        ${total === 0 ? '<div class="empty"><strong>Thùng rác trống</strong><span>Không có mục nào đang chờ khôi phục.</span></div>' : `
          ${delM.map((m) => `<div class="card card-row" style="padding:10px 12px"><div style="flex:1"><strong>Bàn: ${esc(m.title)}</strong></div><button class="chip dense active" data-res-m="${m.id}" type="button">Khôi phục</button></div>`).join('')}
          ${delR.map((r) => `<div class="card card-row" style="padding:10px 12px"><div style="flex:1"><strong>Ván #${r.roundNumber}</strong><div class="muted" style="font-size:11px">Khôi phục tự cộng lại điểm</div></div><button class="chip dense active" data-res-r="${r.id}" type="button">Khôi phục</button></div>`).join('')}
          ${delD.map((d) => `<div class="card card-row" style="padding:10px 12px"><div style="flex:1"><strong>Khoản nợ: ${fmt(d.principalAmount)}</strong><div class="muted" style="font-size:11px">${esc(d.note || '')}</div></div><button class="chip dense active" data-res-d="${d.id}" type="button">Khôi phục</button></div>`).join('')}
        `}
      </div>
    `);
    sheet.querySelector('#mClose').onclick = closeModal;
    const pBtn = sheet.querySelector('#purgeBtn');
    if (pBtn) pBtn.onclick = () => {
      if (!confirm('Xóa vĩnh viễn các mục đã xóa trên 30 ngày?')) return;
      const cutoff = Date.now() - 30 * 86400 * 1000;
      db.matches = db.matches.filter((x) => !(x.isDeleted && new Date(x.deletedAt).getTime() < cutoff));
      db.rounds = db.rounds.filter((x) => !(x.isDeleted && new Date(x.deletedAt).getTime() < cutoff));
      db.debts = db.debts.filter((x) => !(x.isDeleted && new Date(x.deletedAt).getTime() < cutoff));
      saveDb(db); draw(); render(); showToast('Đã dọn mục cũ hơn 30 ngày', 'success');
    };
    sheet.querySelectorAll('[data-res-m]').forEach((b) => { b.onclick = () => { const m = db.matches.find((x) => x.id === b.dataset.resM); if (m) { m.isDeleted = false; m.deletedAt = null; } saveDb(db); draw(); render(); showToast('Đã khôi phục bàn chơi', 'success'); }; });
    sheet.querySelectorAll('[data-res-r]').forEach((b) => { b.onclick = () => { const r = db.rounds.find((x) => x.id === b.dataset.resR); if (r) { r.isDeleted = false; r.deletedAt = null; } saveDb(db); draw(); render(); showToast('Đã khôi phục ván chơi', 'success'); }; });
    sheet.querySelectorAll('[data-res-d]').forEach((b) => { b.onclick = () => { const d = db.debts.find((x) => x.id === b.dataset.resD); if (d) { d.isDeleted = false; d.deletedAt = null; } saveDb(db); draw(); render(); showToast('Đã khôi phục khoản nợ', 'success'); }; });
  }
  draw();
}

// ---------- TAB 4: PLAYERS (WITH PHOTO AVATARS) ----------
function renderPlayers(root) {
  const active = getPlayers();
  const visible = playerGroupFilter === 'all' ? active : active.filter((p) => p.groupId === playerGroupFilter);

  root.innerHTML = `
    <div class="top-row">
      <div>
        <h1 class="page-title">Người chơi</h1>
        <div class="page-sub">${active.length} hồ sơ</div>
      </div>
      <button class="icon-btn primary-fill" id="addPlyBtn" aria-label="Thêm người chơi" type="button">${ICON.userPlus()}</button>
    </div>
    <div class="hscroll">
      <button class="chip ${playerGroupFilter === 'all' ? 'active' : ''}" data-gf="all" type="button">Tất cả</button>
      ${db.groups.map((g) => `<button class="chip ${playerGroupFilter === g.id ? 'active' : ''}" data-gf="${g.id}" type="button">${esc(g.name)}</button>`).join('')}
    </div>
    ${visible.length === 0
      ? `<div class="group"><div class="empty"><strong>Chưa có người chơi</strong><span>Thêm tên và ảnh để tạo bàn nhanh hơn.</span><button class="btn btn-primary btn-sm" id="emptyAddPly" type="button">${ICON.plus('ico ico-sm')} Thêm người chơi</button></div></div>`
      : `<div class="group">${visible.map((p) => {
          const grp = db.groups.find((g) => g.id === p.groupId);
          return `
            <div class="group-item" data-edit-ply="${p.id}">
              ${avatarHtml(p.name, p.avatarUri, p.colorHex, 42, p.isMe ? '#8F6419' : null)}
              <div style="flex:1;min-width:0">
                <div class="row"><strong>${esc(p.name)}</strong>${p.isMe ? '<span class="badge b-gold">Tôi</span>' : ''}</div>
                <div class="muted" style="font-size:12px">${p.nickname ? `${esc(p.nickname)} · ` : ''}${grp ? esc(grp.name) : 'Chưa phân nhóm'}</div>
              </div>
              <span class="muted">${ICON.chevron('ico ico-sm')}</span>
            </div>
          `;
        }).join('')}</div>`}
  `;

  document.getElementById('addPlyBtn').onclick = () => openPlayerModal(null);
  const emptyBtn = document.getElementById('emptyAddPly');
  if (emptyBtn) emptyBtn.onclick = () => openPlayerModal(null);
  root.querySelectorAll('[data-gf]').forEach((b) => { b.onclick = () => { playerGroupFilter = b.dataset.gf; render(); }; });
  root.querySelectorAll('[data-edit-ply]').forEach((el) => {
    el.onclick = () => openPlayerModal(db.players.find((p) => p.id === el.dataset.editPly));
  });
}

function openPlayerModal(existing = null) {
  let st = {
    name: existing?.name || '',
    nickname: existing?.nickname || '',
    groupId: existing?.groupId || db.groups[0]?.id || null,
    colorHex: existing?.colorHex || AVATAR_PALETTE[db.players.length % AVATAR_PALETTE.length],
    avatarUri: existing?.avatarUri || null,
    isMe: existing ? Boolean(existing.isMe) : db.players.length === 0,
  };

  function draw() {
    const sheet = openModal(`
      <div class="modal-head"><h3>${existing ? 'Sửa người chơi' : 'Thêm người chơi'}</h3><button class="icon-btn" id="mClose" type="button">${ICON.close()}</button></div>
      <div class="modal-body">
        <div style="display:flex;flex-direction:column;align-items:center;gap:10px">
          ${avatarHtml(st.name || 'AB', st.avatarUri, st.colorHex, 82, st.isMe ? '#B8862D' : null)}
          <div class="row">
            <button class="chip active" id="pickPhotoBtn" type="button" style="display:inline-flex;align-items:center;gap:6px">${ICON.camera('ico ico-sm')} Chọn / Chụp ảnh</button>
            ${st.avatarUri ? '<button class="chip neg" id="rmPhotoBtn" type="button">Gỡ ảnh</button>' : ''}
          </div>
        </div>
        <input class="input" id="plName" placeholder="Tên người chơi (bắt buộc)" value="${esc(st.name)}" />
        <input class="input" id="plNick" placeholder="Biệt danh ngắn (tùy chọn)" value="${esc(st.nickname)}" />
        <div class="hscroll">
          ${db.groups.map((g) => `<button class="chip dense ${st.groupId === g.id ? 'active' : ''}" data-pg="${g.id}" type="button">${esc(g.name)}</button>`).join('')}
        </div>
        <div class="hscroll">
          ${AVATAR_PALETTE.map((c) => `<div class="color-swatch ${st.colorHex === c ? 'active' : ''}" data-clr="${c}" style="background:${c}"></div>`).join('')}
        </div>
        <label class="toggle-row">
          <strong>Đặt là hồ sơ "Tôi" (tính Ai nợ tôi)</strong>
          <input type="checkbox" class="switch" id="plMe" ${st.isMe ? 'checked' : ''} />
        </label>
      </div>
      <div class="modal-foot">
        ${existing ? '<button class="btn btn-danger btn-sm" id="plDel" type="button">Ẩn</button>' : ''}
        <button class="btn btn-soft" id="plCancel" style="flex:1" type="button">Hủy</button>
        <button class="btn btn-primary" id="plSave" style="flex:1.4" type="button">Lưu</button>
      </div>
    `);

    sheet.querySelector('#mClose').onclick = closeModal;
    sheet.querySelector('#plCancel').onclick = closeModal;
    sheet.querySelector('#plName').oninput = (e) => { st.name = e.target.value; };
    sheet.querySelector('#plNick').oninput = (e) => { st.nickname = e.target.value; };
    sheet.querySelector('#plMe').onchange = (e) => { st.isMe = e.target.checked; };
    sheet.querySelectorAll('[data-pg]').forEach((b) => { b.onclick = () => { st.groupId = b.dataset.pg; draw(); }; });
    sheet.querySelectorAll('[data-clr]').forEach((b) => { b.onclick = () => { st.colorHex = b.dataset.clr; draw(); }; });

    sheet.querySelector('#pickPhotoBtn').onclick = () => {
      avatarCallback = async (file) => {
        try {
          st.avatarUri = await compressAvatarFile(file, 160, 0.72);
          draw();
        } catch (err) {
          showToast(err.message, 'error');
        }
      };
      document.getElementById('avatarFileInput').click();
    };
    const rmBtn = sheet.querySelector('#rmPhotoBtn');
    if (rmBtn) rmBtn.onclick = () => { st.avatarUri = null; draw(); };

    const delBtn = sheet.querySelector('#plDel');
    if (delBtn) delBtn.onclick = () => {
      if (!confirm(`Ẩn "${existing.name}"? Lịch sử bàn & công nợ cũ vẫn được giữ nguyên.`)) return;
      existing.isArchived = true;
      existing.isMe = false;
      saveDb(db);
      closeModal();
      render();
      showToast('Đã ẩn người chơi khỏi danh bạ', 'info');
    };

    sheet.querySelector('#plSave').onclick = () => {
      if (!st.name.trim()) return showToast('Vui lòng nhập tên.', 'warning');
      if (st.isMe) db.players.forEach((p) => { p.isMe = false; });
      if (existing) {
        Object.assign(existing, { ...st, name: st.name.trim(), nickname: st.nickname.trim(), updatedAt: nowIso() });
      } else {
        db.players.push({ id: uid('ply'), ...st, name: st.name.trim(), nickname: st.nickname.trim(), isArchived: false, createdAt: nowIso(), updatedAt: nowIso() });
      }
      saveDb(db);
      closeModal();
      render();
      showToast(existing ? 'Đã cập nhật người chơi' : 'Đã thêm người chơi mới', 'success');
    };
  }
  draw();
}

// ---------- TAB 5: SETTINGS ----------
function renderSettings(root) {
  const s = db.settings;
  root.innerHTML = `
    <h1 class="page-title">Cài đặt</h1>

    <div class="install-strip">
      <span>iPhone: <strong>Safari → Chia sẻ → Thêm vào MH chính</strong></span>
      <button class="btn btn-primary btn-sm" id="stInstallBtn" type="button">Cài app</button>
    </div>

    <div class="sec-label">Giao diện</div>
    <div class="group">
      <div class="group-item static" style="flex-direction:column;align-items:stretch;gap:8px">
        <strong style="font-size:13.5px">Chế độ màu</strong>
        <div class="segment">
          ${[['light', 'Sáng'], ['dark', 'Tối'], ['system', 'Theo máy']].map(([id, lbl]) => `<button class="seg-btn ${s.themeMode === id ? 'active' : ''}" data-tm="${id}" type="button">${lbl}</button>`).join('')}
        </div>
      </div>
      <label class="group-item static between"><span>Chữ lớn (+14%)</span><input type="checkbox" class="switch" id="stLarge" ${s.largeText ? 'checked' : ''} /></label>
      <label class="group-item static between"><span>Rút gọn số (10k thay vì 10.000)</span><input type="checkbox" class="switch" id="stCompact" ${s.compactNumbers ? 'checked' : ''} /></label>
    </div>

    <div class="sec-label">Mức tiền nhanh</div>
    <div class="group">
      <div class="group-item" id="stEditChips">
        <div style="flex:1">
          <strong style="font-size:13.5px">Bộ nút chọn nhanh</strong>
          <div class="muted tnum" style="font-size:12px">${s.quickAmounts.map((n) => chipLabel(n)).join(' · ')}</div>
        </div>
        <span class="muted">${ICON.chevron('ico ico-sm')}</span>
      </div>
    </div>

    <div class="sec-label">Dữ liệu &amp; Tải xuống</div>
    <div class="group">
      <div class="group-item" id="stExport">
        <span class="sec">${ICON.upload('ico')}</span>
        <div style="flex:1"><strong style="font-size:13.5px">Sao lưu JSON</strong><div class="muted" style="font-size:11.5px">Lưu bàn chơi, sổ nợ và ảnh đại diện</div></div>
        <span class="muted">${ICON.chevron('ico ico-sm')}</span>
      </div>
      <div class="group-item" id="stImport">
        <span class="sec">${ICON.download('ico')}</span>
        <div style="flex:1"><strong style="font-size:13.5px">Khôi phục từ tệp JSON</strong></div>
        <span class="muted">${ICON.chevron('ico ico-sm')}</span>
      </div>
      <a class="group-item" href="${APK_URL}" rel="noopener" style="text-decoration:none;color:inherit">
        <span style="color:var(--primary)">${ICON.download('ico')}</span>
        <div style="flex:1"><strong style="font-size:13.5px;color:var(--primary)">Tải bản Android APK</strong><div class="muted" style="font-size:11.5px">47.97 MB · v1.0.0</div></div>
        <span class="muted">${ICON.chevron('ico ico-sm')}</span>
      </a>
    </div>

    <div class="sec-label">Giới thiệu</div>
    <div class="group">
      <div class="group-item static" style="flex-direction:column;align-items:center;text-align:center;gap:3px;padding:18px">
        <strong style="font-size:16px">Ghi Điểm Bài Pro</strong>
        <span class="sec" style="font-size:13px">Phát triển bởi Nguyễn Đức Ngọc</span>
        <span class="muted" style="font-size:11.5px">Bản quyền © 2026 Nguyễn Đức Ngọc</span>
        <span class="muted" style="font-size:11px;margin-top:4px">vn.ghidiem.bai · Web v4 / APK v1.0.0</span>
      </div>
    </div>
  `;

  root.querySelectorAll('[data-tm]').forEach((b) => { b.onclick = () => { db.settings.themeMode = b.dataset.tm; saveDb(db); render(); }; });
  document.getElementById('stLarge').onchange = (e) => { db.settings.largeText = e.target.checked; saveDb(db); render(); };
  document.getElementById('stCompact').onchange = (e) => { db.settings.compactNumbers = e.target.checked; saveDb(db); render(); };
  document.getElementById('stEditChips').onclick = () => {
    const raw = prompt('Nhập các mức cách nhau bằng dấu phẩy:', db.settings.quickAmounts.join(', '));
    if (raw === null) return;
    const nums = Array.from(new Set(raw.split(/[,;\s]+/).map((x) => Math.trunc(Number(x.replace(/\./g, '')))).filter((n) => n > 0))).sort((a, b) => a - b);
    if (!nums.length) return showToast('Cần ít nhất 1 mức hợp lệ.', 'warning');
    db.settings.quickAmounts = nums;
    saveDb(db);
    render();
    showToast('Đã cập nhật bộ nút chọn nhanh!', 'success');
  };
  document.getElementById('stExport').onclick = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GhiDiemBaiPro_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast('Đã tải tệp sao lưu JSON!', 'success');
  };
  document.getElementById('stImport').onclick = () => document.getElementById('backupFileInput').click();
  document.getElementById('stInstallBtn').onclick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      return;
    }
    showToast('iPhone: Safari → Chia sẻ (⬆) → Thêm vào Màn hình chính', 'info');
  };
}

// ---------- GLOBAL EVENTS ----------
document.querySelectorAll('#tabBar .tab-item').forEach((btn) => {
  btn.onclick = () => {
    currentTab = btn.dataset.tab;
    currentMatchId = null;
    render();
  };
});

document.getElementById('avatarFileInput').onchange = (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (file && avatarCallback) avatarCallback(file);
};

document.getElementById('backupFileInput').onchange = (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!parsed || parsed.app !== 'GhiDiemBaiPro' || !Array.isArray(parsed.players)) {
        throw new Error('Tệp sao lưu không hợp lệ.');
      }
      db = { ...loadDb(), ...parsed };
      saveDb(db);
      render();
      showToast('Đã khôi phục dữ liệu thành công!', 'success');
    } catch (err) {
      showToast(err.message || 'Không đọc được tệp JSON.', 'error');
    }
  };
  reader.readAsText(file);
};

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

render();
