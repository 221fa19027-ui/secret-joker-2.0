import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDeck, meld, validGroups, deadwood, points, startRound, drawCard, discardCard, reveal, declare, leaveRoom, autoTurn, unmatchedCards, TURN_MS } from './engine.js';
import { createServer } from './server.js';
import { faceArt, backArt, jokerArt } from './card-art.js';
const c=(rank,suit='♠',deckIndex=0)=>({rank,suit,deckIndex,id:deckIndex+'-'+suit+'-'+rank});
test('card illustrations render for every rank and suit',()=>{
  for(const suit of ['♠','♥','♦','♣']) for(let rank=1;rank<=13;rank++) {
    const html=faceArt(c(rank,suit));
    assert.ok(html.includes('/cards/'));
    assert.ok(html.includes('printed-face'));
  }
  assert.ok(backArt().includes('/cards/back.svg'));
  assert.ok(jokerArt().includes('/cards/joker-custom.png'));
});
test('deck scaling deals 13 unique cards per player',()=>{
  for(const n of [2,4,10,20]) {
    const room={players:Array.from({length:n},(_,i)=>({id:String(i)})),round:0};
    const deck=makeDeck(n); assert.ok(deck.length>=n*13+15);
    startRound(room);
    const ids=[...room.players.flatMap(p=>p.hand),...room.deck,...room.discard,room.secret].map(c=>c.id);
    assert.equal(new Set(ids).size,ids.length);
    assert.ok(room.players.every(p=>p.hand.length===13));
  }
});
test('same-rank sets, duplicate suits allowed, sequences rejected, and wildcards',()=>{
  // Sequences are not valid in Moddu Set (strictly matching ranks)
  assert.equal(meld([c(1),c(2),c(3)],-1),null);
  assert.equal(meld([c(12),c(13),c(1)],-1),null);
  // Same-rank sets are valid regardless of suits (duplicate suits allowed)
  assert.equal(meld([c(7),c(7,'♥'),c(7,'♦')],-1),'set');
  assert.equal(meld([c(7),c(7,'♥'),c(7,'♠',1)],-1),'set');
  assert.equal(meld([c(4),c(4,'♥'),c(4,'♦'),c(4,'♣')],-1),'set');
  // Wildcard (Secret Joker) completes a 3-card set (e.g. two 10s + Secret Joker)
  assert.equal(meld([c(10,'♠'),c(10,'♥'),c(9,'♦')],9),'impure');
  assert.equal(meld([c(10,'♠'),c(8,'♥'),c(9,'♦')],9),null);
});
test('declaration and scoring',()=>{
  const groups=[[c(4,'♠'),c(4,'♥'),c(4,'♦'),c(4,'♣')],[c(5,'♠'),c(5,'♥'),c(5,'♦')],[c(8,'♠'),c(8,'♥'),c(8,'♦')],[c(11,'♠'),c(11,'♥'),c(11,'♦')]];
  assert.equal(validGroups(groups,-1),true);
  assert.equal(validGroups([groups[0],groups[1],groups[2],groups[2]],-1),false);
  // Declaration with 2 natural 10s + Secret Joker (rank 9) in a 3-card set
  const withWild=[[c(4,'♠'),c(4,'♥'),c(4,'♦'),c(4,'♣')],[c(10,'♠'),c(10,'♥'),c(9,'♦')],[c(8,'♠'),c(8,'♥'),c(8,'♦')],[c(11,'♠'),c(11,'♥'),c(11,'♦')]];
  assert.equal(validGroups(withWild,9),true);
  assert.equal(deadwood([c(2,'♠'),c(2,'♥'),c(2,'♦'),c(13,'♥')],-1),10);
  assert.equal(points(c(1),-1),10);assert.equal(points(c(8),8),0);
  const p={id:'a',hand:[...groups.flat(),c(10,'♥')],total:0},q={id:'b',hand:[c(13,'♥')],total:95},r={id:'c',hand:[c(5,'♦')],total:96};
  const room={players:[q,p,r],turn:'a',phase:'action',revealed:false,secret:c(8),discard:[],mode:'tournament',limit:100};
  declare(room,p,c(10,'♥').id,groups.map(g=>g.map(x=>x.id)));
  assert.equal(room.phase,'summary');assert.equal(q.total,105);assert.equal(q.out,true);assert.equal(room.summary.champion,'a');
  assert.deepEqual(room.summary.scores.map(s=>s.id),['a','c','b']);
});
test('turn validation and 4-card set reveal',()=>{
  const p={id:'a',hand:[c(1,'♠'),c(2,'♠'),c(3,'♠'),c(4,'♠'),c(4,'♥'),c(4,'♦'),c(4,'♣')]},q={id:'b',hand:[]};
  const room={players:[p,q],turn:'a',phase:'draw',deck:[c(8)],discard:[c(9)],secret:c(10)};
  assert.throws(()=>drawCard(room,q,'deck'));
  drawCard(room,p,'discard');assert.throws(()=>drawCard(room,p,'deck'));
  assert.throws(()=>discardCard(room,p,c(9).id));
  // 3-card set or 4-card sequence cannot reveal Secret Joker
  assert.throws(()=>reveal(room,p,[c(4,'♠').id,c(4,'♥').id,c(4,'♦').id]));
  assert.throws(()=>reveal(room,p,[c(1,'♠').id,c(2,'♠').id,c(3,'♠').id,c(4,'♠').id]));
  // 4-card same-rank set reveals Secret Joker
  reveal(room,p,[c(4,'♠').id,c(4,'♥').id,c(4,'♦').id,c(4,'♣').id]);assert.equal(room.revealed,true);
  assert.throws(()=>reveal(room,p,[c(4,'♠').id,c(4,'♥').id,c(4,'♦').id,c(4,'♣').id]));
  assert.throws(()=>reveal({...room,revealed:false},p,'not-an-array'));
  assert.throws(()=>declare(room,p,c(1).id,'bad-groups'));
  discardCard(room,p,c(1).id);assert.equal(room.turn,'b');
});
test('leaveRoom handles lobby host transfer and active game turn advance',()=>{
  const a={id:'a',hand:[],out:false}, b={id:'b',hand:[],out:false}, c1={id:'c',hand:[],out:false};
  const lobby={phase:'lobby',host:'a',players:[a,b,c1],discard:[]};
  leaveRoom(lobby,a);
  assert.equal(lobby.players.length,2);
  assert.equal(lobby.host,'b');

  const p1={id:'a',name:'A',avatar:'😀',hand:[c(1)],total:0,out:false};
  const p2={id:'b',name:'B',avatar:'😎',hand:[c(2)],total:0,out:false};
  const p3={id:'c',name:'C',avatar:'🦊',hand:[c(3)],total:0,out:false};
  const game={phase:'draw',host:'a',turn:'a',players:[p1,p2,p3],discard:[],secret:c(9),mode:'normal'};
  leaveRoom(game,p1);
  assert.equal(p1.out,true);
  assert.equal(game.host,'b');
  assert.equal(game.turn,'b');
  leaveRoom(game,p2);
  assert.equal(game.phase,'summary');
  assert.equal(game.summary.winner,'c');
});
test('1-minute turn timer and autoTurn advance turn cleanly',()=>{
  assert.equal(TURN_MS,60000);
  const p1={id:'a',hand:[],total:0,out:false}, p2={id:'b',hand:[],total:0,out:false};
  const room={players:[p1,p2],round:0};
  startRound(room);
  assert.ok(room.turnDeadline>Date.now());
  const prevDeadline=room.turnDeadline;
  assert.equal(autoTurn(room),true);
  assert.equal(room.turn,'b');
  assert.equal(room.phase,'draw');
  assert.ok(room.turnDeadline>=prevDeadline);

  // autoTurn discards only an unmatched card and preserves matched melds
  const matched=[c(2,'♠'),c(2,'♥'),c(2,'♦')];
  const pSmart={id:'s1',hand:[...matched,c(12,'♥')],total:0,out:false};
  const pOther={id:'s2',hand:[c(5,'♦')],total:0,out:false};
  const smartRoom={players:[pSmart,pOther],turn:'s1',phase:'action',deck:[],discard:[],secret:c(9),revealed:false,picked:null};
  assert.deepEqual(unmatchedCards(pSmart.hand,-1).map(x=>x.id),[c(12,'♥').id]);
  assert.equal(autoTurn(smartRoom),true);
  assert.equal(smartRoom.discard.at(-1).id,c(12,'♥').id);
  assert.equal(pSmart.hand.length,3);
});
test('HTTP create, join, start and private views',async()=>{
  const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  async function post(path,data){const r=await fetch(base+'/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});return {status:r.status,...await r.json()};}
  try {
    const health=await fetch(base+'/health'); assert.equal(health.status,200);
    const rules=await fetch(base+'/rules.js'); assert.equal(rules.status,200);
    const art=await fetch(base+'/cards/spades-13.svg'); assert.equal(art.status,200);
    const customJoker=await fetch(base+'/cards/joker-custom.png'); assert.equal(customJoker.status,200);
    const a=await post('create',{name:'Alice',avatar:'😀',max:2,mode:'tournament',limit:100});
    const code=a.state.code;
    const b=await post('join',{code,name:'Bob',avatar:'😎'});
    const left=await post('action',{code,token:b.token,action:'leave'});
    assert.equal(left.left,true);
    const c2=await post('join',{code,name:'Carol',avatar:'🦊'});
    const start=await post('action',{code,token:a.token,action:'start'});
    assert.equal(start.state.hand.length,13);assert.equal(start.state.secret,null);assert.equal(start.state.deck,undefined);
    assert.ok(start.state.gameStartedAt>0);assert.ok(start.state.turnDeadline>Date.now());
    const other=await post('resume',{code,token:c2.token});
    assert.notEqual(start.state.me,other.state.me);
    assert.equal(start.state.hand.some(c=>other.state.hand.some(d=>c.id===d.id)),false);
    const bad=await post('action',{code,token:b.token,action:'draw',source:'deck'});assert.equal(bad.status,400);
    const draw=await post('action',{code,token:a.token,action:'draw',source:'deck'});assert.equal(draw.state.hand.length,14);
    const chat=await post('action',{code,token:a.token,action:'chat',text:'Good luck!'});
    assert.equal(chat.state.chat.length,1);assert.equal(chat.state.chat[0].name,'Alice');assert.equal(chat.state.chat[0].text,'Good luck!');
  } finally {await new Promise(r=>server.close(r));}
});
