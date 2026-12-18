const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const Snapshot=require('../snapshot-store');
test('MapとSetを含む対局状態を往復できる',()=>{const input={players:new Map([['p1',{ready:true}]]),finished:new Set(['p2']),hands:new Map([['p1',[{id:'S3',value:3}]]])};const output=Snapshot.decode(Snapshot.encode(input));assert.deepEqual([...output.players],[...input.players]);assert.deepEqual([...output.finished],[...input.finished]);assert.deepEqual([...output.hands],[...input.hands])});
test('スナップショットを一時ファイル経由で保存・読込できる',()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'daifugo-snapshot-'));const file=path.join(dir,'data','rooms.json');try{const value=[{code:'123456',players:new Map([['a',{connected:false}]])}];Snapshot.writeAtomic(file,value);assert.deepEqual(Snapshot.read(file),value);assert.equal(fs.readdirSync(path.dirname(file)).some(x=>x.endsWith('.tmp')),false)}finally{fs.rmSync(dir,{recursive:true,force:true})}});
test('存在しない保存ファイルはnullを返す',()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'daifugo-empty-'));try{assert.equal(Snapshot.read(path.join(dir,'missing.json')),null)}finally{fs.rmSync(dir,{recursive:true,force:true})}});

test('対局中のスナップショット復元後も手札・場・手番・パス状態を保持する',()=>{
 const Game=require('../game-engine');
 const room={players:new Map([
  ['a',{id:'a',seat:0,name:'A'}],['b',{id:'b',seat:1,name:'B'}],
  ['c',{id:'c',seat:2,name:'C'}],['d',{id:'d',seat:3,name:'D'}]
 ])};
 const game=Game.start(room);
 const active=game.players[game.turn];
 const fieldCard=game.hands.get(active)[0];
 game.field={cards:[fieldCard],shape:{type:'single',count:1,value:fieldCard.value,suit:fieldCard.suit},playerId:active};
 game.hands.set(active,game.hands.get(active).slice(1));
 game.passes=new Set([game.players[(game.turn+1)%4]]);
 const restored=Snapshot.decode(Snapshot.encode({room,game}));
 assert.deepEqual(restored.game.hands.get(active),game.hands.get(active));
 assert.deepEqual(restored.game.field,game.field);
 assert.equal(restored.game.turn,game.turn);
 assert.deepEqual([...restored.game.passes],[...game.passes]);
 const view=Game.clientState(restored.game,restored.room,active);
 assert.equal(view.hand.length,restored.game.hands.get(active).length);
 assert.equal(view.field.cards[0].id,fieldCard.id);
});

test('サーバー再起動用スナップショットは認証情報と4人分の対局状態を保持できる',()=>{
 const Game=require('../game-engine');
 const room={code:'654321',name:'復旧テスト',maxPlayers:4,privacy:'private',status:'playing',hostId:'p1',createdAt:123456,players:new Map([
  ['p1',{id:'p1',tokenHash:'hash-one',name:'A',seat:0,ready:true,connected:false,disconnectedAt:200}],
  ['p2',{id:'p2',tokenHash:'hash-two',name:'B',seat:1,ready:true,connected:false,disconnectedAt:200}],
  ['p3',{id:'p3',tokenHash:'hash-three',name:'C',seat:2,ready:true,connected:false,disconnectedAt:200}],
  ['p4',{id:'p4',tokenHash:'hash-four',name:'D',seat:3,ready:true,connected:false,disconnectedAt:200}]
 ])};
 const game=Game.start(room);game.turn=2;
 const active=game.players[game.turn];
 const card=game.hands.get(active)[0];
 game.field={cards:[card],shape:{type:'single',count:1,value:card.value,suit:card.suit},playerId:active};
 game.hands.set(active,game.hands.get(active).slice(1));
 const serialized={...room,players:[...room.players.values()].map(p=>({...p,ws:null,connected:false,disconnectedAt:p.disconnectedAt||Date.now()})),game};
 const restored=Snapshot.decode(Snapshot.encode([serialized]))[0];
 restored.players=new Map(restored.players.map(p=>[p.id,{...p,ws:null,connected:false,disconnectedAt:999}]));
 assert.equal(restored.status,'playing');
 assert.equal(restored.players.size,4);
 assert.equal(restored.players.get('p3').tokenHash,'hash-three');
 assert.equal(restored.players.get('p3').connected,false);
 assert.equal(restored.game.turn,2);
 assert.deepEqual(restored.game.field,game.field);
 assert.equal([...restored.game.hands.values()].reduce((n,h)=>n+h.length,0),53);
 const resumed=Game.clientState(restored.game,restored,active);
 assert.equal(resumed.hand.length,restored.game.hands.get(active).length);
 assert.equal(resumed.field.cards[0].id,card.id);
});

test('既存スナップショットを安全に置き換え、一時ファイルを残さない',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'daifugo-atomic-'));const file=path.join(dir,'rooms.json');
 try{Snapshot.writeAtomic(file,{revision:1});Snapshot.writeAtomic(file,{revision:2,game:{turn:3}});assert.deepEqual(Snapshot.read(file),{revision:2,game:{turn:3}});assert.deepEqual(fs.readdirSync(dir),['rooms.json'])}finally{fs.rmSync(dir,{recursive:true,force:true})}
});


test('順位交換の提出状況と累計ポイントは再起動スナップショットで保持する',()=>{
 const Game=require('../game-engine');
 const room={players:new Map(['a','b','c','d'].map((id,i)=>[id,{id,name:id,seat:i,connected:false}]))};
 const game=Game.start(room);game.roundOver=true;game.previousRanking=['a','b','c','d'];
 const next=Game.beginNextRound(game,room);
 const bottom=next.pendingExchange.find(x=>x.count===2);
 const picks=next.hands.get(bottom.id).slice(0,2).map(c=>c.id);
 Game.exchange(next,room,bottom.id,picks);
 next.points.set('a',7);next.roundPoints.set('a',2);
 const restored=Snapshot.decode(Snapshot.encode({room,game:next}));
 assert.equal(restored.game.pendingExchange.find(x=>x.id===bottom.id).cards.length,2);
 assert.equal(restored.game.pendingExchange.some(x=>!Array.isArray(x.cards)),true);
 assert.equal(restored.game.points.get('a'),7);
 assert.equal(restored.game.roundPoints.get('a'),2);
});
