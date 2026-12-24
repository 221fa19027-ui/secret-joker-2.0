export function wild(c, rank) {
  return c.rank === rank;
}

export function meld(cards, rank) {
  if (!Array.isArray(cards) || ![3, 4].includes(cards.length) || new Set(cards.map(c => c?.id)).size !== cards.length || cards.some(c => !c)) {
    return null;
  }
  const natural = cards.filter(c => !wild(c, rank));
  if (!natural.length) return 'impure';
  if (natural.every(c => c.rank === natural[0].rank) && new Set(natural.map(c => c.suit)).size === natural.length) {
    return natural.length === cards.length ? 'set' : 'impure';
  }
  if (!natural.every(c => c.suit === natural[0].suit) || new Set(natural.map(c => c.rank)).size !== natural.length) {
    return null;
  }
  for (let start = 1; start <= 14 - cards.length + 1; start++) {
    if (start + cards.length - 1 > 14) continue;
    if (natural.every(c => (c.rank >= start && c.rank < start + cards.length) || (c.rank === 1 && start + cards.length - 1 === 14))) {
      return natural.length === cards.length ? 'pure' : 'impure';
    }
  }
  return null;
}

export function validGroups(groups, rank) {
  return Array.isArray(groups)
    && groups.length === 4
    && groups.every(Array.isArray)
    && groups.map(g => g.length).sort().join(',') === '3,3,3,4'
    && new Set(groups.flat().map(c => c?.id)).size === 13
    && groups.every(g => meld(g, rank))
    && groups.some(g => ['pure', 'set'].includes(meld(g, rank)));
}

export function points(c, rank) {
  return wild(c, rank) ? 0 : c.rank === 1 || c.rank >= 11 ? 10 : c.rank;
}

// Solve optimal non-overlapping melds: returns { score, unmatchedIndices }.
function solveDeadwood(hand, rank) {
  const n = hand.length;
  const options = Array.from({ length: n }, () => []);
  function add(indices) {
    if (!meld(indices.map(i => hand[i]), rank)) return;
    const mask = indices.reduce((m, i) => m | (1 << i), 0);
    for (const i of indices) options[i].push(mask);
  }
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      for (let c = b + 1; c < n; c++) {
        add([a, b, c]);
        for (let d = c + 1; d < n; d++) add([a, b, c, d]);
      }
    }
  }
  const memo = new Map([[0, { score: 0, unmatchedMask: 0 }]]);
  function solve(mask) {
    if (memo.has(mask)) return memo.get(mask);
    const i = 31 - Math.clz32(mask & -mask);
    const skip = solve(mask ^ (1 << i));
    let best = { score: points(hand[i], rank) + skip.score, unmatchedMask: skip.unmatchedMask | (1 << i) };
    for (const m of options[i]) {
      if ((mask & m) === m) {
        const sub = solve(mask ^ m);
        if (sub.score < best.score) best = sub;
      }
    }
    memo.set(mask, best);
    return best;
  }
  return solve((1 << n) - 1);
}

export function deadwood(hand, rank) {
  return solveDeadwood(hand, rank).score;
}

export function unmatchedCards(hand, rank) {
  const { unmatchedMask } = solveDeadwood(hand, rank);
  return hand.filter((_, i) => unmatchedMask & (1 << i));
}
