'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Game=require('../game-engine');

function seeded(seed){
 let x=seed>>>0;
 return ()=>{x=(x*1664525+1013904223)>>>0;return x/4294967296};
}
function room4(){
 return {players:new Map(['a','b','c','d'].map((id,seat)=>[id,{id,name:id,seat,connected:true}]))};
}
function choose(cards){return cards[Math.floor(Math.random()*cards.length)];}
function assertIntegrity(g,seed,step){
 const active=[...g.hands.values()].flat();
 const field=g.field?.cards||[];
 const ids=[...active,...field].map(c=>c.id);
 assert.equal(new Set(ids).size,ids.length,`seed ${seed}, step ${step}: duplicate card`);
 for(const [id,hand] of g.hands){
  assert.ok(Array.isArray(hand),`seed ${seed}: ${id} hand`);
  assert.ok(hand.length>=0);
 }
 assert.ok(g.turn>=0&&g.turn<g.players.length,`seed ${seed}: turn out of range`);
 assert.ok(g.finished.every(id=>g.players.includes(id)),`seed ${seed}: unknown finisher`);
 assert.equal(new Set(g.finished).size,g.finished.length,`seed ${seed}: duplicate finisher`);
}

test('固定乱数100系列で対局完走・カード重複・手番・順位交換をストレス検証',()=>{
 const original=Math.random;
 try{
  for(let seed=1;seed<=100;seed++){
   Math.random=seeded(seed);
   const room=room4();
   let g=Game.start(room);
   let step=0;
   while(!g.roundOver&&step++<8000){
    assertIntegrity(g,seed,step);
    const id=g.players[g.turn],hand=g.hands.get(id);
    const legal=hand.filter(c=>!g.field||Game.beats([c],g.field,g.revolution!==g.elevenBack,g.suitLock));
    if(!g.field&&g.history.length===0&&hand.some(c=>c.id==='D3')){
     Game.action(g,room,id,{action:'play',cards:['D3']});
    }else if(legal.length){
     const c=choose(legal);
     const remaining=hand.filter(x=>x.id!==c.id);
     const msg={action:'play',cards:[c.id]};
     if(c.value===7&&remaining.length)msg.transferCardId=choose(remaining).id;
     if(c.value===10&&remaining.length)msg.discardCardIds=[choose(remaining).id];
     Game.action(g,room,id,msg);
    }else{
     assert.ok(g.field,`seed ${seed}: no legal play on empty field`);
     Game.action(g,room,id,{action:'pass'});
    }
   }
   assert.ok(g.roundOver,`seed ${seed}: round did not finish`);
   assert.equal(g.finished.length,4,`seed ${seed}: incomplete ranking`);
   assertIntegrity(g,seed,step);
   const next=Game.beginNextRound(g,room);
   if(next.pendingExchange){
    for(const offer of next.pendingExchange){
     const cards=next.hands.get(offer.id).slice(0,offer.count).map(c=>c.id);
     Game.exchange(next,room,offer.id,cards);
    }
   }
   assert.equal(next.pendingExchange,null);
   const cards=[...next.hands.values()].flat();
   assert.equal(cards.length,54,`seed ${seed}: next round hand count`);
   assert.equal(new Set(cards.map(c=>c.id)).size,54,`seed ${seed}: next round duplicate`);
  }
 }finally{Math.random=original}
});
