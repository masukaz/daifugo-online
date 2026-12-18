'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../message-validation');

test('通常のカードプレイとパスを受け付ける', () => {
  assert.equal(V.validateGameAction({ action: 'play', cards: ['S3'] }), true);
  assert.equal(V.validateGameAction({ action: 'pass', cards: [] }), true);
});

test('カードなしのプレイ、カード付きパス、未知の操作を拒否する', () => {
  assert.equal(V.validateGameAction({ action: 'play', cards: [] }), false);
  assert.equal(V.validateGameAction({ action: 'pass', cards: ['S3'] }), false);
  assert.equal(V.validateGameAction({ action: 'hack', cards: [] }), false);
});

test('カードIDの型・長さ・配列上限を検証する', () => {
  assert.equal(V.validateGameAction({ action: 'play', cards: [1] }), false);
  assert.equal(V.validateGameAction({ action: 'play', cards: [''] }), false);
  assert.equal(V.validateGameAction({ action: 'play', cards: ['x'.repeat(41)] }), false);
  assert.equal(V.validateGameAction({ action: 'play', cards: ['a','b','c','d','e','f'] }), false);
});

test('7渡しと10捨ての補助データを検証する', () => {
  assert.equal(V.validateGameAction({ action: 'play', cards: ['S7'], transferCardId: 'H3' }), true);
  assert.equal(V.validateGameAction({ action: 'play', cards: ['S7'], transferCardId: 7 }), false);
  assert.equal(V.validateGameAction({ action: 'play', cards: ['D10'], discardCardIds: ['H3'] }), true);
  assert.equal(V.validateGameAction({ action: 'play', cards: ['D10'], discardCardIds: 'H3' }), false);
});

test('順位交換カードの重複・不正型・過剰枚数を拒否する', () => {
  assert.equal(V.validateExchangeCards({ cardIds: ['S3','H3'] }), true);
  assert.equal(V.validateExchangeCards({ cardIds: ['S3','S3'] }), false);
  assert.equal(V.validateExchangeCards({ cardIds: [3] }), false);
  assert.equal(V.validateExchangeCards({ cardIds: ['a','b','c'] }), false);
  assert.equal(V.validateExchangeCards({ cardIds: 'S3' }), false);
});


test('同じカードIDをプレイ・10捨てで重複指定できない', () => {
  assert.equal(V.validateGameAction({ action: 'play', cards: ['S3','S3'] }), false);
  assert.equal(V.validateGameAction({ action: 'play', cards: ['D10'], discardCardIds: ['H3','H3'] }), false);
});

test('パスに補助データを付けられず、7渡し・10捨ては該当カードがある時だけ受け付ける', () => {
  assert.equal(V.validateGameAction({ action: 'pass', transferCardId: 'H3' }), false);
  assert.equal(V.validateGameAction({ action: 'pass', discardCardIds: ['H3'] }), false);
  assert.equal(V.validateGameAction({ action: 'play', cards: ['S3'], transferCardId: 'H3' }), false);
  assert.equal(V.validateGameAction({ action: 'play', cards: ['D10'], transferCardId: 'H3' }), false);
  assert.equal(V.validateGameAction({ action: 'play', cards: ['S7'], discardCardIds: ['H3'] }), false);
  assert.equal(V.validateGameAction({ action: 'play', cards: ['D10'], discardCardIds: ['H3'] }), true);
  assert.equal(V.validateGameAction({ action: 'play', cards: ['S7'], transferCardId: 'H3' }), true);
});

test('プレイするカードIDは実在するデッキ形式に限定する', () => {
  assert.equal(V.validateGameAction({ action: 'play', cards: ['S3'] }), true);
  assert.equal(V.validateGameAction({ action: 'play', cards: ['JOKER1'] }), true);
  assert.equal(V.validateGameAction({ action: 'play', cards: ['NOT-A-CARD'] }), false);
  assert.equal(V.validateGameAction({ action: 'play', cards: ['joker'] }), false);
});
