'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const L=require('../room-lifecycle');
function room(){
 const players=new Map([
  ['a',{id:'a',seat:0,connected:true}],
  ['b',{id:'b',seat:1,connected:true}],
  ['c',{id:'c',seat:2,connected:true,disconnectedAt:null}]
 ]);
 return {players,hostId:'a'};
}
test('ホスト切断時は接続中の最前席へ引き継ぐ',()=>{
 const r=room();
 const state=L.markDisconnected(r,'a',1000);
 assert.equal(r.players.get('a').connected,false);
 assert.equal(r.hostId,'b');
 assert.equal(state.hostChanged,true);
});
test('非ホスト切断ではホストを変更しない',()=>{
 const r=room();
 L.markDisconnected(r,'b',1000);
 assert.equal(r.hostId,'a');
});
test('再接続済みプレイヤーは古いタイマーで削除されない',()=>{
 const r=room();
 L.markDisconnected(r,'a',1000);
 const p=r.players.get('a');p.connected=true;p.disconnectedAt=null;
 const result=L.expireDisconnected(r,'a',1000,200000);
 assert.equal(result.expired,false);
 assert.equal(r.players.has('a'),true);
});
test('再切断後は古いタイマーで新しい切断状態を消さない',()=>{
 const r=room();
 L.markDisconnected(r,'a',1000);
 L.markDisconnected(r,'a',100000);
 const result=L.expireDisconnected(r,'a',1000,200000);
 assert.equal(result.expired,false);
 assert.equal(r.players.has('a'),true);
});
test('期限切れのホストを削除し次の接続者へホストを移す',()=>{
 const r=room();
 L.markDisconnected(r,'a',1000);
 const result=L.expireDisconnected(r,'a',1000,181001);
 assert.equal(result.removed,true);
 assert.equal(r.players.has('a'),false);
 assert.equal(r.hostId,'b');
});
test('最後のプレイヤー削除を空室として返す',()=>{
 const r={players:new Map([['a',{id:'a',seat:0,connected:false,disconnectedAt:1000}]]),hostId:'a'};
 const result=L.expireDisconnected(r,'a',1000,181001);
 assert.equal(result.empty,true);
 assert.equal(r.players.size,0);
});

test('定期スイープでも期限切れホストを接続中プレイヤーへ引き継ぐ',()=>{
 const r=room();
 r.players.get('a').connected=false;r.players.get('a').disconnectedAt=1000;
 const result=L.sweepExpired(r,181001);
 assert.deepEqual(result.removed,['a']);
 assert.equal(result.hostChanged,true);
 assert.equal(r.hostId,'b');
});
test('再接続猶予中のプレイヤーは定期スイープで残る',()=>{
 const r=room();
 r.players.get('a').connected=false;r.players.get('a').disconnectedAt=1000;
 const result=L.sweepExpired(r,180999);
 assert.deepEqual(result.removed,[]);
 assert.equal(r.players.has('a'),true);
});
test('複数の期限切れ席をまとめて削除しホストを再選出する',()=>{
 const r=room();
 r.players.get('a').connected=false;r.players.get('a').disconnectedAt=1000;
 r.players.get('b').connected=false;r.players.get('b').disconnectedAt=1000;
 const result=L.sweepExpired(r,181001);
 assert.deepEqual(result.removed,['a','b']);
 assert.equal(result.empty,false);
 assert.equal(r.hostId,'c');
});

test('対局中は自発的な退出を拒否してゲーム席を保護する',()=>{
 const r=room();r.status='playing';r.game={roundOver:false};
 assert.equal(L.canLeave(r),false);
});
test('対局終了後は退出できる',()=>{
 const r=room();r.status='playing';r.game={roundOver:true};
 assert.equal(L.canLeave(r),true);
});
test('待機中の部屋は退出できる',()=>{
 const r=room();r.status='waiting';
 assert.equal(L.canLeave(r),true);
});

test('切断後も席を保持している間はゲーム上の参加者IDを変えない',()=>{
 const r=room();r.status='playing';r.game={players:['a','b','c']};
 L.markDisconnected(r,'b',1234);
 assert.equal(r.game.players.includes('b'),true);
 assert.equal(r.players.has('b'),true);
});

test('全員接続・全員準備済みの待機室だけ開始できる',()=>{
 const r=room();r.status='waiting';r.maxPlayers=3;
 for(const p of r.players.values()){p.connected=true;p.ready=true}
 assert.equal(L.canStart(r),true);
});
test('未準備または切断者がいる部屋は開始できない',()=>{
 const r=room();r.status='waiting';r.maxPlayers=3;
 for(const p of r.players.values()){p.connected=true;p.ready=true}
 r.players.get('b').ready=false;
 assert.equal(L.canStart(r),false);
 r.players.get('b').ready=true;r.players.get('c').connected=false;
 assert.equal(L.canStart(r),false);
});
test('対局開始後の二重開始を拒否する',()=>{
 const r=room();r.status='playing';r.maxPlayers=3;
 for(const p of r.players.values()){p.connected=true;p.ready=true}
 assert.equal(L.canStart(r),false);
});

test('再接続猶予は180秒ちょうどでは削除され、1ミリ秒前は残る',()=>{
 const before=room();
 L.markDisconnected(before,'a',1000);
 assert.equal(L.expireDisconnected(before,'a',1000,180999).expired,false);
 assert.equal(before.players.has('a'),true);
 const at=room();
 L.markDisconnected(at,'a',1000);
 assert.equal(L.expireDisconnected(at,'a',1000,181000).expired,true);
 assert.equal(at.players.has('a'),false);
});
test('全員切断中にホストが期限切れになった場合も残席の先頭をホストにする',()=>{
 const r=room();
 for(const p of r.players.values()){p.connected=false;p.disconnectedAt=1000}
 const result=L.sweepExpired(r,181000);
 assert.equal(result.removed.length,3);
 assert.equal(result.empty,true);
 assert.equal(result.hostId,null);
});
test('切断時は古いWebSocket参照を破棄する',()=>{
 const r=room();
 const socket={readyState:1};
 r.players.get('b').ws=socket;
 L.markDisconnected(r,'b',1234);
 assert.equal(r.players.get('b').ws,null);
 assert.equal(r.players.get('b').disconnectedAt,1234);
});
