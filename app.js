import { faceArt, backArt, jokerArt } from './card-art.js';
import { meld, validGroups, wild } from './rules.js';

const $ = s => document.querySelector(s);
const icons = ['😀','😎','🤠','🥳','🦊','🐼','🐯','🐸','🐵','🐱','🐶','🦁','🐻','🐨','🐰','🐲','👾','🤖','⭐'];
const baseTitle = 'Secret Joker · Private Card Table';

function get(key, fallback) { try { return JSON.parse(localStorage.getItem('sj-' + key)) ?? fallback; } catch { return fallback; } }
function put(key, v) { localStorage.setItem('sj-' + key, JSON.stringify(v)); }
function saveSession(v) { if (v) sessionStorage.setItem('sj-session', JSON.stringify(v)); else sessionStorage.removeItem('sj-session'); }
function readSession() { try { return JSON.parse(sessionStorage.getItem('sj-session')); } catch { return null; } }

const profile = get('profile', { name: '', avatar: '😀' });
const prefs = get('prefs', { sound: true, volume: .35, vibration: false });
let history = get('history', []), state = null, session = null, stream = null, mode = 'normal', sub = '';
let selected = new Set(), groups = [[],[],[],[]], order = [], lastPhase = '', lastRound = 0;
let toastTimer, audio, animateDeal = false, animateReveal = false, animatedSummary = '', clockOffset = 0, clockInterval = null;
let invite = new URLSearchParams(location.search).get('room')?.toUpperCase() || '';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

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

async function safely(fn) { try { await fn(); } catch (e) { toast(e.message); } }

function historyHTML() {
  return `<section class="panel history-panel"><h2>📜 Game History</h2>${history.length ? history.map(h => `<div class="history-entry"><strong>${esc(h.mode === 'tournament' ? 'Tournament' : 'Normal Game')} · ${esc(h.code)}</strong><br><small>${esc(new Date(h.date).toLocaleString())} · Winner: ${esc(h.winner)}</small><div>${h.scores.map(s => esc(s.name) + ' ' + s.total).join(' · ')}</div></div>`).join('') : '<p>Completed games will appear here on this browser.</p>'}</section>`;
}

function home() {
  state = null;
  clearInterval(clockInterval);
  clockInterval = null;
  document.title = baseTitle;
  $('#app').innerHTML = `
  <section class="lobby-hero"><div class="hero-copy"><div class="eyebrow">♠ THE PRIVATE CARD TABLE ♠</div>
  <h1>Every hand has a secret.</h1><p>Gather your friends. Build your sets. Find the Secret Joker.</p>
  <div class="pills"><span class="pill">♟ Private rooms</span><span class="pill">✦ 4 + 3 + 3 + 3</span><span class="pill">♛ Multiplayer</span></div></div>
  <div class="fan" aria-hidden="true"><div class="hero-card real-card">${faceArt({ rank: 1, suit: '♠' })}</div><div class="hero-card real-card">${faceArt({ rank: 13, suit: '♥' })}</div><div class="hero-card real-card joker">${jokerArt()}</div></div></section>
  <section class="panel lobby-join-panel"><div class="panel-heading"><span class="emblem">♠</span><div><h2>Join the table</h2><p class="muted">Set up your player profile and choose how to play</p></div></div>
  <div class="setup-grid"><div><div class="profile-card"><span class="avatar-preview">${profile.avatar}</span><div><strong id="preview-name">${esc(profile.name || 'Your player profile')}</strong><small>Profile saved on this device</small></div><span class="online-dot">●</span></div>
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

function renderMode() {
  const box = $('#mode-content');
  box.innerHTML = `<div class="mode-bar"><button data-mode="normal" class="${mode === 'normal' ? 'active' : ''}" aria-pressed="${mode === 'normal'}">♠ Normal Game</button><button data-mode="tournament" class="${mode === 'tournament' ? 'active' : ''}" aria-pressed="${mode === 'tournament'}">🏆 Tournament</button></div><div id="mode-actions"></div>`;
  box.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
    mode = b.dataset.mode;
    sub = mode === 'tournament' ? 'create' : '';
    renderMode();
  });
  const a = $('#mode-actions');
  if (mode === 'normal') {
    a.innerHTML = `${countField()}<div class="action-grid" style="margin-top:14px"><div class="action-box"><p>Create a new room</p><button class="primary" id="create">♛ Create Room</button></div>
    <div class="action-box"><p>Have a room code?</p><div class="input-row"><input id="code" maxlength="6" placeholder="6-character room code" value="${esc(invite)}"><button class="join" id="join">Join Room ↗</button></div></div></div>`;
    $('#create').onclick = () => safely(() => createRoom());
    $('#join').onclick = () => safely(() => joinRoom($('#code').value));
  } else {
    if (!sub) sub = 'create';
    a.innerHTML = `<h3>🏆 Tournament Mode</h3><div class="mode-bar"><button id="tc" class="${sub === 'create' ? 'active' : ''}">Create Tournament</button><button id="tj" class="${sub === 'join' ? 'active' : ''}">Join Tournament</button></div><h3 style="margin:12px 0">${sub === 'create' ? 'Create Tournament' : 'Join Tournament'}</h3>` +
      (sub === 'create'
        ? `<p class="muted">Choose the maximum lobby size and cumulative score limit.</p>${countField()}<label for="limit" style="margin-top:10px">Cumulative score limit</label><input id="limit" type="number" min="1" max="10000" value="100"><button class="primary" id="tc-submit" style="margin-top:12px">Create Tournament</button>`
        : `<label for="code">Tournament ID</label><input id="code" maxlength="6" placeholder="Tournament ID" value="${esc(invite)}"><button class="join" id="tj-submit" style="margin-top:12px">Join Tournament ↗</button>`);
    $('#tc').onclick = () => { sub = 'create'; renderMode(); };
    $('#tj').onclick = () => { sub = 'join'; renderMode(); };
    if ($('#tc-submit')) $('#tc-submit').onclick = () => safely(() => createRoom());
    if ($('#tj-submit')) $('#tj-submit').onclick = () => safely(() => joinRoom($('#code').value, true));
  }
  a.insertAdjacentHTML('beforeend', '<p id="name-hint" class="muted" style="margin-top:8px;font-size:13px">Enter your player name to continue.</p>');
  if ($('#code')) {
    $('#code').oninput = e => { e.target.value = e.target.value.toUpperCase(); };
    $('#code').onkeydown = e => {
      if (e.key === 'Enter' && profile.name.trim()) {
        safely(() => joinRoom($('#code').value, mode === 'tournament'));
      }
    };
  }
  updateSubmit();
}

function updateSubmit() {
  for (const id of ['create', 'join', 'tc-submit', 'tj-submit']) if ($('#' + id)) $('#' + id).disabled = !profile.name.trim();
  if ($('#name-hint')) $('#name-hint').hidden = !!profile.name.trim();
}

async function createRoom() {
  const j = await api('create', { ...profile, mode, max: Number($('#max')?.value || 4), limit: Number($('#limit')?.value || 100) });
  enter(j);
}

async function joinRoom(code, tournament = false) {
  if (code.trim().length !== 6) throw Error('Enter a six-character code');
  const j = await api('join', { ...profile, code: code.trim().toUpperCase(), mode: tournament ? 'tournament' : undefined });
  enter(j);
}

function enter(j) {
  session = { code: j.state.code, token: j.token };
  saveSession(session);
  if (stream) stream.close();
  historyReset();
  accept(j.state);
  stream = new EventSource('/api/events?room=' + session.code + '&token=' + encodeURIComponent(session.token));
  stream.onmessage = e => accept(JSON.parse(e.data));
  stream.onerror = () => toast('Connection interrupted. Reconnecting…');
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
  document.title = nowMine ? '🔔 Your Turn · Secret Joker' : baseTitle;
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
  historyReset();
  window.history.replaceState(null, '', location.pathname);
  home();
}

function playerPills(s) {
  return s.players.map(p => `<div class="player ${p.id === s.turn ? 'active' : ''} ${p.out ? 'out' : ''}"><span class="emoji">${p.avatar}</span><span>${esc(p.name)} ${p.id === s.host ? '🎯' : ''}<small style="display:block">${p.out ? 'Eliminated' : s.mode === 'tournament' ? p.total + ' points' : p.count + ' cards'} · ${p.online ? 'Online' : 'Away'}</small></span></div>`).join('');
}

function settingsHTML() {
  return `<div class="settings"><button class="utility" id="sound">${prefs.sound ? '🔊 Sound on' : '🔇 Sound off'}</button><label for="volume" style="margin:0">Volume</label><input id="volume" type="range" min="0" max="1" step=".05" value="${prefs.volume}"><button class="utility" id="vibration">📳 Vibration ${prefs.vibration ? 'on' : 'off'}</button></div>`;
}

function bindSettings() {
  if (!$('#sound')) return;
  $('#sound').onclick = () => { prefs.sound = !prefs.sound; put('prefs', prefs); $('#sound').textContent = prefs.sound ? '🔊 Sound on' : '🔇 Sound off'; sound(); };
  $('#volume').oninput = e => { prefs.volume = Number(e.target.value); put('prefs', prefs); };
  $('#vibration').onclick = () => { prefs.vibration = !prefs.vibration; put('prefs', prefs); $('#vibration').textContent = '📳 Vibration ' + (prefs.vibration ? 'on' : 'off'); sound(); };
}

function roomHeader() {
  return `<div class="room-header"><div><div class="eyebrow">♠ SECRET JOKER</div><div class="room-code">${state.mode === 'tournament' ? 'Tournament' : 'Room'}: ${state.code}</div></div>
  <div class="actions"><button class="primary" id="copy">Copy</button><button class="utility" id="invite">Copy Invite Link</button><button class="back" id="leave">Leave table</button></div></div>
  <div class="pills"><span class="pill">👥 ${state.players.length}/${state.max} Players</span><span class="pill">🏆 Round ${state.round || 1}</span></div>`;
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
  if (kind === 'pure') return { label: 'Pure ✓', cls: 'group-pure' };
  if (kind === 'impure') return { label: 'Impure ✓', cls: 'group-valid' };
  if (kind === 'set') return { label: 'Set ✓', cls: 'group-valid' };
  return { label: 'Invalid ✗', cls: 'group-bad' };
}

function chatHTML(s) {
  const msgs = s.chat || [];
  return `<section class="panel chat-panel"><div class="chat-head"><h3>💬 Table Chat</h3><small class="muted">${msgs.length} messages</small></div>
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
      turnEl.textContent = `⏱ ${fmtDuration(rem)}`;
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
      gameEl.textContent = `🕒 Started ${started} · ${fmtDuration(now - s.gameStartedAt)}`;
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
    <div class="room-header"><p class="muted">Waiting for ${s.players.length}/${s.max} players</p>${s.me === s.host ? `<button class="primary" id="start" ${s.players.length < 2 ? 'disabled' : ''}>♛ Start Game</button>` : ''}</div></section>${chatHTML(s)}${historyHTML()}`;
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
    return `<button ${locked ? 'disabled' : 'draggable="true"'} data-card="${id}" style="--i:${i}" class="playing ${cardClass(c)} ${!locked && selected.has(id) ? 'selected' : ''} ${isWild ? 'wild-card' : ''} ${locked ? 'blocked-card' : ''}" aria-label="${rankName(c.rank)} ${c.suit}${isWild ? ' Wildcard' : ''}${isPicked ? ' Just picked' : ''}${locked ? ' Locked in group' : ''}">${cardHTML(c)}${isWild ? '<span class="wild-tag" title="Wildcard">★</span>' : ''}${isPicked ? '<span class="picked-tag" title="Cannot discard this turn">NEW</span>' : ''}${group >= 0 && !locked ? `<span class="group-tag">${group + 1}</span>` : ''}</button>`;
  }

  $('#app').innerHTML = `<section class="table-felt"><div class="room-header"><div><div class="eyebrow">PRIVATE CARD TABLE</div><h2>Round ${s.round}${wildRank > 0 ? ` · Wild: ${rankName(wildRank)}` : ''}</h2></div><div class="actions"><span class="pill" id="game-timer"></span><span class="pill" id="turn-timer">⏱ 1:00</span><span class="pill">${mine ? 'Your turn' : `Turn: ${esc(turnPlayer?.name || 'Waiting')}`}</span><button class="utility" id="leave">Leave table</button></div></div>
  <div class="players">${playerPills(s)}</div>
  <div class="table-center">
  <div class="pile"><button class="playing back-card ${s.deckCount > 1 ? 'deck-stack' : ''}" id="draw-deck" ${!(mine && s.phase === 'draw' && s.canDrawDeck) ? 'disabled' : ''}>${backArt()}</button><span>Draw Pile · ${s.deckCount}</span></div>
  <div class="pile"><button class="playing ${cardClass(s.discard)} ${s.discardCount > 1 ? 'deck-stack' : ''}" id="draw-discard" ${!(mine && s.phase === 'draw' && s.discard) ? 'disabled' : ''}>${cardHTML(s.discard)}</button><span>Discard Pile · ${s.discardCount ?? (s.discard ? 1 : 0)}</span></div>
  <div class="pile"><div class="playing ${s.revealed ? (animateReveal ? 'flip ' : '') + cardClass(s.secret) : 'joker'}">${s.revealed ? cardHTML(s.secret) : jokerArt()}</div><span>Secret Joker</span></div></div>
  <div class="panel-heading"><div><h3>Your hand</h3><p class="muted">${can ? 'Grouped cards lock together as blocks. Select loose cards to group, reveal, or discard.' : mine && s.phase === 'draw' ? 'Draw a card to begin your turn.' : 'Arrange your cards while you wait.'}</p></div>${readyToDeclare ? '<span class="pill ready-pill">✓ 4+3+3+3 Ready</span>' : ''}</div>
  <div class="hand ${animateDeal ? 'dealing' : ''}">${groups.map((g, gi) => {
    const gCards = mappedGroups[gi];
    if (!gCards.length) return '';
    const needLen = gi === 0 ? 4 : 3;
    const st = groupStatus(gCards, needLen, wildRank);
    return `<div class="hand-block ${st.cls}" data-unlock="${gi}" title="Tap × to unlock this group"><div class="hand-block-bar"><span>G${gi + 1} · ${st.label}</span><button type="button" class="unblock-btn" data-unblock="${gi}" aria-label="Unlock Group ${gi + 1}">×</button></div><div class="hand-block-cards">${gCards.map((c, idx) => renderCardBtn(c.id, idx, true)).join('')}</div></div>`;
  }).join('')}${looseOrder.map((id, i) => renderCardBtn(id, i, false)).join('')}</div>
  <div class="actions"><button class="utility" id="sort-rank">Sort by rank</button><button class="utility" id="sort-suit">Sort by suit</button><button class="utility" id="sort-groups">Sort by groups</button><button class="utility" id="left">← Move</button><button class="utility" id="right">Move →</button><button class="utility" id="clear">Clear selection</button></div>
  <h3 style="margin-top:18px">Table Melds · 4 + 3 + 3 + 3</h3><div class="group-grid">${groups.map((g, i) => {
    const needLen = i === 0 ? 4 : 3;
    const gCards = mappedGroups[i];
    const st = groupStatus(gCards, needLen, wildRank);
    return `<button class="group ${st.cls}" data-group="${i}"><span class="group-top"><span>Group ${i + 1} · ${needLen}</span><span class="group-badge">${st.label}</span></span><div class="group-cards">${gCards.length ? gCards.map((c, idx) => {
      const isWild = wildRank > 0 && wild(c, wildRank);
      return `<div class="playing mini-card ${cardClass(c)} ${isWild ? 'wild-card' : ''}" style="--gi:${idx}" title="${rankName(c.rank)} ${c.suit}">${cardHTML(c)}${isWild ? '<span class="wild-tag">★</span>' : ''}</div>`;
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
    if (id === s.picked) throw Error('Cannot discard the card just picked from discard');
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
  div.innerHTML = `<section class="panel" role="dialog" aria-modal="true" aria-label="Round summary"><div class="eyebrow">🏆 ROUND SUMMARY</div><h2>${esc(winner?.name)} ${sum.champion ? 'wins the tournament' : 'wins the round'}</h2>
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
    <div class="room-header"><div class="eyebrow">♠ HOUSE RULES</div><button class="utility" id="close-rules">Close</button></div>
    <h2 style="margin-top:6px">How to Play Secret Joker</h2>
    <ul class="rules-list">
      <li><strong>Goal (4 + 3 + 3 + 3):</strong> Arrange 13 cards into four valid groups (one 4-card group and three 3-card groups), then discard your 14th card to Declare / Show.</li>
      <li><strong>Pure Sequence or Pure Set:</strong> Every declaration requires at least one natural (no-wildcard) group—either a pure sequence (consecutive cards of the same suit) or a pure set (3 or 4 cards of the same rank in different suits).</li>
      <li><strong>Secret Joker:</strong> One hidden card is set aside each round. On your turn after drawing, select a <strong>4-card</strong> pure sequence or 4-card set (same rank, all 4 suits) and click <em>Reveal Secret Joker</em> to make that rank wild for everyone.</li>
      <li><strong>Turn Flow:</strong> Draw from the deck or discard pile, then discard one card to end your turn. You cannot immediately discard the card you just picked from the discard pile.</li>
      <li><strong>Scoring:</strong> Number cards count face value, Aces &amp; face cards count 10, and revealed wildcards count 0. Lowest unmelded deadwood wins; in Tournaments, reaching the score limit eliminates you.</li>
    </ul>
  </section>`;
  div.onclick = e => { if (e.target === div) div.remove(); };
  document.body.append(div);
  $('#close-rules').onclick = () => div.remove();
}

$('#rules-btn').onclick = () => showRulesModal();
$('#fullscreen').onclick = () => safely(async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
  else throw Error('Fullscreen unavailable');
});
document.addEventListener('fullscreenchange', () => {
  $('#fullscreen').textContent = document.fullscreenElement ? '⛶ Exit full screen' : '⛶ Full screen';
});

const saved = readSession();
if (saved && (!invite || invite === saved.code)) {
  safely(async () => {
    try { const j = await api('resume', saved); enter(j); }
    catch { saveSession(null); home(); toast('Room session expired'); }
  });
} else home();
