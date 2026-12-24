import { faceArt, backArt, jokerArt } from './card-art.js';
const $=s=>document.querySelector(s);
const icons=['😀','😎','🤠','🥳','🦊','🐼','🐯','🐸','🐵','🐱','🐶','🦁','🐻','🐨','🐰','🐲','👾','🤖','⭐'];
function get(key,fallback) { try{return JSON.parse(localStorage.getItem('sj-'+key))??fallback;}catch{return fallback;} }
function put(key,v) { localStorage.setItem('sj-'+key,JSON.stringify(v)); }
function saveSession(v) { if(v) sessionStorage.setItem('sj-session',JSON.stringify(v)); else sessionStorage.removeItem('sj-session'); }
function readSession() { try{return JSON.parse(sessionStorage.getItem('sj-session'));}catch{return null;} }
const profile=get('profile',{name:'',avatar:'😀'}), prefs=get('prefs',{sound:true,volume:.35,vibration:false});
let history=get('history',[]), state=null, session=null, stream=null, mode='normal', sub='', selected=new Set(), groups=[[],[],[],[]], order=[], lastPhase='', lastRound=0, toastTimer, audio, animateDeal=false, animateReveal=false, animatedSummary='';
let invite=new URLSearchParams(location.search).get('room')?.toUpperCase()||'';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(s) { $('#toast').textContent=s; $('#toast').classList.add('visible'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),2600); }
function sound(freq=440) {
  if(prefs.sound) try {
    audio??=new AudioContext(); if(audio.state==='suspended') audio.resume();
    const o=audio.createOscillator(),g=audio.createGain(); o.type='sine'; o.frequency.value=freq;
    g.gain.setValueAtTime(Math.max(.001,prefs.volume*.12),audio.currentTime);
    g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.15); o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+.16);
  } catch {}
  if(prefs.vibration&&navigator.vibrate) navigator.vibrate(25);
}
async function api(path,data) {
  const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const j=await r.json(); if(!r.ok) throw Error(j.error||'Request failed'); return j;
}
async function safely(fn) { try{await fn();}catch(e){toast(e.message);} }
function historyHTML() {
  return `<section class="panel history-panel"><h2>📜 Game History</h2>${history.length?history.map(h=>`<div class="history-entry"><strong>${esc(h.mode==='tournament'?'Tournament':'Normal Game')} · ${esc(h.code)}</strong><br><small>${esc(new Date(h.date).toLocaleString())} · Winner: ${esc(h.winner)}</small><div>${h.scores.map(s=>esc(s.name)+' '+s.total).join(' · ')}</div></div>`).join(''):'<p>Completed games will appear here on this browser.</p>'}</section>`;
}
function home() {
  state=null; $('#app').innerHTML=`
  <section class="lobby-hero"><div class="hero-copy"><div class="eyebrow">♠ THE PRIVATE CARD TABLE ♠</div>
  <h1>Every hand has a secret.</h1><p>Gather your friends. Build your sets. Find the Secret Joker.</p>
  <div class="pills"><span class="pill">♟ Private rooms</span><span class="pill">✦ 4 + 3 + 3 + 3</span><span class="pill">♛ Multiplayer</span></div></div>
  <div class="fan" aria-hidden="true"><div class="hero-card real-card">${faceArt({rank:1,suit:'♠'})}</div><div class="hero-card real-card">${faceArt({rank:13,suit:'♥'})}</div><div class="hero-card real-card joker">${jokerArt()}</div></div></section>
  <section class="panel lobby-join-panel"><div class="panel-heading"><span class="emblem">♠</span><div><h2>Join the table</h2><p class="muted">Set up your player profile and choose how to play</p></div></div>
  <div class="setup-grid"><div><div class="profile-card"><span class="avatar-preview">${profile.avatar}</span><div><strong id="preview-name">${esc(profile.name||'Your player profile')}</strong><small>Profile saved on this device</small></div><span class="online-dot">●</span></div>
  <label for="name">Player name</label><input id="name" maxlength="24" placeholder="Enter your name" value="${esc(profile.name)}">
  <div class="field-label" style="margin-top:14px">Choose an avatar</div><div class="avatar-grid">${icons.map(a=>`<button class="avatar-btn ${a===profile.avatar?'selected':''}" data-avatar="${a}" aria-label="Avatar ${a}" aria-pressed="${a===profile.avatar}">${a}</button>`).join('')}</div>
  </div><div><div id="mode-content"></div></div></div></section>${historyHTML()}`;
  $('#name').oninput=e=>{profile.name=e.target.value;put('profile',profile);$('#preview-name').textContent=profile.name.trim()||'Your player profile';updateSubmit();};
  document.querySelectorAll('[data-avatar]').forEach(b=>b.onclick=()=>{profile.avatar=b.dataset.avatar;put('profile',profile);document.querySelector('.avatar-preview').textContent=profile.avatar;document.querySelectorAll('[data-avatar]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',x===b);});sound(520);});
  renderMode();
}
function countField() { return `<label for="max">Maximum players</label><select id="max">${Array.from({length:19},(_,i)=>`<option value="${i+2}" ${i===2?'selected':''}>${i+2} players</option>`).join('')}</select>`; }
function renderMode() {
  const box=$('#mode-content');
  box.innerHTML=`<div class="mode-bar"><button data-mode="normal" class="${mode==='normal'?'active':''}" aria-pressed="${mode==='normal'}">♠ Normal Game</button><button data-mode="tournament" class="${mode==='tournament'?'active':''}" aria-pressed="${mode==='tournament'}">🏆 Tournament</button></div><div id="mode-actions"></div>`;
  box.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;sub=mode==='tournament'?'create':'';renderMode();});
  const a=$('#mode-actions');
  if(mode==='normal') {
    a.innerHTML=`${countField()}<div class="action-grid" style="margin-top:14px"><div class="action-box"><p>Create a new room</p><button class="primary" id="create">♛ Create Room</button></div>
    <div class="action-box"><p>Have a room code?</p><div class="input-row"><input id="code" maxlength="6" placeholder="6-character room code" value="${esc(invite)}"><button class="join" id="join">Join Room ↗</button></div></div></div>`;
    $('#create').onclick=()=>safely(()=>createRoom()); $('#join').onclick=()=>safely(()=>joinRoom($('#code').value));
  } else {
    if(!sub) sub='create';
    a.innerHTML=`<h3>🏆 Tournament Mode</h3><div class="mode-bar"><button id="tc" class="${sub==='create'?'active':''}">Create Tournament</button><button id="tj" class="${sub==='join'?'active':''}">Join Tournament</button></div><h3 style="margin:12px 0">${sub==='create'?'Create Tournament':'Join Tournament'}</h3>`+
    (sub==='create'?`<p class="muted">Choose the maximum lobby size and cumulative score limit.</p>${countField()}<label for="limit" style="margin-top:10px">Cumulative score limit</label><input id="limit" type="number" min="1" max="10000" value="100"><button class="primary" id="tc-submit" style="margin-top:12px">Create Tournament</button>`:
    `<label for="code">Tournament ID</label><input id="code" maxlength="6" placeholder="Tournament ID"><button class="join" id="tj-submit" style="margin-top:12px">Join Tournament ↗</button>`);
    $('#tc').onclick=()=>{sub='create';renderMode();};$('#tj').onclick=()=>{sub='join';renderMode();};
    if($('#tc-submit')) $('#tc-submit').onclick=()=>safely(()=>createRoom()); if($('#tj-submit')) $('#tj-submit').onclick=()=>safely(()=>joinRoom($('#code').value,true));
    a.insertAdjacentHTML('beforeend','<p id="name-hint" class="muted" style="margin-top:8px;font-size:13px">Enter your player name to continue.</p>');
  }
  if($('#code')) $('#code').oninput=e=>e.target.value=e.target.value.toUpperCase();
  updateSubmit();
}
function updateSubmit() {
  for(const id of ['create','join','tc-submit','tj-submit']) if($('#'+id)) $('#'+id).disabled=!profile.name.trim();
  if($('#name-hint')) $('#name-hint').hidden=!!profile.name.trim();
}
async function createRoom() {
  const j=await api('create',{...profile,mode,max:Number($('#max')?.value||4),limit:Number($('#limit')?.value||100)}); enter(j);
}
async function joinRoom(code,tournament=false) {
  if(code.trim().length!==6) throw Error('Enter a six-character code');
  const j=await api('join',{...profile,code:code.trim().toUpperCase(),mode:tournament?'tournament':undefined});
  enter(j);
}
function enter(j) {
  session={code:j.state.code,token:j.token}; saveSession(session);
  if(stream) stream.close();
  historyReset(); accept(j.state);
  stream=new EventSource('/api/events?room='+session.code+'&token='+encodeURIComponent(session.token));
  stream.onmessage=e=>accept(JSON.parse(e.data)); stream.onerror=()=>toast('Connection interrupted. Reconnecting…');
  window.history.replaceState(null,'',location.pathname+'?room='+session.code);
}
function historyReset(){selected.clear();groups=[[],[],[],[]];order=[];lastPhase='';lastRound=0;}
function accept(s) {
  const prev=state;
  if(prev && prev.code===s.code && s.revision<prev.revision) return;
  if(s.round>0 && lastRound!==s.round && s.phase!=='summary') animateDeal=true;
  if(s.revealed && !prev?.revealed) animateReveal=true;
  if(lastRound!==s.round || (lastPhase==='summary'&&s.phase!=='summary')) {historyReset();}
  if(prev && prev.phase!==s.phase) sound(s.phase==='summary'?740:480);
  state=s; lastRound=s.round;lastPhase=s.phase;
  const ids=new Set(s.hand.map(c=>c.id)); order=order.filter(id=>ids.has(id)); for(const c of s.hand) if(!order.includes(c.id)) order.push(c.id);
  selected=new Set([...selected].filter(id=>ids.has(id))); groups=groups.map(g=>g.filter(id=>ids.has(id)));
  if(s.phase==='summary' && s.summary && (s.mode==='normal'||s.summary.champion)) {
    const key=s.matchId+'-'+s.round;
    if(!history.some(h=>h.key===key)) {
      const win=s.summary.scores.find(q=>q.id===(s.summary.champion||s.summary.winner));
      history.unshift({key,code:s.code,mode:s.mode,date:Date.now(),winner:win?.name||'',scores:s.summary.scores.map(({name,total})=>({name,total}))});
      history=history.slice(0,50);put('history',history);
    }
  }
  renderRoom();
}
async function action(action,data={}) {
  const source=action==='draw'?$(data.source==='deck'?'#draw-deck':'#draw-discard'):action==='discard' ? document.querySelector('[data-card="'+data.id+'"]'):null;
  const rect=source?.getBoundingClientRect(), face=source?.innerHTML;
  const j=await api('action',{...session,action,...data}); accept(j.state);
  if(rect && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const target=action==='draw'?document.querySelector('[data-card="'+j.state.hand.at(-1)?.id+'"]'):$('#draw-discard');
    if(target) {
      const end=target.getBoundingClientRect(), ghost=document.createElement('div');
      ghost.className='playing '+(action==='draw'&&data.source==='deck'?'back-card':'');
      ghost.innerHTML=face;Object.assign(ghost.style,{position:'fixed',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',zIndex:15,pointerEvents:'none'});
      document.body.append(ghost);
      const x=end.left-rect.left,y=end.top-rect.top;
      const motion=ghost.animate([{transform:'translate(0,0) rotate(0)'},{transform:'translate('+x*.5+'px,'+(y*.5-38)+'px) rotate(-8deg)',offset:.5},{transform:'translate('+x+'px,'+y+'px) rotate(0)'}],{duration:480,easing:'cubic-bezier(.22,1,.36,1)'});
      motion.onfinish=()=>ghost.remove();motion.oncancel=()=>ghost.remove();
    }
  }
}
function playerPills(s) {
  return s.players.map(p=>`<div class="player ${p.id===s.turn?'active':''} ${p.out?'out':''}"><span class="emoji">${p.avatar}</span><span>${esc(p.name)} ${p.id===s.host?'🎯':''}<small style="display:block">${p.out?'Eliminated':s.mode==='tournament'?p.total+' points':p.count+' cards'} · ${p.online?'Online':'Away'}</small></span></div>`).join('');
}
function settingsHTML() { return `<div class="settings"><button class="utility" id="sound">${prefs.sound?'🔊 Sound on':'🔇 Sound off'}</button><label for="volume" style="margin:0">Volume</label><input id="volume" type="range" min="0" max="1" step=".05" value="${prefs.volume}"><button class="utility" id="vibration">📳 Vibration ${prefs.vibration?'on':'off'}</button></div>`; }
function bindSettings() {
  if(!$('#sound')) return;
  $('#sound').onclick=()=>{prefs.sound=!prefs.sound;put('prefs',prefs);$('#sound').textContent=prefs.sound?'🔊 Sound on':'🔇 Sound off';sound();};
  $('#volume').oninput=e=>{prefs.volume=Number(e.target.value);put('prefs',prefs);};
  $('#vibration').onclick=()=>{prefs.vibration=!prefs.vibration;put('prefs',prefs);$('#vibration').textContent='📳 Vibration '+(prefs.vibration?'on':'off');sound();};
}
function roomHeader() {
  return `<div class="room-header"><div><div class="eyebrow">♠ SECRET JOKER</div><div class="room-code">${state.mode==='tournament'?'Tournament':'Room'}: ${state.code}</div></div>
  <div class="actions"><button class="primary" id="copy">Copy</button><button class="utility" id="invite">Copy Invite Link</button><button class="back" id="leave">Leave view</button></div></div>
  <div class="pills"><span class="pill">👥 ${state.players.length}/${state.max} Players</span><span class="pill">🏆 Round ${state.round||1}</span></div>`;
}
function bindHeader() {
  for(const [id,val] of [['copy',state.code],['invite',location.origin+location.pathname+'?room='+state.code]]) $('#'+id).onclick=()=>safely(async()=>{await navigator.clipboard.writeText(val);toast('Copied!');});
  $('#leave').onclick=()=>{stream?.close();stream=null;session=null;saveSession(null);historyReset();window.history.replaceState(null,'',location.pathname);home();};
}
const rankName=r=>({1:'A',11:'J',12:'Q',13:'K'}[r]||r);
function cardHTML(c) { return c?faceArt(c):backArt(); }
function cardClass(c) { return c&&['♥','♦'].includes(c.suit)?'red':''; }
function renderRoom() {
  const s=state;if(!s)return;
  if(s.phase==='lobby') {
    $('#app').innerHTML=`<section class="panel">${roomHeader()}${settingsHTML()}<h3>Players at the table</h3><div class="players">${playerPills(s)}</div>
    <div class="room-header"><p class="muted">Waiting for ${s.players.length}/${s.max} players</p>${s.me===s.host?`<button class="primary" id="start">♛ Start Game</button>`:''}</div></section>${historyHTML()}`;
    bindHeader();bindSettings(); if($('#start')) $('#start').onclick=()=>safely(()=>action('start'));return;
  }
  const mine=s.turn===s.me, can=s.phase==='action'&&mine, cards=new Map(s.hand.map(c=>[c.id,c]));
  $('#app').innerHTML=`<section class="table-felt"><div class="room-header"><div><div class="eyebrow">PRIVATE CARD TABLE</div><h2>Round ${s.round}</h2></div><div class="actions"><span class="pill">${mine?'Your turn':'Waiting for turn'}</span><button class="utility" id="leave">Leave view</button></div></div>
  <div class="players">${playerPills(s)}</div><div class="table-center">
  <div class="pile"><button class="playing back-card" id="draw-deck" ${!(mine&&s.phase==='draw'&&s.canDrawDeck)?'disabled':''}>${backArt()}</button>Draw Pile · ${s.deckCount}</div>
  <div class="pile"><button class="playing ${cardClass(s.discard)}" id="draw-discard" ${!(mine&&s.phase==='draw'&&s.discard)?'disabled':''}>${cardHTML(s.discard)}</button>Discard Pile</div>
  <div class="pile"><div class="playing ${s.revealed?(animateReveal?'flip ':'')+cardClass(s.secret):'back-card'}">${s.revealed?cardHTML(s.secret):backArt()}</div><div>Secret Joker</div></div></div>
  <div class="panel-heading"><div><h3>Your hand</h3><p class="muted">${can?'Select cards to group, reveal or discard.':mine&&s.phase==='draw'?'Draw a card to begin your turn.':'Arrange your cards while you wait.'}</p></div></div>
  <div class="hand ${animateDeal?'dealing':''}">${order.map((id,i)=>{const c=cards.get(id),group=groups.findIndex(g=>g.includes(id));return `<button draggable="true" data-card="${id}" style="--i:${i}" class="playing ${cardClass(c)} ${selected.has(id)?'selected':''}" aria-label="${rankName(c.rank)} ${c.suit}">${cardHTML(c)}${group>=0?`<span class="group-tag">${group+1}</span>`:''}</button>`;}).join('')}</div>
  <div class="actions"><button class="utility" id="sort-rank">Sort by rank</button><button class="utility" id="sort-suit">Sort by suit</button><button class="utility" id="left">← Move</button><button class="utility" id="right">Move →</button><button class="utility" id="clear">Clear selection</button></div>
  <h3 style="margin-top:18px">Set groups · 4 + 3 + 3 + 3</h3><div class="group-grid">${groups.map((g,i)=>`<button class="group" data-group="${i}">Group ${i+1} · ${i===0?4:3}<span class="mini">${g.map(id=>{const c=cards.get(id);return c?rankName(c.rank)+c.suit:'';}).join(' ')||'Select cards, then tap'}</span></button>`).join('')}</div>
  <div class="actions"><button class="primary" id="discard" ${!can?'disabled':''}>Discard</button><button class="utility" id="reveal" ${!can||s.revealed?'disabled':''}>Reveal Secret Joker</button><button class="primary" id="declare" ${!can?'disabled':''}>Declare / Show</button></div></section>`;
  animateDeal=false;animateReveal=false;
  $('#leave').onclick=()=>{stream?.close();session=null;saveSession(null);historyReset();window.history.replaceState(null,'',location.pathname);home();};
  $('#draw-deck').onclick=()=>safely(()=>action('draw',{source:'deck'}));$('#draw-discard').onclick=()=>safely(()=>action('draw',{source:'discard'}));
  document.querySelectorAll('[data-card]').forEach(b=>{
    b.onclick=()=>{const id=b.dataset.card;selected.has(id)?selected.delete(id):selected.add(id);sound(390);renderRoom();};
    b.ondragstart=e=>e.dataTransfer.setData('text/plain',b.dataset.card);
    b.ondragover=e=>e.preventDefault();b.ondrop=e=>{e.preventDefault();const id=e.dataTransfer.getData('text/plain'),to=order.indexOf(b.dataset.card),from=order.indexOf(id);if(from>=0){order.splice(from,1);order.splice(to,0,id);renderRoom();}};
  });
  document.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>{
    const i=Number(b.dataset.group), chosen=[...selected], max=i===0?4:3;
    if(chosen.length>max){toast('Too many cards for this group');return;}
    groups=groups.map((g,j)=>j===i?chosen:g.filter(id=>!selected.has(id)));selected.clear();sound(550);renderRoom();
    document.querySelector('[data-group="'+i+'"]')?.classList.add('group-pulse');
  });
  $('#sort-rank').onclick=()=>{order.sort((a,b)=>cards.get(a).rank-cards.get(b).rank||cards.get(a).suit.localeCompare(cards.get(b).suit));renderRoom();};
  $('#sort-suit').onclick=()=>{order.sort((a,b)=>cards.get(a).suit.localeCompare(cards.get(b).suit)||cards.get(a).rank-cards.get(b).rank);renderRoom();};
  function move(d){if(selected.size!==1)return toast('Select one card to move');const id=[...selected][0],i=order.indexOf(id),j=i+d;if(j>=0&&j<order.length){[order[i],order[j]]=[order[j],order[i]];renderRoom();}}
  $('#left').onclick=()=>move(-1);$('#right').onclick=()=>move(1);$('#clear').onclick=()=>{selected.clear();renderRoom();};
  $('#discard').onclick=()=>safely(()=>{if(selected.size!==1)throw Error('Select one card to discard');return action('discard',{id:[...selected][0]});});
  $('#reveal').onclick=()=>safely(()=>action('reveal',{ids:[...selected]}));
  $('#declare').onclick=()=>safely(()=>{if(selected.size!==1)throw Error('Select the card to discard, then declare');return action('declare',{id:[...selected][0],groups});});
  if(s.phase==='summary') summaryModal();
}
function summaryModal() {
  const s=state, sum=s.summary;if(!sum)return;
  const winner=s.players.find(p=>p.id===(sum.champion||sum.winner));
  const div=document.createElement('div');div.className='modal';div.innerHTML=`<section class="panel" role="dialog" aria-modal="true" aria-label="Round summary"><div class="eyebrow">🏆 ROUND SUMMARY</div><h2>${esc(winner?.name)} ${sum.champion?'wins the tournament':'wins the round'}</h2>
  ${sum.scores.map(p=>`<div class="score-row"><strong>${p.avatar} ${esc(p.name)}</strong> · +${p.score} points · Total <span data-total="${p.total}">${p.total}</span><div class="muted">${p.hand.map(c=>rankName(c.rank)+c.suit).join(' · ')}</div></div>`).join('')}
  <div class="actions" style="margin-top:16px">${s.me===s.host?`${!sum.champion?'<button class="primary" id="next">Next Round</button>':''}<button class="utility" id="lobby">Return to lobby</button>`:'<p class="muted">Waiting for the host.</p>'}</div></section>`;
  $('#app').append(div);
  const key=s.matchId+'-'+s.round;
  if(animatedSummary!==key && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    animatedSummary=key;
    div.querySelectorAll('[data-total]').forEach(el=>{
      const total=Number(el.dataset.total),start=performance.now();
      function tick(now){const t=Math.min(1,(now-start)/550);el.textContent=Math.round(total*(1-(1-t)**3));if(t<1&&el.isConnected)requestAnimationFrame(tick);}
      requestAnimationFrame(tick);
    });
  }
  if($('#next')) $('#next').onclick=()=>safely(()=>action('start'));
  if($('#lobby')) $('#lobby').onclick=()=>safely(()=>action('lobby'));
}
$('#fullscreen').onclick=()=>safely(async()=>{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else throw Error('Fullscreen unavailable');});
document.addEventListener('fullscreenchange',()=>$('#fullscreen').textContent=document.fullscreenElement?'⛶ Exit full screen':'⛶ Full screen');
const saved=readSession();
if(saved && (!invite||invite===saved.code)) {
  safely(async()=>{try{const j=await api('resume',saved);enter(j);}catch{saveSession(null);home();toast('Room session expired');}});
} else home();
