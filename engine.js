import { randomInt } from 'node:crypto';
import { wild, meld, validGroups, points, deadwood, unmatchedCards } from './rules.js';

export { wild, meld, validGroups, points, deadwood, unmatchedCards };

export const TURN_MS = 60000;
export const avatars = ['😀','😎','🤠','🥳','🦊','🐼','🐯','🐸','🐵','🐱','🐶','🦁','🐻','🐨','🐰','🐲','👾','🤖','⭐'];

export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function makeDeck(n) {
  const decks = Math.ceil((13 * n + 15) / 52), cards = [];
  for (let d = 0; d < decks; d++) {
    for (const s of ['♠', '♥', '♦', '♣']) {
      for (let r = 1; r <= 13; r++) {
        cards.push({ id: d + '-' + s + '-' + r, rank: r, suit: s, deckIndex: d });
      }
    }
  }
  return shuffle(cards);
}

export function startRound(room) {
  const active = room.players.filter(p => !p.out);
  const deck = makeDeck(active.length);
  room.secret = deck.pop();
  room.revealed = false;
  room.deck = deck;
  room.discard = [];
  room.round++;
  room.phase = 'draw';
  room.turn = active[0].id;
  room.summary = null;
  for (const p of room.players) {
    p.hand = [];
    p.roundPoints = 0;
  }
  for (let i = 0; i < 13; i++) {
    for (const p of active) p.hand.push(deck.pop());
  }
  room.discard.push(deck.pop());
  room.picked = null;
  room.turnStartedAt = Date.now();
  room.turnDeadline = room.turnStartedAt + TURN_MS;
}

export function nextTurn(room) {
  let i = room.players.findIndex(p => p.id === room.turn);
  do {
    i = (i + 1) % room.players.length;
  } while (room.players[i].out);
  room.turn = room.players[i].id;
  room.phase = 'draw';
  room.picked = null;
  room.turnStartedAt = Date.now();
  room.turnDeadline = room.turnStartedAt + TURN_MS;
}

export function autoTurn(room) {
  if (!['draw', 'action'].includes(room.phase)) return false;
  const turn = room.players.find(p => p.id === room.turn);
  if (!turn || turn.out) return false;
  if (room.phase === 'draw') {
    if (room.deck.length || room.discard.length > 1) drawCard(room, turn, 'deck');
    else if (room.discard.length) drawCard(room, turn, 'discard');
  }
  const rank = room.revealed && room.secret ? room.secret.rank : -1;
  const unmatched = unmatchedCards(turn.hand, rank)
    .filter(c => c.id !== room.picked)
    .sort((a, b) => points(b, rank) - points(a, rank));
  const card = unmatched[0] || turn.hand.find(c => c.id !== room.picked);
  if (card) {
    discardCard(room, turn, card.id);
    return true;
  }
  return false;
}

export function drawCard(room, p, source) {
  if (room.phase !== 'draw' || room.turn !== p.id) throw Error('It is not your draw turn');
  let card;
  if (source === 'discard') {
    card = room.discard.pop();
  } else if (source === 'deck') {
    if (!room.deck.length && room.discard.length > 1) {
      const top = room.discard.pop();
      room.deck = shuffle(room.discard.splice(0));
      room.discard.push(top);
    }
    card = room.deck.pop();
  } else {
    throw Error('Invalid pile');
  }
  if (!card) throw Error('Pile is empty');
  p.hand.push(card);
  room.picked = source === 'discard' ? card.id : null;
  room.phase = 'action';
}

export function discardCard(room, p, id) {
  if (room.turn !== p.id || room.phase !== 'action') throw Error('Draw first');
  if (id === room.picked) throw Error('Cannot discard the card just picked from discard');
  const i = p.hand.findIndex(c => c.id === id);
  if (i < 0) throw Error('Card not in hand');
  room.discard.push(p.hand.splice(i, 1)[0]);
  nextTurn(room);
}

export function reveal(room, p, ids) {
  if (room.turn !== p.id || room.phase !== 'action') throw Error('Draw first');
  if (room.revealed) throw Error('Secret Joker is already revealed');
  if (!Array.isArray(ids) || ids.length !== 4) throw Error('Select a 4-card pure sequence or 4-card set to reveal Secret Joker');
  const cards = ids.map(id => p.hand.find(c => c.id === id));
  const kind = meld(cards, -1);
  if (cards.some(c => !c) || !['pure', 'set'].includes(kind)) throw Error('Select a 4-card pure sequence or 4-card set to reveal Secret Joker');
  room.revealed = true;
}

export function declare(room, p, ids, groups) {
  if (room.turn !== p.id || room.phase !== 'action') throw Error('Draw first');
  if (!Array.isArray(groups) || !groups.every(Array.isArray)) throw Error('Invalid 4 + 3 + 3 + 3 declaration');
  const discard = p.hand.find(c => c.id === ids);
  if (!discard || ids === room.picked) throw Error('Choose a legal discard');
  const remaining = p.hand.filter(c => c.id !== ids);
  const rank = room.revealed ? room.secret.rank : -1;
  const mapped = groups.map(g => g.map(id => remaining.find(c => c.id === id)));
  if (mapped.flat().some(c => !c) || !validGroups(mapped, rank)) throw Error('Invalid 4 + 3 + 3 + 3 declaration');
  p.hand = remaining;
  room.discard.push(discard);
  const scores = room.players.filter(q => !q.out).map(q => {
    const score = q === p ? 0 : deadwood(q.hand, rank);
    q.roundPoints = score;
    q.total += score;
    return { id: q.id, name: q.name, avatar: q.avatar, score, total: q.total, hand: [...q.hand], out: false };
  }).sort((a, b) => a.score - b.score || a.total - b.total);
  if (room.mode === 'tournament') {
    for (const q of room.players) {
      if (q.total >= room.limit) q.out = true;
    }
    for (const entry of scores) {
      const q = room.players.find(pl => pl.id === entry.id);
      if (q?.out) entry.out = true;
    }
  }
  const active = room.players.filter(q => !q.out);
  room.summary = {
    winner: p.id,
    secret: room.secret,
    scores,
    champion: active.length === 1 ? active[0].id : null
  };
  room.phase = 'summary';
}

export function leaveRoom(room, p) {
  const idx = room.players.findIndex(q => q.id === p.id);
  if (idx < 0) return;
  if (room.phase === 'lobby') {
    room.players.splice(idx, 1);
    if (room.host === p.id && room.players.length) room.host = room.players[0].id;
    return;
  }
  p.out = true;
  if (p.hand.length) {
    room.discard.push(...p.hand.splice(0));
  }
  const remaining = room.players.filter(q => !q.out);
  if (room.host === p.id && remaining.length) room.host = remaining[0].id;
  if (['draw', 'action'].includes(room.phase)) {
    if (remaining.length === 1) {
      const winner = remaining[0];
      room.summary = {
        winner: winner.id,
        secret: room.secret,
        scores: [{ id: winner.id, name: winner.name, avatar: winner.avatar, score: 0, total: winner.total, hand: [...winner.hand], out: false }],
        champion: room.mode === 'tournament' ? winner.id : null
      };
      room.phase = 'summary';
    } else if (room.turn === p.id && remaining.length > 1) {
      nextTurn(room);
    }
  }
}
