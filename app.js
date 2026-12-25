import { faceArt, backArt, jokerArt } from './card-art.js';
import { meld, validGroups, wild } from './rules.js';

const $ = s => document.querySelector(s);
const icons = ['😀','😎','🤠','🥳','🦊','🐼','🐯','🐸','🐵','🐱','🐶','🦁','🐻','🐨','🐰','🐲','👾','🤖','⭐'];
const baseTitle = 'Secret Joker 2.0 · Private Card Table';

const SVG_PATHS = {
  spade: '<path d="M12 2C7 8 4 11 4 14.5A4.5 4.5 0 0 0 11 18.2V22h2v-3.8a4.5 4.5 0 0 0 7-3.7C20 11 17 8 12 2Z" fill="currentColor" stroke="none"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  crown: '<path d="M2 4l3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  arrowUpRight: '<line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/>',
  volumeOn: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
  volumeOff: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>',
  vibrate: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M2 8v8"/><path d="M22 8v8"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  maximize: '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>',
  minimize: '<polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill="currentColor"/>',
  host: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor"/>'
};

function svgIcon(name, size = 15) {
  return `<svg class="ui-icon" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG_PATHS[name] || ''}</svg>`;
}

function get(key, fallback) { try { return JSON.parse(localStorage.getItem('sj-' + key)) ?? fallback; } catch { return fallback; } }
function put(key, v) { localStorage.setItem('sj-' + key, JSON.stringify(v)); }
function saveSession(v) { if (v) sessionStorage.setItem('sj-session', JSON.stringify(v)); else sessionStorage.removeItem('sj-session'); }
function readSession() { try { return JSON.parse(sessionStorage.getItem('sj-session')); } catch { return null; } }

const profile = get('profile', { name: '', avatar: '😀' });
const prefs = get('prefs', { sound: true, volume: .35, vibration: false });
let history = get('history', []), state = null, session = null, stream = null, mode = 'normal', sub = '';
let selected = new Set(), groups = [[],[],[],[]], order = [], lastPhase = '', lastRound = 0;
let toastTimer, audio, animateDeal = false, animateReveal = false, animatedSummary = '', clockOffset = 0, clockInterval = null;
let connecting = false, wakeTimer = null;
let invite = (new URLSearchParams(location.search).get('room') || '').replace(/\s+/g, '').toUpperCase().slice(0, 6);

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

function setConnStatus(msg = '') {
  const el = $('#conn-banner');
  if (!el) return;
  if (msg) {
    el.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>${esc(msg)}</span>`;
    el.hidden = false;
  } else {
    el.hidden = true;
    el.textContent = '';
  }
}

function toast(s) {
  $('#toast').textContent = s;
  $('#toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 2600);
}

function sound(freq = 440) {
  if (prefs.sound) try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(Math.max(.001, prefs.volume * .12), audio.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .15);
    o.connect(g);
    g.connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + .16);
  } catch {}
  if (prefs.vibration && navigator.vibrate) navigator.vibrate(25);
}

async function api(path, data) {
  const r = await fetch('/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const j = await r.json();
  if (!r.ok) throw Error(j.error || 'Request failed');
  return j;
}

async function withWakeNotice(fn, msg = 'Waking game server…') {
  connecting = true;
  updateSubmit();
  clearTimeout(wakeTimer);
  wakeTimer = setTimeout(() => setConnStatus(msg), 350);
  try {
    return await fn();
  } finally {
    clearTimeout(wakeTimer);
    connecting = false;
    setConnStatus('');
    updateSubmit();
  }
}

async function safely(fn) { try { await fn(); } catch (e) { toast(e.message); } }

function historyHTML() {
  return `<section class="panel history-panel"><h2>${svgIcon('history', 20)} Game History</h2>${history.length ? history.map(h => `<div class="history-entry"><strong>${esc(h.mode === 'tournament' ? 'Tournament' : 'Normal Game')} · ${esc(h.code)}</strong><br><small>${esc(new Date(h.date).toLocaleString())} · Winner: ${esc(h.winner)}</small><div>${h.scores.map(s => esc(s.name) + ' ' + s.total).join(' · ')}</div></div>`).join('') : '<p>Completed games will appear here on this browser.</p>'}</section>`;
}

function home() {
  state = null;
  clearInterval(clockInterval);
  clockInterval = null;
  document.title = baseTitle;
  $('#app').innerHTML = `
  <section class="lobby-hero"><div class="hero-copy"><div class="eyebrow">${svgIcon('spade', 11)} THE PRIVATE CARD TABLE ${svgIcon('spade', 11)}</div>
  <h1>Every hand has a secret.</h1><p>Gather your friends. Build your sets. Find the Secret Joker.</p>
  <div class="pills"><span class="pill">${svgIcon('lock', 13)} Private rooms</span><span class="pill">${svgIcon('layers', 13)} 4 + 3 + 3 + 3</span><span class="pill">${svgIcon('users', 13)} Multiplayer</span></div></div>
  <div class="fan" aria-hidden="true"><div class="hero-card real-card">${faceArt({ rank: 1, suit: '♠' })}</div><div class="hero-card real-card">${faceArt({ rank: 13, suit: '♥' })}</div><div class="hero-card real-card joker">${jokerArt()}</div></div></section>
  <section class="panel lobby-join-panel"><div class="panel-heading"><span class="emblem">${svgIcon('spade', 22)}</span><div><h2>Join the table</h2><p class="muted">Set up your player profile and choose how to play</p></div></div>
  <div class="setup-grid"><div><div class="profile-card"><span class="avatar-preview">${profile.avatar}</span><div><strong id="preview-name">${esc(profile.name || 'Your player profile')}</strong><small>Profile saved on this device</small></div><span class="online-dot" aria-hidden="true">●</span></div>
  <label for="name">Player name</label><input id="name" maxlength="24" placeholder="Enter your name" value="${esc(profile.name)}">
  <div class="field-label" style="margin-top:14px">Choose an avatar</div><div class="avatar-grid">${icons.map(a => `<button class="avatar-btn ${a === profile.avatar ? 'selected' : ''}" data-avatar="${a}" aria-label="Avatar ${a}" aria-pressed="${a === profile.avatar}">${a}</button>`).join('')}</div>
  </div><div><div id="mode-content"></div></div></div></section>${historyHTML()}`;
  $('#name').oninput = e => {
    profile.name = e.target.value;
    put('profile', profile);
    $('#preview-name').textContent = profile.name.trim() || 'Your player profile';
    updateSubmit();
  };
  document.querySelectorAll('[data-avatar]').forEach(b => b.onclick = () => {
    profile.avatar = b.dataset.avatar;
    put('profile', profile);
    document.querySelector('.avatar-preview').textContent = profile.avatar;
    document.querySelectorAll('[data-avatar]').forEach(x => {
      x.classList.toggle('selected', x === b);
      x.setAttribute('aria-pressed', x === b);
    });
    sound(520);
  });
  renderMode();
}

function countField() {
  return `<label for="max">Maximum players</label><select id="max">${Array.from({ length: 19 }, (_, i) => `<option value="${i + 2}" ${i === 2 ? 'selected' : ''}>${i + 2} players</option>`).join('')}</select>`;
}

function cleanCode(v) {
  return String(v || '').replace(/\s+/g, '').toUpperCase().slice(0, 6);
}

function renderMode() {
  const box = $('#mode-content');
  box.innerHTML = `<div class="mode-bar"><button data-mode="normal" class="${mode === 'normal' ? 'active' : ''}" aria-pressed="${mode === 'normal'}">${svgIcon('spade', 15)} Normal Game</button><button data-mode="tournament" class="${mode === 'tournament' ? 'active' : ''}" aria-pressed="${mode === 'tournament'}">${svgIcon('trophy', 15)} Tournament</button></div><div id="mode-actions"></div>`;
  box.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
    mode = b.dataset.mode;
    sub = mode === 'tournament' ? 'create' : '';
    renderMode();
  });
  const a = $('#mode-actions');
  if (mode === 'normal') {
    a.innerHTML = `${countField()}<div class="action-grid" style="margin-top:14px"><div class="action-box"><p>Create a new room</p><button class="primary" id="create">${svgIcon('crown', 15)} Create Room</button></div>
    <div class="action-box"><p>Have a room code?</p><div class="input-row"><input id="code" maxlength="6" autocomplete="off" spellcheck="false" placeholder="6-char code" value="${esc(invite)}"><button class="join" id="join">Join Room ${svgIcon('arrowUpRight', 15)}</button></div><p id="join-hint" class="inline-hint muted"></p></div></div>`;
    $('#create').onclick = () => safely(() => createRoom());
    $('#join').onclick = () => safely(() => joinRoom($('#code').value));
  } else {
    if (!sub) sub = 'create';
    a.innerHTML = `<h3>${svgIcon('trophy', 18)} Tournament Mode</h3><div class="mode-bar"><button id="tc" class="${sub === 'create' ? 'active' : ''}">Create Tournament</button><button id="tj" class="${sub === 'join' ? 'active' : ''}">Join Tournament</button></div><h3 style="margin:12px 0">${sub === 'create' ? 'Create Tournament' : 'Join Tournament'}</h3>` +
      (sub === 'create'
        ? `<p class="muted">Choose the maximum lobby size and cumulative score limit.</p>${countField()}<label for="limit" style="margin-top:10px">Cumulative score limit</label><input id="limit" type="number" min="1" max="10000" value="100"><button class="primary" id="tc-submit" style="margin-top:12px">${svgIcon('crown', 15)} Create Tournament</button>`
        : `<label for="code">Tournament ID</label><input id="code" maxlength="6" autocomplete="off" spellcheck="false" placeholder="6-char code" value="${esc(invite)}"><button class="join" id="tj-submit" style="margin-top:12px">Join Tournament ${svgIcon('arrowUpRight', 15)}</button><p id="join-hint" class="inline-hint muted"></p>`);
    $('#tc').onclick = () => { sub = 'create'; renderMode(); };
    $('#tj').onclick = () => { sub = 'join'; renderMode(); };
    if ($('#tc-submit')) $('#tc-submit').onclick = () => safely(() => createRoom());
    if ($('#tj-submit')) $('#tj-submit').onclick = () => safely(() => joinRoom($('#code').value, true));
  }
  a.insertAdjacentHTML('beforeend', '<p id="name-hint" class="inline-hint muted">Enter your player name to continue.</p>');
  if ($('#code')) {
    const syncCode = e => {
      const cleaned = cleanCode(e.target.value);
      if (e.target.value !== cleaned) e.target.value = cleaned;
      invite = cleaned;
      updateSubmit();
    };
    $('#code').oninput = syncCode;
    $('#code').onpaste = e => {
      e.preventDefault();
      const pasted = cleanCode((e.clipboardData || window.clipboardData).getData('text'));
      e.target.value = pasted;
      invite = pasted;
      updateSubmit();
    };
    $('#code').onkeydown = e => {
      if (e.key === 'Enter' && profile.name.trim() && cleanCode($('#code').value).length === 6 && !connecting) {
        safely(() => joinRoom($('#code').value, mode === 'tournament'));
      }
    };
  }
  updateSubmit();
}

function updateSubmit() {
  const hasName = !!profile.name.trim();
  const codeVal = $('#code') ? cleanCode($('#code').value) : '';
  const hasCode = codeVal.length === 6;
  if ($('#create')) $('#create').disabled = !hasName || connecting;
  if ($('#tc-submit')) $('#tc-submit').disabled = !hasName || connecting;
  if ($('#join')) $('#join').disabled = !hasName || !hasCode || connecting;
  if ($('#tj-submit')) $('#tj-submit').disabled = !hasName || !hasCode || connecting;
  if ($('#name-hint')) $('#name-hint').hidden = hasName;
  if ($('#join-hint')) {
    $('#join-hint').textContent = hasName && !hasCode ? 'Enter a 6-character room code to join.' : '';
    $('#join-hint').hidden = !(hasName && !hasCode);
  }
}

async function createRoom() {
  const j = await withWakeNotice(() => api('create', { ...profile, mode, max: Number($('#max')?.value || 4), limit: Number($('#limit')?.value || 100) }));
  enter(j);
}

async function joinRoom(code, tournament = false) {
  const cleaned = cleanCode(code);
  if (cleaned.length !== 6) throw Error('Enter a six-character code');
  const j = await withWakeNotice(() => api('join', { ...profile, code: cleaned, mode: tournament ? 'tournament' : undefined }));
  enter(j);
}

function enter(j) {
  session = { code: j.state.code, token: j.token };
  saveSession(session);
  if (stream) stream.close();
  historyReset();
  accept(j.state);
  stream = new EventSource('/api/events?room=' + session.code + '&token=' + encodeURIComponent(session.token));
  stream.onopen = () => setConnStatus('');
  stream.onmessage = e => { setConnStatus(''); accept(JSON.parse(e.data)); };
  stream.onerror = () => setConnStatus('Reconnecting to table…');
  window.history.replaceState(null, '', location.pathname + '?room=' + session.code);
}

function historyReset() {
  selected.clear();
  groups = [[], [], [], []];
  order = [];
  lastPhase = '';
  lastRound = 0;
}

function accept(s) {
  const prev = state;
  if (prev && prev.code === s.code && s.revision < prev.revision) return;
  if (s.round > 0 && lastRound !== s.round && s.phase !== 'summary') animateDeal = true;
  if (s.revealed && !prev?.revealed) animateReveal = true;
  if (lastRound !== s.round || (lastPhase === 'summary' && s.phase !== 'summary')) historyReset();
  const prevMine = prev && prev.turn === prev.me && ['draw', 'action'].includes(prev.phase);
  const nowMine = s.turn === s.me && ['draw', 'action'].includes(s.phase);
  if (prev && prev.phase !== s.phase) sound(s.phase === 'summary' ? 740 : 480);
  else if (nowMine && !prevMine) sound(620);
  document.title = nowMine ? 'Your Turn · Secret Joker 2.0' : baseTitle;
  if (s.serverNow) clockOffset = s.serverNow - Date.now();
  state = s;
  lastRound = s.round;
  lastPhase = s.phase;
  const ids = new Set(s.hand.map(c => c.id));
  order = order.filter(id => ids.has(id));
  for (const c of s.hand) if (!order.includes(c.id)) order.push(c.id);
  selected = new Set([...selected].filter(id => ids.has(id)));
  groups = groups.map(g => g.filter(id => ids.has(id)));
  if (s.phase === 'summary' && s.summary && (s.mode === 'normal' || s.summary.champion)) {
    const key = s.matchId + '-' + s.round;
    if (!history.some(h => h.key === key)) {
      const win = s.summary.scores.find(q => q.id === (s.summary.champion || s.summary.winner));
      history.unshift({ key, code: s.code, mode: s.mode, date: Date.now(), winner: win?.name || '', scores: s.summary.scores.map(({ name, total }) => ({ name, total })) });
      history = history.slice(0, 50);
      put('history', history);
    }
  }
  renderRoom();
}

async function action(act, data = {}) {
  const source = act === 'draw' ? $(data.source === 'deck' ? '#draw-deck' : '#draw-discard') : act === 'discard' ? document.querySelector('[data-card="' + data.id + '"]') : null;
  const rect = source?.getBoundingClientRect(), face = source?.innerHTML;
  const j = await api('action', { ...session, action: act, ...data });
  if (j.state) accept(j.state);
  if (rect && j.state && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const target = act === 'draw' ? document.querySelector('[data-card="' + j.state.hand.at(-1)?.id + '"]') : $('#draw-discard');
    if (target) {
      const end = target.getBoundingClientRect(), ghost = document.createElement('div');
      ghost.className = 'playing ' + (act === 'draw' && data.source === 'deck' ? 'back-card' : '');
      ghost.innerHTML = face;
      Object.assign(ghost.style, { position: 'fixed', left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px', zIndex: 15, pointerEvents: 'none' });
      document.body.append(ghost);
      const x = end.left - rect.left, y = end.top - rect.top;
      const motion = ghost.animate([{ transform: 'translate(0,0) rotate(0)' }, { transform: 'translate(' + x * .5 + 'px,' + (y * .5 - 38) + 'px) rotate(-8deg)', offset: .5 }, { transform: 'translate(' + x + 'px,' + y + 'px) rotate(0)' }], { duration: 480, easing: 'cubic-bezier(.22,1,.36,1)' });
      motion.onfinish = () => ghost.remove();
      motion.oncancel = () => ghost.remove();
    }
  }
}

async function leaveRoomClient() {
  if (state && ['draw', 'action'].includes(state.phase) && !confirm('Leave the active game? Your seat will be forfeited for this round.')) return;
  try {
    if (session) await api('action', { ...session, action: 'leave' });
  } catch {}
  stream?.close();
  stream = null;
  session = null;
  saveSession(null);
  setConnStatus('');
  historyReset();
  window.history.replaceState(null, '', location.pathname);
  home();
}

function playerPills(s) {
  return s.players.map(p => `<div class="player ${p.id === s.turn ? 'active' : ''} ${p.out ? 'out' : ''}"><span class="emoji">${p.avatar}</span><span>${esc(p.name)} ${p.id === s.host ? `<span class="host-badge" title="Room Host">${svgIcon('host', 13)}</span>` : ''}<small style="display:block">${p.out ? 'Eliminated' : s.mode === 'tournament' ? p.total + ' points' : p.count + ' cards'} · ${p.online ? 'Online' : 'Away'}</small></span></div>`).join('');
}

function settingsHTML() {
  return `<div class="settings"><button class="utility" id="sound">${prefs.sound ? `${svgIcon('volumeOn', 15)} Sound on` : `${svgIcon('volumeOff', 15)} Sound off`}</button><label for="volume" style="margin:0">Volume</label><input id="volume" type="range" min="0" max="1" step=".05" value="${prefs.volume}"><button class="utility" id="vibration">${svgIcon('vibrate', 15)} Vibration ${prefs.vibration ? 'on' : 'off'}</button></div>`;
}

function bindSettings() {
  if (!$('#sound')) return;
  $('#sound').onclick = () => { prefs.sound = !prefs.sound; put('prefs', prefs); $('#sound').innerHTML = prefs.sound ? `${svgIcon('volumeOn', 15)} Sound on` : `${svgIcon('volumeOff', 15)} Sound off`; sound(); };
  $('#volume').oninput = e => { prefs.volume = Number(e.target.value); put('prefs', prefs); };
  $('#vibration').onclick = () => { prefs.vibration = !prefs.vibration; put('prefs', prefs); $('#vibration').innerHTML = `${svgIcon('vibrate', 15)} Vibration ${prefs.vibration ? 'on' : 'off'}`; sound(); };
}

function roomHeader() {
  return `<div class="room-header"><div><div class="eyebrow">${svgIcon('spade', 11)} SECRET JOKER 2.0</div><div class="room-code">${state.mode === 'tournament' ? 'Tournament' : 'Room'}: ${state.code}</div></div>
  <div class="actions"><button class="primary" id="copy">Copy</button><button class="utility" id="invite">Copy Invite Link</button><button class="back" id="leave">Leave table</button></div></div>
  <div class="pills"><span class="pill">${svgIcon('users', 13)} ${state.players.length}/${state.max} Players</span><span class="pill">${svgIcon('trophy', 13)} Round ${state.round || 1}</span></div>`;
}

function bindHeader() {
  for (const [id, val] of [['copy', state.code], ['invite', location.origin + location.pathname + '?room=' + state.code]]) {
    $('#' + id).onclick = () => safely(async () => { await navigator.clipboard.writeText(val); toast('Copied!'); });
  }
  $('#leave').onclick = () => leaveRoomClient();
}

const rankName = r => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || r);
function cardHTML(c) { return c ? faceArt(c) : backArt(); }
function cardClass(c) { return c && ['♥', '♦'].includes(c.suit) ? 'red' : ''; }

function groupStatus(gCards, needLen, wildRank) {
  if (!gCards.length) return { label: `Need ${needLen}`, cls: '' };
  if (gCards.length !== needLen) return { label: `${gCards.length}/${needLen} cards`, cls: 'group-warn' };
  const kind = meld(gCards, wildRank);
  if (kind === 'pure') return { label: 'Pure', cls: 'group-pure' };
  if (kind === 'impure') return { label: 'Impure', cls: 'group-valid' };
  if (kind === 'set') return { label: 'Set', cls: 'group-valid' };
  return { label: 'Invalid', cls: 'group-bad' };
}

function chatHTML(s) {
  const msgs = s.chat || [];
  return `<section class="panel chat-panel"><div class="chat-head"><h3>${svgIcon('message', 17)} Table Chat</h3><small class="muted">${msgs.length} messages</small></div>
  <div class="chat-list" id="chat-list">${msgs.length ? msgs.map(m => `<div class="chat-msg ${m.playerId === s.me ? 'mine' : ''}"><span class="chat-who">${m.avatar} <strong>${esc(m.name)}</strong></span><span class="chat-text">${esc(m.text)}</span><small class="chat-time">${new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></div>`).join('') : '<p class="muted" style="margin:6px 0">Say hello to the table…</p>'}</div>
  <div class="chat-form"><input id="chat-input" maxlength="200" placeholder="Type a message…"><button type="button" class="primary" id="chat-send">Send</button></div></section>`;
}

function bindChat(draft, wasFocused) {
  const list = $('#chat-list');
  if (list) list.scrollTop = list.scrollHeight;
  const input = $('#chat-input');
  if (!input) return;
  if (draft) input.value = draft;
  if (wasFocused) {
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }
  const send = () => safely(async () => {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    await action('chat', { text });
  });
  $('#chat-send').onclick = send;
  input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); send(); } };
}

function fmtDuration(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

function updateTimers() {
  const s = state;
  if (!s) return;
  const now = Date.now() + clockOffset;
  const turnEl = $('#turn-timer');
  if (turnEl) {
    if (['draw', 'action'].includes(s.phase) && s.turnDeadline) {
      const rem = Math.max(0, s.turnDeadline - now);
      turnEl.innerHTML = `${svgIcon('clock', 13)} ${fmtDuration(rem)}`;
      turnEl.classList.toggle('urgent', rem <= 15000);
      turnEl.hidden = false;
    } else {
      turnEl.hidden = true;
    }
  }
  const gameEl = $('#game-timer');
  if (gameEl) {
    if (s.gameStartedAt) {
      const started = new Date(s.gameStartedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      gameEl.innerHTML = `${svgIcon('clock', 13)} Started ${started} · ${fmtDuration(now - s.gameStartedAt)}`;
      gameEl.hidden = false;
    } else {
      gameEl.hidden = true;
    }
  }
}

function renderRoom() {
  const s = state;
  if (!s) return;
  const chatDraft = $('#chat-input')?.value || '';
  const chatFocused = document.activeElement?.id === 'chat-input';
  if (s.phase === 'lobby') {
    $('#app').innerHTML = `<section class="panel">${roomHeader()}${settingsHTML()}<h3>Players at the table</h3><div class="players">${playerPills(s)}</div>
    <div class="room-header"><p class="muted">Waiting for ${s.players.length}/${s.max} players</p>${s.me === s.host ? `<button class="primary" id="start" ${s.players.length < 2 ? 'disabled' : ''}>${svgIcon('crown', 15)} Start Game</button>` : ''}</div></section>${chatHTML(s)}${historyHTML()}`;
    bindHeader();
    bindSettings();
    bindChat(chatDraft, chatFocused);
    if ($('#start')) $('#start').onclick = () => safely(() => action('start'));
    return;
  }

  const mine = s.turn === s.me;
  const turnPlayer = s.players.find(p => p.id === s.turn);
  const can = s.phase === 'action' && mine;
  const cards = new Map(s.hand.map(c => [c.id, c]));
  const wildRank = s.revealed && s.secret ? s.secret.rank : -1;
  const mappedGroups = groups.map(g => g.map(id => cards.get(id)).filter(Boolean));
  const readyToDeclare = validGroups(mappedGroups, wildRank);
  const groupedIds = new Set(groups.flat());
  const looseOrder = order.filter(id => !groupedIds.has(id));

  function renderCardBtn(id, i, locked = false) {
    const c = cards.get(id);
    const group = groups.findIndex(g => g.includes(id));
    const isWild = wildRank > 0 && wild(c, wildRank);
    const isPicked = s.picked === id;
    return `<button ${locked ? 'disabled' : 'draggable="true"'} data-card="${id}" style="--i:${i}" class="playing ${cardClass(c)} ${!locked && selected.has(id) ? 'selected' : ''} ${isWild ? 'wild-card' : ''} ${locked ? 'blocked-card' : ''}" aria-label="${rankName(c.rank)} ${c.suit}${isWild ? ' Wildcard' : ''}${isPicked ? ' Just picked' : ''}${locked ? ' Locked in group' : ''}">${cardHTML(c)}${isWild ? `<span class="wild-tag" title="Wildcard">${svgIcon('star', 10)}</span>` : ''}${isPicked ? '<span class="picked-tag" title="Cannot discard this turn">NEW</span>' : ''}${group >= 0 && !locked ? `<span class="group-tag">${group + 1}</span>` : ''}</button>`;
  }

  $('#app').innerHTML = `<section class="table-felt"><div class="room-header"><div><div class="eyebrow">PRIVATE CARD TABLE</div><h2>Round ${s.round}${wildRank > 0 ? ` · Wild: ${rankName(wildRank)}` : ''}</h2></div><div class="actions"><span class="pill" id="game-timer"></span><span class="pill" id="turn-timer">${svgIcon('clock', 13)} 1:00</span><span class="pill">${mine ? 'Your turn' : `Turn: ${esc(turnPlayer?.name || 'Waiting')}`}</span><button class="utility" id="leave">Leave table</button></div></div>
  <div class="players">${playerPills(s)}</div>
  <div class="table-center">
  <div class="pile"><button class="playing back-card ${s.deckCount > 1 ? 'deck-stack' : ''}" id="draw-deck" ${!(mine && s.phase === 'draw' && s.canDrawDeck) ? 'disabled' : ''}>${backArt()}</button><span>Draw Pile · ${s.deckCount}</span></div>
  <div class="pile"><button class="playing ${cardClass(s.discard)} ${s.discardCount > 1 ? 'deck-stack' : ''}" id="draw-discard" ${!(mine && s.phase === 'draw' && s.discard) ? 'disabled' : ''}>${cardHTML(s.discard)}</button><span>Discard Pile · ${s.discardCount ?? (s.discard ? 1 : 0)}</span></div>
  <div class="pile"><div class="playing ${s.revealed ? (animateReveal ? 'flip ' : '') + cardClass(s.secret) : 'joker'}">${s.revealed ? cardHTML(s.secret) : jokerArt()}</div><span>Secret Joker</span></div></div>
  <div class="panel-heading"><div><h3>Your hand</h3><p class="muted">${can ? 'Grouped cards lock together as blocks. Select loose cards to group, reveal, or discard.' : mine && s.phase === 'draw' ? 'Draw a card to begin your turn.' : 'Arrange your cards while you wait.'}</p></div>${readyToDeclare ? `<span class="pill ready-pill">${svgIcon('check', 13)} 4+3+3+3 Ready</span>` : ''}</div>
  <div class="hand ${animateDeal ? 'dealing' : ''}">${groups.map((g, gi) => {
    const gCards = mappedGroups[gi];
    if (!gCards.length) return '';
    const needLen = gi === 0 ? 4 : 3;
    const st = groupStatus(gCards, needLen, wildRank);
    return `<div class="hand-block ${st.cls}" data-unlock="${gi}" title="Tap to unlock this group"><div class="hand-block-bar"><span>G${gi + 1} · ${st.label}</span><button type="button" class="unblock-btn" data-unblock="${gi}" aria-label="Unlock Group ${gi + 1}">${svgIcon('x', 11)}</button></div><div class="hand-block-cards">${gCards.map((c, idx) => renderCardBtn(c.id, idx, true)).join('')}</div></div>`;
  }).join('')}${looseOrder.map((id, i) => renderCardBtn(id, i, false)).join('')}</div>
  <div class="actions"><button class="utility" id="sort-rank">Sort by rank</button><button class="utility" id="sort-suit">Sort by suit</button><button class="utility" id="sort-groups">Sort by groups</button><button class="utility" id="left">← Move</button><button class="utility" id="right">Move →</button><button class="utility" id="clear">Clear selection</button></div>
  <h3 style="margin-top:18px">Table Melds · 4 + 3 + 3 + 3</h3><div class="group-grid">${groups.map((g, i) => {
    const needLen = i === 0 ? 4 : 3;
    const gCards = mappedGroups[i];
    const st = groupStatus(gCards, needLen, wildRank);
    return `<button class="group ${st.cls}" data-group="${i}"><span class="group-top"><span>Group ${i + 1} · ${needLen}</span><span class="group-badge">${st.label}</span></span><div class="group-cards">${gCards.length ? gCards.map((c, idx) => {
      const isWild = wildRank > 0 && wild(c, wildRank);
      return `<div class="playing mini-card ${cardClass(c)} ${isWild ? 'wild-card' : ''}" style="--gi:${idx}" title="${rankName(c.rank)} ${c.suit}">${cardHTML(c)}${isWild ? `<span class="wild-tag">${svgIcon('star', 9)}</span>` : ''}</div>`;
    }).join('') : `<div class="group-empty">Select ${needLen} matching cards</div>`}</div></button>`;
  }).join('')}</div>
  <div class="actions"><button class="primary" id="discard" ${!can ? 'disabled' : ''}>Discard</button><button class="utility" id="reveal" ${!can || s.revealed ? 'disabled' : ''}>Reveal Secret Joker</button><button class="primary" id="declare" ${!can ? 'disabled' : ''}>Declare / Show</button></div></section>${chatHTML(s)}`;

  animateDeal = false;
  animateReveal = false;
  updateTimers();
  if (!clockInterval) clockInterval = setInterval(updateTimers, 1000);
  bindChat(chatDraft, chatFocused);
  $('#leave').onclick = () => leaveRoomClient();
  $('#draw-deck').onclick = () => safely(() => action('draw', { source: 'deck' }));
  $('#draw-discard').onclick = () => safely(() => action('draw', { source: 'discard' }));

  document.querySelectorAll('[data-unblock]').forEach(btn => btn.onclick = e => {
    e.stopPropagation();
    const gi = Number(btn.dataset.unblock);
    groups[gi] = [];
    toast(`Unlocked Group ${gi + 1}`);
    renderRoom();
  });

  document.querySelectorAll('[data-card]:not(:disabled)').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.card;
      selected.has(id) ? selected.delete(id) : selected.add(id);
      sound(390);
      renderRoom();
    };
    b.ondragstart = e => e.dataTransfer.setData('text/plain', b.dataset.card);
    b.ondragover = e => e.preventDefault();
    b.ondrop = e => {
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain'), to = order.indexOf(b.dataset.card), from = order.indexOf(id);
      if (from >= 0) {
        order.splice(from, 1);
        order.splice(to, 0, id);
        renderRoom();
      }
    };
  });

  document.querySelectorAll('[data-group]').forEach(b => b.onclick = () => {
    const i = Number(b.dataset.group), chosen = [...selected], needLen = i === 0 ? 4 : 3;
    if (!chosen.length) {
      if (groups[i].length) {
        groups[i] = [];
        toast(`Unlocked Group ${i + 1}`);
        renderRoom();
      }
      return;
    }
    if (chosen.length !== needLen) {
      toast(`Group ${i + 1} requires ${needLen} cards`);
      return;
    }
    const chosenCards = chosen.map(id => cards.get(id)).filter(Boolean);
    if (!meld(chosenCards, wildRank)) {
      toast('Selected cards must match (valid sequence or set)');
      return;
    }
    groups = groups.map((g, j) => j === i ? chosen : g.filter(id => !selected.has(id)));
    const grouped = groups.flat();
    order = [...grouped, ...order.filter(id => !grouped.includes(id))];
    selected.clear();
    sound(550);
    renderRoom();
    document.querySelector('[data-group="' + i + '"]')?.classList.add('group-pulse');
  });

  $('#sort-rank').onclick = () => { order.sort((a, b) => cards.get(a).rank - cards.get(b).rank || cards.get(a).suit.localeCompare(cards.get(b).suit)); renderRoom(); };
  $('#sort-suit').onclick = () => { order.sort((a, b) => cards.get(a).suit.localeCompare(cards.get(b).suit) || cards.get(a).rank - cards.get(b).rank); renderRoom(); };
  $('#sort-groups').onclick = () => {
    const grouped = groups.flat();
    const rest = order.filter(id => !grouped.includes(id));
    order = [...grouped, ...rest];
    renderRoom();
  };
  function move(d) {
    if (selected.size !== 1) return toast('Select one card to move');
    const id = [...selected][0], i = order.indexOf(id), j = i + d;
    if (j >= 0 && j < order.length) {
      [order[i], order[j]] = [order[j], order[i]];
      renderRoom();
    }
  }
  $('#left').onclick = () => move(-1);
  $('#right').onclick = () => move(1);
  $('#clear').onclick = () => { selected.clear(); renderRoom(); };
  $('#discard').onclick = () => safely(() => {
    if (selected.size !== 1) throw Error('Select one card to discard');
    const id = [...selected][0];
    if (id === s.picked) throw Error('Cannot discard the card you just picked from the discard pile');
    return action('discard', { id });
  });
  $('#reveal').onclick = () => safely(() => {
    let ids = [...selected];
    if (!ids.length) {
      const idx = mappedGroups.findIndex(g => g.length === 4 && ['pure', 'set'].includes(meld(g, -1)));
      if (idx >= 0) ids = groups[idx];
    }
    return action('reveal', { ids });
  });
  $('#declare').onclick = () => safely(() => {
    if (selected.size !== 1) throw Error('Select the card to discard, then declare');
    return action('declare', { id: [...selected][0], groups });
  });
  if (s.phase === 'summary') summaryModal();
}

function summaryModal() {
  const s = state, sum = s.summary;
  if (!sum) return;
  const winner = s.players.find(p => p.id === (sum.champion || sum.winner));
  const secretText = sum.secret ? `${rankName(sum.secret.rank)}${sum.secret.suit}` : '';
  const div = document.createElement('div');
  div.className = 'modal';
  div.innerHTML = `<section class="panel" role="dialog" aria-modal="true" aria-label="Round summary"><div class="eyebrow">${svgIcon('trophy', 12)} ROUND SUMMARY</div><h2>${esc(winner?.name)} ${sum.champion ? 'wins the tournament' : 'wins the round'}</h2>
  ${secretText ? `<p class="muted" style="margin-top:4px">Secret Joker for this round: <strong style="color:var(--gold)">${esc(secretText)}</strong></p>` : ''}
  ${sum.scores.map((p, idx) => `<div class="score-row"><strong>#${idx + 1} ${p.avatar} ${esc(p.name)}</strong> ${p.out ? '<span class="pill" style="margin-left:6px">Eliminated</span>' : ''} · Unmatched: +${p.score} pts · Total <span data-total="${p.total}">${p.total}</span><div class="muted">${p.hand.map(c => rankName(c.rank) + c.suit).join(' · ')}</div></div>`).join('')}
  <div class="actions" style="margin-top:16px">${s.me === s.host ? `${!sum.champion ? '<button class="primary" id="next">Next Round</button>' : ''}<button class="utility" id="lobby">Return to lobby</button>` : '<p class="muted">Waiting for the host.</p>'}</div></section>`;
  $('#app').append(div);
  const key = s.matchId + '-' + s.round;
  if (animatedSummary !== key && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    animatedSummary = key;
    div.querySelectorAll('[data-total]').forEach(el => {
      const total = Number(el.dataset.total), start = performance.now();
      function tick(now) {
        const t = Math.min(1, (now - start) / 550);
        el.textContent = Math.round(total * (1 - (1 - t) ** 3));
        if (t < 1 && el.isConnected) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }
  if ($('#next')) $('#next').onclick = () => safely(() => action('start'));
  if ($('#lobby')) $('#lobby').onclick = () => safely(() => action('lobby'));
}

function showRulesModal() {
  const existing = document.querySelector('.rules-modal');
  if (existing) { existing.remove(); return; }
  const div = document.createElement('div');
  div.className = 'modal rules-modal';
  div.innerHTML = `<section class="panel" role="dialog" aria-modal="true" aria-label="How to play Secret Joker">
    <div class="rules-header">
      <div><div class="eyebrow">${svgIcon('spade', 11)} HOUSE RULES</div><h2 style="margin-top:6px">How to Play Secret Joker</h2></div>
      <button type="button" class="utility close-btn" id="close-rules" aria-label="Close rules">${svgIcon('x', 15)} Close</button>
    </div>
    <ul class="rules-list">
      <li><strong>Goal (4 + 3 + 3 + 3):</strong> Arrange 13 cards into four valid groups—one 4-card group and three 3-card groups—then discard your 14th card to <strong>Declare / Show</strong>.</li>
      <li><strong>Required Pure Group:</strong> Every valid declaration must contain at least one natural (no-wildcard) group: a <strong>Pure sequence</strong> (consecutive cards of the same suit) or a <strong>Pure set</strong> (3 or 4 cards of the same rank in different suits).</li>
      <li><strong>Secret Joker Reveal:</strong> One hidden card is set aside each round. On your turn after drawing, select a valid 4-card pure sequence or 4-card set (same rank, all four suits) and click <strong>Reveal Secret Joker</strong> to expose it and make that rank wild for all players.</li>
      <li><strong>Turn Flow:</strong> Draw one card from the deck or discard pile, then discard one card to end your turn. You cannot immediately discard the exact card you just picked up from the discard pile.</li>
      <li><strong>Scoring &amp; Tournament Elimination:</strong> Number cards count face value; Aces and face cards (J, Q, K) count 10 points; revealed wildcards count 0. Lowest unmelded deadwood wins the round. In Tournament mode (2–20 players, default limit 100), players reaching the cumulative score limit are eliminated.</li>
    </ul>
  </section>`;
  const close = () => {
    div.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = e => { if (e.key === 'Escape') close(); };
  div.onclick = e => { if (e.target === div) close(); };
  document.addEventListener('keydown', onKey);
  document.body.append(div);
  $('#close-rules').onclick = close;
  $('#close-rules').focus();
}

$('#rules-btn').onclick = () => showRulesModal();
$('#fullscreen').onclick = () => safely(async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
  else throw Error('Fullscreen unavailable');
});
document.addEventListener('fullscreenchange', () => {
  $('#fullscreen').innerHTML = document.fullscreenElement
    ? `${svgIcon('minimize', 16)} Exit full screen`
    : `${svgIcon('maximize', 16)} Full screen`;
});

const saved = readSession();
if (saved && (!invite || invite === saved.code)) {
  safely(async () => {
    try {
      const j = await withWakeNotice(() => api('resume', saved), 'Reconnecting to table…');
      enter(j);
    } catch {
      saveSession(null);
      home();
      toast('Room session expired');
    }
  });
} else home();
