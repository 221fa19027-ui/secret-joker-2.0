import { randomInt, randomUUID } from 'node:crypto';
export const avatars = ['😀','😎','🤠','🥳','🦊','🐼','🐯','🐸','🐵','🐱','🐶','🦁','🐻','🐨','🐰','🐲','👾','🤖','⭐'];
export function shuffle(a) {
  for (let i=a.length-1;i>0;i--) { const j=randomInt(i+1); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}
export function makeDeck(n) {
  const decks=Math.ceil((13*n+15)/52), cards=[];
  for(let d=0;d<decks;d++) for(const s of ['♠','♥','♦','♣']) for(let r=1;r<=13;r++)
    cards.push({id:d+'-'+s+'-'+r,rank:r,suit:s,deckIndex:d});
  return shuffle(cards);
}
export function wild(c,rank) { return c.rank===rank; }
export function meld(cards,rank) {
  if (![3,4].includes(cards.length) || new Set(cards.map(c=>c.id)).size!==cards.length) return null;
  const natural=cards.filter(c=>!wild(c,rank));
  if (!natural.length) return 'impure';
  if (natural.every(c=>c.rank===natural[0].rank) && new Set(natural.map(c=>c.suit)).size===natural.length)
    return natural.length===cards.length?'set':'impure';
  if (!natural.every(c=>c.suit===natural[0].suit) || new Set(natural.map(c=>c.rank)).size!==natural.length) return null;
  for(let start=1;start<=14-cards.length+1;start++) {
    if(start+cards.length-1>14) continue;
    if(natural.every(c=>(c.rank>=start && c.rank<start+cards.length) || (c.rank===1 && start+cards.length-1===14)))
      return natural.length===cards.length?'pure':'impure';
  }
  return null;
}
export function validGroups(groups,rank) {
  return groups.length===4 && groups.map(g=>g.length).sort().join(',')==='3,3,3,4'
    && new Set(groups.flat().map(c=>c.id)).size===13
    && groups.every(g=>meld(g,rank)) && groups.some(g=>meld(g,rank)==='pure');
}
export function points(c,rank) { return wild(c,rank)?0:c.rank===1||c.rank>=11?10:c.rank; }
// Find the least deadwood across non-overlapping valid melds.
export function deadwood(hand,rank) {
  const n=hand.length, options=Array.from({length:n},()=>[]);
  function add(indices) {
    if(!meld(indices.map(i=>hand[i]),rank)) return;
    const mask=indices.reduce((m,i)=>m|(1<<i),0);
    for(const i of indices) options[i].push(mask);
  }
  for(let a=0;a<n;a++) for(let b=a+1;b<n;b++) for(let c=b+1;c<n;c++) {
    add([a,b,c]); for(let d=c+1;d<n;d++) add([a,b,c,d]);
  }
  const memo=new Map([[0,0]]);
  function solve(mask) {
    if(memo.has(mask)) return memo.get(mask);
    const i=31-Math.clz32(mask & -mask);
    let best=points(hand[i],rank)+solve(mask^(1<<i));
    for(const m of options[i]) if((mask&m)===m) best=Math.min(best,solve(mask^m));
    memo.set(mask,best); return best;
  }
  return solve((1<<n)-1);
}
export function startRound(room) {
  const active=room.players.filter(p=>!p.out);
  const deck=makeDeck(active.length);
  room.secret=deck.pop(); room.revealed=false; room.deck=deck; room.discard=[];
  room.round++; room.phase='draw'; room.turn=active[0].id; room.summary=null;
  for(const p of room.players) { p.hand=[]; p.roundPoints=0; }
  for(let i=0;i<13;i++) for(const p of active) p.hand.push(deck.pop());
  room.discard.push(deck.pop()); room.picked=null;
}
export function nextTurn(room) {
  let i=room.players.findIndex(p=>p.id===room.turn);
  do { i=(i+1)%room.players.length; } while(room.players[i].out);
  room.turn=room.players[i].id; room.phase='draw'; room.picked=null;
}
export function drawCard(room,p,source) {
  if(room.phase!=='draw'||room.turn!==p.id) throw Error('It is not your draw turn');
  let card;
  if(source==='discard') card=room.discard.pop();
  else if(source==='deck') {
    if(!room.deck.length && room.discard.length>1) {
      const top=room.discard.pop(); room.deck=shuffle(room.discard.splice(0)); room.discard.push(top);
    }
    card=room.deck.pop();
  } else throw Error('Invalid pile');
  if(!card) throw Error('Pile is empty');
  p.hand.push(card); room.picked=source==='discard'?card.id:null; room.phase='action';
}
export function discardCard(room,p,id) {
  if(room.turn!==p.id||room.phase!=='action') throw Error('Draw first');
  if(id===room.picked) throw Error('Cannot discard the card just picked from discard');
  const i=p.hand.findIndex(c=>c.id===id); if(i<0) throw Error('Card not in hand');
  room.discard.push(p.hand.splice(i,1)[0]); nextTurn(room);
}
export function reveal(room,p,ids) {
  if(room.turn!==p.id || room.phase!=='action') throw Error('Draw first');
  const cards=ids.map(id=>p.hand.find(c=>c.id===id));
  if(cards.some(c=>!c)||meld(cards,room.revealed?room.secret.rank:-1)!=='pure') throw Error('Select a pure sequence');
  room.revealed=true;
}
export function declare(room,p,ids,groups) {
  if(room.turn!==p.id||room.phase!=='action') throw Error('Draw first');
  const discard=p.hand.find(c=>c.id===ids);
  if(!discard || ids===room.picked) throw Error('Choose a legal discard');
  const remaining=p.hand.filter(c=>c.id!==ids);
  const rank=room.revealed?room.secret.rank:-1;
  const mapped=groups.map(g=>g.map(id=>remaining.find(c=>c.id===id)));
  if(mapped.flat().some(c=>!c)||!validGroups(mapped,rank)) throw Error('Invalid 4 + 3 + 3 + 3 declaration');
  p.hand=remaining; room.discard.push(discard);
  const scores=room.players.filter(q=>!q.out).map(q=>{
    const score=q===p?0:deadwood(q.hand,rank);
    q.roundPoints=score; q.total+=score;
    return {id:q.id,name:q.name,avatar:q.avatar,score,total:q.total,hand:[...q.hand]};
  });
  if(room.mode==='tournament') for(const q of room.players) if(q.total>=room.limit) q.out=true;
  room.summary={winner:p.id,scores,champion:room.players.filter(q=>!q.out).length===1?room.players.find(q=>!q.out).id:null};
  room.phase='summary';
}
