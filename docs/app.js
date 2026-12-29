const AMOUNTS = [1000, 2000, 5000, 10000, 20000, 50000];
const COLORS = ['#14533D', '#991B1B', '#1D4ED8', '#B8862D', '#6D28D9', '#0F766E'];
const STORE_KEY = 'ghidiem_pwa_state_v1';

const defaultState = {
  game: 'tien_len_mn',
  stake: 10000,
  debtAmount: 10000,
  rounds: 0,
  players: [
    { id: 'p1', name: 'Ngọc', score: 0, color: COLORS[0] },
    { id: 'p2', name: 'Minh', score: 0, color: COLORS[1] },
    { id: 'p3', name: 'Hùng', score: 0, color: COLORS[2] },
    { id: 'p4', name: 'Tuấn', score: 0, color: COLORS[3] },
  ],
  debts: [],
  dark: false,
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return structuredClone(defaultState);
    return { ...structuredClone(defaultState), ...JSON.parse(raw) };
  } catch {
    return structuredClone(defaultState);
  }
}

let state = loadState();
let deferredPrompt = null;

function saveState() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch {}
}

function fmtCompact(n) {
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1000000) return `${sign}${+(abs / 1000000).toFixed(1)}tr`;
  if (abs >= 1000) return `${sign}${+(abs / 1000).toFixed(1)}k`;
  return `${sign}${abs}`;
}

function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/);
  return parts.length === 1 ? parts[0].slice(0, 2).toUpperCase() : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function renderChips(containerId, selected, onPick) {
  const el = document.getElementById(containerId);
  el.innerHTML = '';
  AMOUNTS.forEach((amt) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `chip ${selected === amt ? 'active' : ''}`;
    b.textContent = fmtCompact(amt);
    b.onclick = () => onPick(amt);
    el.appendChild(b);
  });
}

function render() {
  document.body.classList.toggle('dark', Boolean(state.dark));
  document.getElementById('themeToggle').textContent = state.dark ? '☀️' : '🌙';
  document.getElementById('roundBadge').textContent = `Ván #${state.rounds}`;
  document.getElementById('stakeDisplay').textContent = fmtCompact(state.stake);

  document.querySelectorAll('#gamePills .pill').forEach((p) => {
    p.classList.toggle('active', p.dataset.game === state.game);
  });

  renderChips('stakeChips', state.stake, (amt) => { state.stake = amt; saveState(); render(); });
  renderChips('debtChips', state.debtAmount, (amt) => { state.debtAmount = amt; saveState(); render(); });

  const pList = document.getElementById('playersList');
  pList.innerHTML = '';
  state.players.forEach((p) => {
    const row = document.createElement('div');
    row.className = 'player-row';
    const cls = p.score > 0 ? 'pos' : p.score < 0 ? 'neg' : '';
    const sign = p.score > 0 ? '+' : '';
    row.innerHTML = `
      <div class="avatar" style="background:${p.color}">${initials(p.name)}</div>
      <div class="p-name">${p.name}</div>
      <button class="mini-btn" data-act="sub">−</button>
      <div class="p-score ${cls}">${sign}${fmtCompact(p.score)}</div>
      <button class="mini-btn" data-act="add">+</button>
    `;
    row.querySelector('[data-act="sub"]').onclick = () => { p.score -= state.stake; saveState(); render(); };
    row.querySelector('[data-act="add"]').onclick = () => { p.score += state.stake; saveState(); render(); };
    pList.appendChild(row);
  });

  const dList = document.getElementById('debtList');
  dList.innerHTML = '';
  if (state.debts.length === 0) {
    dList.innerHTML = '<div style="font-size:13px;color:var(--text-muted);text-align:center;padding:12px;">Chưa có khoản nợ nào.</div>';
  } else {
    state.debts.forEach((d, idx) => {
      const row = document.createElement('div');
      row.className = 'debt-row';
      row.innerHTML = `
        <div style="flex:1">
          <div style="font-weight:700;font-size:14px">${d.from} → ${d.to}: ${fmtCompact(d.amount)}</div>
          <div style="font-size:11px;color:var(--text-muted)">${d.note || 'Ghi nợ nhanh'}</div>
        </div>
        <span class="debt-status ${d.paid ? 'paid' : 'unpaid'}">${d.paid ? 'Đã trả' : 'Chưa trả'}</span>
        <button class="mini-btn" title="Đổi trạng thái">${d.paid ? '↺' : '✓'}</button>
        <button class="mini-btn" title="Xóa">✕</button>
      `;
      const btns = row.querySelectorAll('.mini-btn');
      btns[0].onclick = () => { state.debts[idx].paid = !state.debts[idx].paid; saveState(); render(); };
      btns[1].onclick = () => { state.debts.splice(idx, 1); saveState(); render(); };
      dList.appendChild(row);
    });
  }
}

// Tabs
document.querySelectorAll('.tab').forEach((t) => {
  t.onclick = () => {
    document.querySelectorAll('.tab').forEach((x) => x.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((x) => x.classList.remove('active'));
    t.classList.add('active');
    document.getElementById(`tab-${t.dataset.tab}`).classList.add('active');
  };
});

// Game pills
document.querySelectorAll('#gamePills .pill').forEach((p) => {
  p.onclick = () => { state.game = p.dataset.game; saveState(); render(); };
});

document.getElementById('themeToggle').onclick = () => {
  state.dark = !state.dark;
  saveState();
  render();
};

document.getElementById('btnAddPlayer').onclick = () => {
  const input = document.getElementById('newPlayerInput');
  const name = input.value.trim();
  if (!name) return;
  state.players.push({
    id: `p_${Date.now()}`,
    name,
    score: 0,
    color: COLORS[state.players.length % COLORS.length],
  });
  input.value = '';
  saveState();
  render();
};

document.getElementById('btnRecordRound').onclick = () => {
  if (state.players.length < 2) return;
  state.rounds += 1;
  // Simple demo round (zero-sum winner takes 1 unit from each loser)
  const wIdx = (state.rounds - 1) % state.players.length;
  state.players.forEach((p, idx) => {
    p.score += idx === wIdx ? state.stake * (state.players.length - 1) : -state.stake;
  });
  document.getElementById('boardMsg').textContent = `Đã lưu Ván #${state.rounds} (Tổng = 0 ✓). Tải APK để dùng đầy đủ sự kiện, ảnh & chốt sổ!`;
  saveState();
  render();
};

document.getElementById('btnResetBoard').onclick = () => {
  state.rounds = 0;
  state.players.forEach((p) => (p.score = 0));
  document.getElementById('boardMsg').textContent = 'Đã đặt lại bàn.';
  saveState();
  render();
};

document.getElementById('btnAddDebt').onclick = () => {
  const from = document.getElementById('debtFrom').value.trim();
  const to = document.getElementById('debtTo').value.trim();
  const note = document.getElementById('debtNote').value.trim();
  if (!from || !to) return;
  state.debts.unshift({ from, to, amount: state.debtAmount, note, paid: false });
  document.getElementById('debtFrom').value = '';
  document.getElementById('debtTo').value = '';
  document.getElementById('debtNote').value = '';
  saveState();
  render();
};

// PWA Install button
const btnInstall = document.getElementById('btnInstallPwa');
const installLabel = document.getElementById('installPwaLabel');
const installHint = document.getElementById('installHint');

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installLabel.textContent = 'Cài đặt App ngay';
});

btnInstall.onclick = async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    if (outcome === 'accepted') {
      installLabel.textContent = 'Đã cài đặt ✓';
    }
    return;
  }
  installHint.innerHTML = 'Trên <strong>Android/Chrome</strong>: nhấn menu <strong>⋮</strong> → <strong>Cài đặt ứng dụng / Thêm vào màn hình chính</strong>. Trên <strong>iPhone/Safari</strong>: nhấn <strong>Chia sẻ (⬆)</strong> → <strong>Thêm vào Màn hình chính</strong>.';
};

window.addEventListener('appinstalled', () => {
  installLabel.textContent = 'Đã cài đặt ✓';
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

render();
