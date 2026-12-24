const suits={'♠':'spades','♥':'hearts','♦':'diamonds','♣':'clubs'};
export function faceArt(card) {
  if(!card) return backArt();
  const suit=suits[card.suit];
  if(!suit || !Number.isInteger(card.rank) || card.rank<1 || card.rank>13) return backArt();
  return `<img class="printed-face" src="/cards/${suit}-${card.rank}.svg" alt="" draggable="false" decoding="async">`;
}
export function backArt() {
  return '<img class="printed-face" src="/cards/back.svg" alt="" draggable="false">';
}
export function jokerArt() {
  return '<img class="printed-face" src="/cards/joker-custom.png" alt="Secret Joker" draggable="false">';
}
