import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomInt, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { avatars, startRound, drawCard, discardCard, reveal, declare, leaveRoom, autoTurn } from './engine.js';

const rooms=new Map();
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function code() {
  let s;
  do { s=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join(''); } while(rooms.has(s));
  return s;
}
function player(body) {
  const name=String(body.name||'').trim().slice(0,24);
  if(!name || !avatars.includes(body.avatar)) throw Error('Enter a name and choose an avatar');
  return {id:randomUUID(),token:randomUUID(),name,avatar:body.avatar,hand:[],total:0,roundPoints:0,out:false,connections:new Set()};
}
function view(r,p) {
  return {code:r.code,revision:r.revision||0,matchId:r.matchId,mode:r.mode,max:r.max,limit:r.limit,host:r.host,phase:r.phase,round:r.round,turn:r.turn,
    gameStartedAt:r.gameStartedAt||null,turnDeadline:r.turnDeadline||null,serverNow:Date.now(),
    revealed:r.revealed||false,secret:r.revealed?r.secret:null,discard:r.discard?.at(-1)||null,discardCount:r.discard?.length||0,
    deckCount:r.deck?.length||0,canDrawDeck:!!(r.deck?.length||r.discard?.length>1),
    players:r.players.map(q=>({id:q.id,name:q.name,avatar:q.avatar,count:q.hand.length,total:q.total,out:q.out,online:q.connections.size>0})),
    me:p.id,hand:p.hand,picked:r.turn===p.id?r.picked:null,summary:r.summary,chat:r.chat||[]};
}
function broadcast(r) {
  r.updated=Date.now(); r.revision=(r.revision||0)+1;
  for(const p of r.players) for(const res of p.connections) res.write('data: '+JSON.stringify(view(r,p))+'\n\n');
}
function json(res,status,obj) { res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}); res.end(JSON.stringify(obj)); }
async function body(req) {
  let s=''; for await(const chunk of req) { s+=chunk; if(s.length>16000) throw Error('Request too large'); }
  try { return JSON.parse(s||'{}'); } catch { throw Error('Invalid JSON'); }
}
function member(r,token) { const p=r?.players.find(p=>p.token===token); if(!p) throw Error('Room session expired'); return p; }
export function createServer() {
return http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/health' && req.method==='GET') return json(res,200,{status:'ok'});
    const cardFile=url.pathname.match(/^\/cards\/((?:spades|hearts|diamonds|clubs)-(?:[1-9]|1[0-3])\.svg|joker\.svg|back\.svg|joker-custom\.png)$/);
    if(cardFile && req.method==='GET') {
      const data=await readFile(new URL('./assets/cards/'+cardFile[1],import.meta.url));
      const mime=cardFile[1].endsWith('.png')?'image/png':'image/svg+xml';
      res.writeHead(200,{'Content-Type':mime,'Cache-Control':'public, max-age=86400'});return res.end(data);
    }
    if(url.pathname==='/api/events' && req.method==='GET') {
      const r=rooms.get(String(url.searchParams.get('room')||'').toUpperCase()); const p=member(r,url.searchParams.get('token'));
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive'});
      p.connections.add(res); broadcast(r);
      const timer=setInterval(()=>res.write(': heartbeat\n\n'),20000);
      req.on('close',()=>{clearInterval(timer); p.connections.delete(res); broadcast(r);});
      return;
    }
    if(url.pathname.startsWith('/api/') && req.method==='POST') {
      const b=await body(req);
      if(url.pathname==='/api/create') {
        const p=player(b), max=Number(b.max), limit=Number(b.limit||100);
        if(!Number.isInteger(max)||max<2||max>20||!Number.isInteger(limit)||limit<1||limit>10000) throw Error('Invalid room settings');
        const r={code:code(),mode:b.mode==='tournament'?'tournament':'normal',max,limit,host:p.id,players:[p],phase:'lobby',round:0,chat:[],updated:Date.now()};
        rooms.set(r.code,r); return json(res,200,{token:p.token,state:view(r,p)});
      }
      const r=rooms.get(String(b.code||'').toUpperCase()); if(!r) throw Error('Room not found');
      if(url.pathname==='/api/join') {
        if(r.phase!=='lobby'||r.players.length>=r.max) throw Error('Room is full or already playing');
        if(b.mode && b.mode!==r.mode) throw Error('This code belongs to a different game mode');
        const p=player(b); r.players.push(p); broadcast(r); return json(res,200,{token:p.token,state:view(r,p)});
      }
      const p=member(r,b.token);
      if(url.pathname==='/api/resume') return json(res,200,{token:p.token,state:view(r,p)});
      if(url.pathname!=='/api/action') return json(res,404,{error:'Not found'});
      if(b.action==='start') {
        if(r.host!==p.id || !['lobby','summary'].includes(r.phase)) throw Error('Only the host can start');
        if(r.players.filter(q=>!q.out).length<2) throw Error('Need at least two players');
        if(r.phase==='summary' && r.summary?.champion) throw Error('Tournament complete');
        if(r.phase==='lobby') { r.matchId=randomUUID(); r.gameStartedAt=Date.now(); }
        startRound(r);
      } else if(b.action==='lobby') {
        if(r.host!==p.id||r.phase!=='summary') throw Error('Only the host can return to lobby');
        r.phase='lobby'; r.round=0; r.summary=null; r.revealed=false; r.gameStartedAt=null; r.turnDeadline=null;
        for(const q of r.players) {q.hand=[]; q.total=0; q.out=false; q.roundPoints=0;}
      } else if(b.action==='draw') drawCard(r,p,b.source);
      else if(b.action==='discard') discardCard(r,p,b.id);
      else if(b.action==='reveal') reveal(r,p,b.ids);
      else if(b.action==='declare') declare(r,p,b.id,b.groups);
      else if(b.action==='chat') {
        const text=String(b.text||'').trim().slice(0,200);
        if(!text) throw Error('Enter a message');
        r.chat??=[];
        r.chat.push({id:randomUUID(),playerId:p.id,name:p.name,avatar:p.avatar,text,at:Date.now()});
        if(r.chat.length>50) r.chat=r.chat.slice(-50);
      }
      else if(b.action==='leave') {
        leaveRoom(r,p);
        for(const res of p.connections) res.end();
        p.connections.clear();
        if(!r.players.length || r.players.every(q=>q.out)) rooms.delete(r.code);
        else broadcast(r);
        return json(res,200,{left:true});
      }
      else throw Error('Unknown action');
      broadcast(r); return json(res,200,{state:view(r,p)});
    }
    if(req.method!=='GET') return json(res,405,{error:'Method not allowed'});
    const files={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/card-art.js':['card-art.js','text/javascript'],'/rules.js':['rules.js','text/javascript'],'/style.css':['style.css','text/css']};
    const f=files[url.pathname]; if(!f) return json(res,404,{error:'Not found'});
    const data=await readFile(new URL(f[0],import.meta.url)); res.writeHead(200,{'Content-Type':f[1]+'; charset=utf-8'}); res.end(data);
  } catch(e) { if(!res.headersSent) json(res,400,{error:e.message}); else res.end(); }
});
}
if(process.argv[1] && fileURLToPath(import.meta.url)===process.argv[1]) {
  const server=createServer(); server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Secret Joker listening on http://localhost:'+server.address().port));
  setInterval(()=>{
    const now=Date.now();
    for(const [code,r] of rooms) {
      const online=r.players.filter(p=>p.connections.size);
      if(!online.length && now-r.updated>6*3600000) {rooms.delete(code);continue;}
      for(const p of r.players) {
        if(p.connections.size) p.awaySince=null;
        else p.awaySince??=now;
      }
      let changed=false;
      const host=r.players.find(p=>p.id===r.host);
      if(host?.awaySince && now-host.awaySince>30000 && online.length) {
        r.host=online[0].id;changed=true;
      }
      if(online.length && ['draw','action'].includes(r.phase) && r.turnDeadline && now>=r.turnDeadline) {
        try {
          if(autoTurn(r)) changed=true;
        } catch {}
      }
      if(changed) broadcast(r);
    }
  },1000).unref();
}
