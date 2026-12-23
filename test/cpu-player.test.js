'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../game-engine');
const CPU = require('../cpu-player');

function room() {
  const players = new Map(['a','b','c','d'].map((id, seat) => [id, { id, seat, name: id, connected: true }]));
  return { players };
}

test('CPUは開始時にダイヤの3を含む合法手を選ぶ', () => {
  const r = room();
  const g = Engine.start(r);
  const starter = g.players[g.turn];
  const move = CPU.chooseAction(g, r, starter);
  assert.equal(move.action, 'play');
  assert.ok(move.cards.includes('D3'));
});

test('CPUは場に勝てるカードがなければパスする', () => {
  const r = room();
  const g = Engine.start(r);
  const id = g.players[g.turn];
  g.field = { cards: [{id:'S2',suit:'S',value:2}], shape: Engine.classify([{id:'S2',suit:'S',value:2}]), playerId: 'other' };
  g.hands.set(id, [{id:'H3',suit:'H',value:3}]);
  assert.deepEqual(CPU.chooseAction(g, r, id), { action:'pass' });
});

test('CPU4人の対局を100回連続で最後まで完走できる', () => {
  const r = room();
  for (let round = 0; round < 100; round++) {
    const g = Engine.start(r);
    let turns = 0;
    while (!g.roundOver && turns++ < 1000) {
      const id = g.players[g.turn];
      const move = CPU.chooseAction(g, r, id);
      assert.ok(move, `CPU move exists in round ${round}`);
      Engine.action(g, r, id, move);
    }
    assert.equal(g.roundOver, true, `round ${round} completes`);
    assert.equal(g.finished.length, 4);
  }
});

test('CPUの7渡しは渡すカードを指定し、手札に残るカードから選ぶ', () => {
  const r = room();
  const g = Engine.start(r);
  const id = g.players[g.turn];
  const hand = [
    { id:'H7', suit:'H', value:7 },
    { id:'S4', suit:'S', value:4 },
    { id:'D2', suit:'D', value:2 }
  ];
  g.hands.set(id, hand);
  g.field = { cards:[{id:'S6',suit:'S',value:6}], shape:Engine.classify([{id:'S6',suit:'S',value:6}]), playerId:'other' };
  g.history.push('other：プレイ');
  const move = CPU.chooseAction(g, r, id);
  assert.equal(move.action, 'play');
  assert.deepEqual(move.cards, ['H7']);
  assert.ok(hand.some(c => c.id === move.transferCardId));
  assert.ok(!move.cards.includes(move.transferCardId));
});

test('CPUは残り札が足りず10捨てできない4枚組を選ばない', () => {
  const r = room();
  const g = Engine.start(r);
  const id = g.players[g.turn];
  const hand = [
    { id:'S10', suit:'S', value:10 },
    { id:'H10', suit:'H', value:10 },
    { id:'D10', suit:'D', value:10 },
    { id:'C10', suit:'C', value:10 },
    { id:'H7', suit:'H', value:7 },
    { id:'D4', suit:'D', value:4 }
  ];
  g.hands.set(id, hand);
  g.field = { cards:[{id:'S9',suit:'S',value:9}], shape:Engine.classify([{id:'S9',suit:'S',value:9}]), playerId:'other' };
  g.history.push('other：プレイ');
  const move = CPU.chooseAction(g, r, id);
  assert.equal(move.action, 'play');
  assert.notEqual(move.cards.length, 4);
  assert.doesNotThrow(() => Engine.action(g, r, id, move));
});

test('CPUの10捨ては10の枚数分だけ別の手札を指定する', () => {
  const r = room();
  const g = Engine.start(r);
  const id = g.players[g.turn];
  const hand = [
    { id:'H10', suit:'H', value:10 },
    { id:'S3', suit:'S', value:3 },
    { id:'D4', suit:'D', value:4 },
    { id:'C5', suit:'C', value:5 }
  ];
  g.hands.set(id, hand);
  g.field = { cards:[{id:'S9',suit:'S',value:9}], shape:Engine.classify([{id:'S9',suit:'S',value:9}]), playerId:'other' };
  g.history.push('other：プレイ');
  const move = CPU.chooseAction(g, r, id);
  assert.equal(move.action, 'play');
  assert.deepEqual(move.cards, ['H10']);
  assert.equal(move.discardCardIds.length, 1);
  assert.ok(hand.some(c => c.id === move.discardCardIds[0]));
  assert.ok(!move.cards.includes(move.discardCardIds[0]));
});
