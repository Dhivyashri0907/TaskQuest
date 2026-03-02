// ══════════════════════════════════════════
// TASKQUEST — CORE GAME ENGINE
// ══════════════════════════════════════════

const XP_PER_LEVEL = 500;

// ── STATE ──
function getState() {
  const defaults = { xp: 0, level: 1, streak: 0, totalXP: 0, completedTasks: 0, bestStreak: 0, lastActive: null, badges: [], username: null };
  const saved = JSON.parse(localStorage.getItem('gameState') || '{}');
  return { ...defaults, ...saved };
}

function saveState(state) {
  localStorage.setItem('gameState', JSON.stringify(state));
}

// ── NAV BUILDER ──
function buildNav(activePage) {
  const username = localStorage.getItem('username') || 'Hero';
  const state = getState();
  const xpPct = Math.round((state.xp / XP_PER_LEVEL) * 100);

  const pages = [
    { href: 'dashboard.html', label: 'Dashboard', icon: '🏠', key: 'dashboard' },
    { href: 'tasks.html',     label: 'Tasks',     icon: '⚔️', key: 'tasks' },
    { href: 'rewards.html',   label: 'Rewards',   icon: '🏆', key: 'rewards' },
    { href: 'progress.html',  label: 'Progress',  icon: '📊', key: 'progress' },
    { href: 'leaderboard.html', label: 'Board',   icon: '🥇', key: 'leaderboard' },
    { href: 'profile.html',   label: 'Profile',   icon: '👤', key: 'profile' },
  ];

  // Top navbar (desktop)
  document.body.insertAdjacentHTML('afterbegin', `
    <nav>
      <a href="dashboard.html" class="nav-brand">⚡ TASKQUEST</a>
      <ul class="nav-links" id="navLinks">
        ${pages.map(p => `<li><a href="${p.href}" class="${activePage === p.key ? 'active' : ''}">${p.icon} ${p.label}</a></li>`).join('')}
      </ul>
      <div class="nav-user">
        <div>
          <div class="stat-label mb-8" style="font-size:0.6rem;">LVL ${state.level} — ${xpPct}%</div>
          <div class="nav-xp-bar"><div class="nav-xp-fill" style="width:${xpPct}%"></div></div>
        </div>
        <div class="nav-level-badge">LVL ${state.level}</div>
        <button class="btn-logout" onclick="logout()">Logout</button>
      </div>
    </nav>
  `);

  // Bottom navbar (mobile)
  document.body.insertAdjacentHTML('beforeend', `
    <nav class="bottom-nav">
      ${pages.map(p => `
        <a href="${p.href}" class="${activePage === p.key ? 'active' : ''}">
          <span class="bn-icon">${p.icon}</span>
          <span>${p.label}</span>
        </a>
      `).join('')}
    </nav>
  `);

  // Auth guard
  const pub = ['login.html', 'signup.html', 'forgot.html'];
  const currentPage = window.location.pathname.split('/').pop() || 'dashboard.html';
  const isLoggedIn = !!localStorage.getItem('username');

  if (!pub.includes(currentPage) && !isLoggedIn) {
    window.location.href = 'login.html';
  }
}

function logout() {
  localStorage.removeItem('username');
  localStorage.removeItem('token');
  window.location.href = 'login.html';
}

// ── XP & LEVELING ──
function addXP(amount, taskName) {
  const state = getState();
  state.xp += amount;
  state.totalXP += amount;
  state.completedTasks++;

  let leveledUp = false;
  while (state.xp >= XP_PER_LEVEL) {
    state.xp -= XP_PER_LEVEL;
    state.level++;
    leveledUp = true;
  }

  // Update streak
  const today = new Date().toDateString();
  if (state.lastActive !== today) {
    const yesterday = new Date(Date.now() - 86400000).toDateString();
    if (state.lastActive === yesterday) {
      state.streak++;
    } else {
      state.streak = 1;
    }
    state.lastActive = today;
    if (state.streak > state.bestStreak) state.bestStreak = state.streak;
  }

  checkBadges(state);
  saveState(state);
  updateNavXP(state);

  // Save to server (non-blocking)
  syncToServer(state);

  return { leveledUp, newLevel: state.level, state };
}

async function syncToServer(state) {
  const token = localStorage.getItem('token');
  if (!token) return;
  try {
    await fetch('/api/user/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify({ xp: state.xp, level: state.level, streak: state.streak, totalXP: state.totalXP, completedTasks: state.completedTasks })
    });
  } catch {}
}

function updateNavXP(state) {
  const pct = Math.round((state.xp / XP_PER_LEVEL) * 100);
  const fill = document.querySelector('.nav-xp-fill');
  const badge = document.querySelector('.nav-level-badge');
  if (fill) fill.style.width = pct + '%';
  if (badge) badge.textContent = 'LVL ' + state.level;
  const label = document.querySelector('.nav-user .stat-label');
  if (label) label.textContent = `LVL ${state.level} — ${pct}%`;
}

// ── BADGES ──
const BADGE_DEFS = [
  { id: 'first_task', icon: '🌟', name: 'First Blood', desc: 'Complete your first task', condition: s => s.completedTasks >= 1 },
  { id: 'level5', icon: '⚡', name: 'Power Surge', desc: 'Reach Level 5', condition: s => s.level >= 5 },
  { id: 'level10', icon: '💎', name: 'Diamond Hero', desc: 'Reach Level 10', condition: s => s.level >= 10 },
  { id: 'streak7', icon: '🔥', name: 'On Fire', desc: '7 Day Streak', condition: s => s.bestStreak >= 7 },
  { id: 'streak30', icon: '🌊', name: 'Unstoppable', desc: '30 Day Streak', condition: s => s.bestStreak >= 30 },
  { id: 'tasks10', icon: '🏅', name: 'Dedicated', desc: 'Complete 10 tasks', condition: s => s.completedTasks >= 10 },
  { id: 'tasks50', icon: '🏆', name: 'Champion', desc: 'Complete 50 tasks', condition: s => s.completedTasks >= 50 },
  { id: 'xp5000', icon: '💫', name: 'XP Master', desc: 'Earn 5000 total XP', condition: s => s.totalXP >= 5000 },
];

function checkBadges(state) {
  if (!state.badges) state.badges = [];
  BADGE_DEFS.forEach(b => {
    if (!state.badges.includes(b.id) && b.condition(state)) {
      state.badges.push(b.id);
      setTimeout(() => showToast(`🏅 Badge Unlocked: ${b.name}!`, 'success', 4000), 500);
    }
  });
}

// ── TOASTS ──
function showToast(message, type = '', duration = 3000) {
  const container = document.getElementById('toastContainer') || (() => {
    const el = document.createElement('div');
    el.className = 'toast-container';
    el.id = 'toastContainer';
    document.body.appendChild(el);
    return el;
  })();

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span style="font-size:1.1rem">${type === 'levelup' ? '🎉' : '✅'}</span><span style="font-family:'Rajdhani',sans-serif;font-weight:600;font-size:0.9rem;">${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), duration);
}

// ── CONFETTI ──
function showConfetti() {
  const colors = ['#00f5ff', '#b400ff', '#ffd700', '#00ff88', '#ff3366', '#ffffff'];
  for (let i = 0; i < 100; i++) {
    const el = document.createElement('div');
    el.className = 'confetti-piece';
    el.style.cssText = `
      left:${Math.random() * 100}vw;top:-10px;
      background:${colors[Math.floor(Math.random() * colors.length)]};
      animation-duration:${Math.random() * 2 + 1.5}s;
      animation-delay:${Math.random() * 0.8}s;
      width:${Math.random() * 10 + 4}px;
      height:${Math.random() * 10 + 4}px;
      border-radius:${Math.random() > 0.5 ? '50%' : '2px'}
    `;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }
}

// ── XP POPUP ──
function showXPPopup(amount, x, y) {
  const el = document.createElement('div');
  el.className = 'xp-popup';
  el.textContent = `+${amount} XP`;
  el.style.cssText = `left:${x}px;top:${y}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1500);
}

// ── SOUND ──
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx;

function getAudio() {
  if (!audioCtx) audioCtx = new AudioCtx();
  return audioCtx;
}

function playSound(type) {
  try {
    const ctx = getAudio();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'complete') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.1);
      osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.2);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.5);
    } else if (type === 'levelup') {
      const notes = [523.25, 659.25, 783.99, 1046.50];
      notes.forEach((freq, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.connect(g); g.connect(ctx.destination);
        o.type = 'sine';
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.3, ctx.currentTime + i * 0.12);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.12 + 0.4);
        o.start(ctx.currentTime + i * 0.12);
        o.stop(ctx.currentTime + i * 0.12 + 0.4);
      });
    } else if (type === 'add') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.2);
    }
  } catch {}
}

// ── TASKS LOCAL STORAGE ──
function getTasks() {
  return JSON.parse(localStorage.getItem('tasks') || '[]');
}
function saveTasks(tasks) {
  localStorage.setItem('tasks', JSON.stringify(tasks));
}

// ── LEADERBOARD (mock + server) ──
async function getLeaderboard() {
  try {
    const res = await fetch('/api/leaderboard');
    const data = await res.json();
    if (data.players) return data.players;
  } catch {}
  // Fallback demo
  const state = getState();
  const username = localStorage.getItem('username') || 'You';
  return [
    { rank: 1, name: 'Dhivyashri', level: 8, totalXP: 4200, avatar: '⚔️' },
    { rank: 2, name: 'Alex_Pro', level: 7, totalXP: 3800, avatar: '🧙' },
    { rank: 3, name: 'Maya_S', level: 6, totalXP: 3100, avatar: '🏹' },
    { rank: 4, name: username, level: state.level, totalXP: state.totalXP, avatar: '⚡', isYou: true },
    { rank: 5, name: 'Jordan_X', level: 4, totalXP: 2100, avatar: '🛡️' },
    { rank: 6, name: 'Sam_Quest', level: 3, totalXP: 1600, avatar: '🔮' },
  ].sort((a, b) => b.totalXP - a.totalXP).map((p, i) => ({ ...p, rank: i + 1 }));
}