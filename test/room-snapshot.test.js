'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const RoomSnapshot=require('../room-snapshot');
const Snapshot=require('../snapshot-store');
const Game=require('../game-engine');

test('保存時に全員を切断扱いにし、接続中の切断時刻を統一する',()=>{
 const rooms=new Map([['123456',{code:'123456',players:new Map([
  ['a',{id:'a',seat:0,connected:true,ws:{socket:true}}],
  ['b',{id:'b',seat:1,connected:false,disconnectedAt:77}]
 ])}]]);
 const saved=RoomSnapshot.serializeRooms(rooms,500)[0];
 assert.equal(saved.players[0].connected,false);
 assert.equal(saved.players[0].ws,null);
 assert.equal(saved.players[0].disconnectedAt,500);
 assert.equal(saved.players[1].disconnectedAt,77);
});

test('復元時は4席を切断状態に戻し、対局・認証データを保持する',()=>{
 const room={code:'654321',name:'復旧',status:'playing',maxPlayers:4,hostId:'a',
  players:new Map(['a','b','c','d'].map((id,seat)=>[id,{id,seat,name:id,tokenHash:'hash-'+id,connected:true}]))};
 const game=Game.start(room);
 const rows=Snapshot.decode(Snapshot.encode(RoomSnapshot.serializeRooms(new Map([[room.code,{...room,game}]]),1000)));
 const restored=RoomSnapshot.restoreRooms(rows,2000).get('654321');
 assert.equal(restored.players.size,4);
 assert.equal(restored.players.get('c').tokenHash,'hash-c');
 assert.equal(restored.players.get('c').connected,false);
 assert.equal(restored.players.get('c').disconnectedAt,2000);
 assert.equal(restored.game.hands.size,4);
});

test('壊れた部屋だけを除外し、正常な部屋の復元を続ける',()=>{
 const rows=[
  {code:'123456',players:[{id:'a',seat:0}]},
  {code:'bad',players:[]},
  {code:'234567',players:[{id:'x',seat:0},{id:'x',seat:1}]},
  {code:'345678',players:[{id:'b',seat:0},{id:'c',seat:0}]},
  null
 ];
 const restored=RoomSnapshot.restoreRooms(rows,123);
 assert.deepEqual([...restored.keys()],['123456']);
 assert.equal(restored.get('123456').players.get('a').connected,false);
});

test('スナップショット全体が配列でなければ明示的に拒否する',()=>{
 assert.throws(()=>RoomSnapshot.restoreRooms({code:'123456'}),/array/);
});

test('進行中の場札・手番・順位・履歴を保存して再起動後に復元する',()=>{
 const room={code:'456789',name:'対局復旧',status:'playing',maxPlayers:4,hostId:'a',
  players:new Map(['a','b','c','d'].map((id,seat)=>[id,{id,seat,name:id,tokenHash:'hash-'+id,connected:true}]))};
 const game=Game.start(room);
 game.history.push('復旧テスト用の履歴');
 game.revolution=true;
 const rows=RoomSnapshot.serializeRooms(new Map([[room.code,{...room,game}]]),9000);
 const restored=RoomSnapshot.restoreRooms(rows,10000).get(room.code);
 assert.equal(restored.status,'playing');
 assert.equal(restored.game.revolution,true);
 assert.deepEqual(restored.game.history,['復旧テスト用の履歴']);
 assert.equal(restored.game.turn,game.turn);
 assert.equal(restored.game.hands.size,4);
 assert.ok([...restored.players.values()].every(player=>!player.connected&&player.ws===null));
});
test('スナップショット内の重複コードは後続の不正データを採用しない',()=>{
 const rows=[
  {code:'567890',name:'正常',players:[{id:'a',seat:0}]},
  {code:'567890',name:'不正上書き',players:[{id:'b',seat:0},{id:'b',seat:1}]}
 ];
 const restored=RoomSnapshot.restoreRooms(rows,123);
 assert.equal(restored.get('567890').name,'正常');
 assert.deepEqual([...restored.get('567890').players.keys()],['a']);
});


test('復元時もCPU席は接続済みの自動プレイヤーとして維持する',()=>{
 const room={code:'678901',name:'CPU復旧',status:'playing',maxPlayers:4,hostId:'human',players:new Map([
  ['human',{id:'human',seat:0,name:'人間',connected:true}],
  ['cpu-1',{id:'cpu-1',seat:1,name:'CPU 1',isCpu:true,connected:true}],
  ['cpu-2',{id:'cpu-2',seat:2,name:'CPU 2',isCpu:true,connected:true}],
  ['cpu-3',{id:'cpu-3',seat:3,name:'CPU 3',isCpu:true,connected:true}]
 ])};
 const restored=RoomSnapshot.restoreRooms(RoomSnapshot.serializeRooms(new Map([[room.code,room]]),1000),2000).get(room.code);
 assert.equal(restored.players.get('human').connected,false);
 assert.equal(restored.players.get('cpu-1').connected,true);
 assert.equal(restored.players.get('cpu-1').disconnectedAt,null);
});


test('CPU手番タイマーを含む部屋でも循環参照を保存しない',()=>{
 const timer={_idlePrev:null};
 timer._idlePrev=timer;
 const room={code:'789012',name:'CPU対局',status:'playing',maxPlayers:4,cpuTimer:timer,
  players:new Map([['human',{id:'human',seat:0,connected:true}],['cpu',{id:'cpu',seat:1,isCpu:true,connected:true}]])};
 const rows=RoomSnapshot.serializeRooms(new Map([[room.code,room]]),5000);
 assert.equal(Object.hasOwn(rows[0],'cpuTimer'),false);
 assert.doesNotThrow(()=>Snapshot.encode(rows));
});
