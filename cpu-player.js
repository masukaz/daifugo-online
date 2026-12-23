'use strict';
const Engine = require('./game-engine');

function combinations(items, count) {
  const out = [];
  const pick = [];
  function visit(start) {
    if (pick.length === count) { out.push(pick.slice()); return; }
    for (let i = start; i <= items.length - (count - pick.length); i++) {
      pick.push(items[i]); visit(i + 1); pick.pop();
    }
  }
  visit(0);
  return out;
}

function cardStrength(card, reverse) {
  const v = card.value === 1 ? 14 : card.value === 2 ? 15 : card.value;
  return reverse ? -v : v;
}

function legalPlays(hand, game) {
  const candidates = [];
  const add = cards => {
    if (!cards.length) return;
    const shape = Engine.classify(cards);
    if (!shape) return;
    if (game.field && !Engine.beats(cards, game.field, game.revolution !== game.elevenBack, game.suitLock)) return;
    const remainingCount = hand.length - cards.length;
    const transferCount = cards.some(c => c.value === 7) && remainingCount > 0 ? 1 : 0;
    const discardCount = remainingCount > 0 ? cards.filter(c => c.value === 10).length : 0;
    if (remainingCount < transferCount + discardCount) return;
    candidates.push(cards);
  };
  for (const c of hand) add([c]);
  for (let n = 2; n <= 4; n++) {
    const groups = new Map();
    for (const c of hand) { const key = String(c.value); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(c); }
    for (const group of groups.values()) if (group.length >= n) for (const combo of combinations(group, n)) add(combo);
  }
  // Same-suit consecutive runs (3–5 cards), in the game's rank order.
  for (const suit of ['S','H','D','C']) {
    const suited = hand.filter(c => c.suit === suit);
    for (let n = 3; n <= 5; n++) for (const combo of combinations(suited, n)) {
      const indexes = combo.map(c => [3,4,5,6,7,8,9,10,11,12,13,1,2].indexOf(c.value)).sort((a,b)=>a-b);
      if (indexes.every((v,i)=>v >= 0 && (i === 0 || v === indexes[i-1] + 1))) add(combo);
    }
  }
  return candidates;
}

function chooseAction(game, room, playerId) {
  const hand = game.hands.get(playerId) || [];
  if (!hand.length) return null;
  const opening = !game.field && game.history.length === 0 && hand.some(c => c.id === 'D3');
  let plays = legalPlays(hand, game);
  if (opening) plays = plays.filter(cards => cards.some(c => c.id === 'D3'));
  if (!plays.length) return game.field ? { action: 'pass' } : null;
  // Prefer fewer cards and low-value combinations, preserving strong cards.
  plays.sort((a,b) => {
    const score = cards => cards.reduce((s,c)=>s + cardStrength(c, game.revolution !== game.elevenBack),0) + (cards.length-1)*18;
    return score(a)-score(b) || a.length-b.length;
  });
  const chosen = plays[0];
  const chosenIds = chosen.map(c=>c.id);
  const remaining = hand.filter(c=>!chosenIds.includes(c.id));
  const transferCardId = chosen.some(c=>c.value===7) && remaining.length
    ? remaining.slice().sort((a,b)=>cardStrength(b, false)-cardStrength(a, false))[0].id : undefined;
  const discardCardIds = chosen.filter(c=>c.value===10).length
    ? remaining.filter(c=>c.id!==transferCardId).slice().sort((a,b)=>cardStrength(a,false)-cardStrength(b,false)).slice(0,chosen.filter(c=>c.value===10).length).map(c=>c.id) : undefined;
  return { action:'play', cards:chosenIds, ...(transferCardId?{transferCardId}:{}), ...(discardCardIds?{discardCardIds}:{}) };
}

module.exports = { chooseAction, legalPlays };
