'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Game=require('../game-engine');

function room4(){
 return {players:new Map(['a','b','c','d'].map((id,seat)=>[id,{id,name:id,seat,connected:true}]))};
}

test('各プレイヤーに配る状態には本人の手札だけが含まれる',()=>{
 const room=room4(),game=Game.start(room);
 const states=['a','b','c','d'].map(id=>Game.clientState(game,room,id));
 for(let i=0;i<states.length;i++){
  const state=states[i],self=['a','b','c','d'][i];
  assert.ok(Array.isArray(state.hand));
  assert.equal(state.selfId,self);
  assert.equal(state.hand.length,game.hands.get(self).length);
  assert.equal(Object.hasOwn(state,'hands'),false);
  assert.equal(Object.hasOwn(state,'allHands'),false);
  for(const other of ['a','b','c','d'].filter(id=>id!==self)){
   for(const card of game.hands.get(other)){
    assert.equal(state.hand.some(own=>own.id===card.id),false);
   }
  }
 }
});

test('公開状態には個人の手札カードIDや認証情報を含めない',()=>{
 const room=room4();
 for(const p of room.players.values())p.tokenHash='secret-'+p.id;
 const game=Game.start(room);
 const state=Game.publicState(game,room);
 const serialized=JSON.stringify(state);
 for(const p of room.players.values()){
  assert.equal(serialized.includes(p.tokenHash),false);
  assert.equal(serialized.includes('"hand"'),false);
 }
 assert.equal(state.players.reduce((n,p)=>n+p.cardCount,0),54);
});

test('自分の手札を変更してもゲーム本体のカード状態を変更しない',()=>{
 const room=room4(),game=Game.start(room);
 const id='a',state=Game.clientState(game,room,id);
 state.hand[0].id='TAMPERED';
 assert.notEqual(game.hands.get(id)[0].id,'TAMPERED');
});

test('4人対局の初期配札は重複なしで全54枚を配る',()=>{
 const room=room4(),game=Game.start(room);
 const cards=[...game.hands.values()].flat();
 assert.equal(cards.length,54);
 assert.equal(new Set(cards.map(c=>c.id)).size,54);
 assert.deepEqual([...game.hands.values()].map(h=>h.length),[14,14,13,13]);
});
