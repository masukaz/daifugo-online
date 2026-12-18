'use strict';

function validateGameAction(message) {
  if (!message || !['play', 'pass'].includes(message.action)) return false;
  const cards = message.cards ?? [];
  if (!Array.isArray(cards) || cards.length > 5) return false;
  if (cards.some(id => typeof id !== 'string' || id.length === 0 || id.length > 40)) return false;
  if (new Set(cards).size !== cards.length) return false;
  if (message.action === 'pass' && (cards.length !== 0 ||
      message.transferCardId !== undefined || message.discardCardIds !== undefined)) return false;
  if (message.action === 'play' && cards.length === 0) return false;
  const values = cards.map(id => {
    const match = /^([SHDC])(3|4|5|6|7|8|9|10|11|12|13|1|2)$/.exec(id);
    return match ? match[2] : /^JOKER[12]$/.test(id) ? 'JOKER' : null;
  });
  if (message.action === 'play' && values.some(value => value === null)) return false;
  if (message.transferCardId !== undefined &&
      (typeof message.transferCardId !== 'string' || message.transferCardId.length === 0 || message.transferCardId.length > 40 ||
       !values.includes('7'))) return false;
  if (message.discardCardIds !== undefined) {
    if (!Array.isArray(message.discardCardIds) || message.discardCardIds.length > 5 ||
        message.discardCardIds.some(id => typeof id !== 'string' || id.length === 0 || id.length > 40) ||
        new Set(message.discardCardIds).size !== message.discardCardIds.length ||
        !values.includes('10')) return false;
  }
  return true;
}

function validateExchangeCards(message) {
  return !!message && Array.isArray(message.cardIds) &&
    message.cardIds.length <= 2 &&
    message.cardIds.every(id => typeof id === 'string' && id.length > 0 && id.length <= 40) &&
    new Set(message.cardIds).size === message.cardIds.length;
}

module.exports = { validateGameAction, validateExchangeCards };
