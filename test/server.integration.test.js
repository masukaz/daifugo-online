'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const path=require('node:path');
const fs=require('node:fs');
const os=require('node:os');

const Game=require('../game-engine');

function wait(ms){return new Promise(r=>setTimeout(r,ms))}
async function until(fn,timeout=5000){
 const end=Date.now()+timeout;
 while(Date.now()<end){const v=fn();if(v)return v;await wait(20)}
 throw new Error('timeout waiting for condition');
}
class Peer{
 constructor(url){this.ws=new globalThis.WebSocket(url);this.messages=[];this.waiters=[];
  this.ready=new Promise((resolve,reject)=>{this.ws.addEventListener('open',resolve,{once:true});this.ws.addEventListener('error',reject,{once:true})});
  this.ws.addEventListener('message',event=>{let m;try{m=JSON.parse(String(event.data))}catch{return}
   this.messages.push(m);
   for(const w of [...this.waiters])if(w.predicate(m)){this.waiters.splice(this.waiters.indexOf(w),1);clearTimeout(w.timer);w.resolve(m)}
  });
 }
 async send(type,data={}){await this.ready;this.ws.send(JSON.stringify({type,...data}))}
 next(type,predicate=()=>true,timeout=5000){
  const old=this.messages.find(m=>m.type===type&&predicate(m));if(old)return Promise.resolve(old);
  return new Promise((resolve,reject)=>{const w={predicate:m=>m.type===type&&predicate(m),resolve,timer:setTimeout(()=>{this.waiters=this.waiters.filter(x=>x!==w);reject(new Error('timeout waiting '+type))},timeout)};this.waiters.push(w)})
 }
 nextAfter(type,fromIndex,predicate=()=>true,timeout=5000){
  const old=this.messages.slice(fromIndex).find(m=>m.type===type&&predicate(m));if(old)return Promise.resolve(old);
  return new Promise((resolve,reject)=>{const w={predicate:m=>m.type===type&&predicate(m),resolve,timer:setTimeout(()=>{this.waiters=this.waiters.filter(x=>x!==w);reject(new Error('timeout waiting new '+type))},timeout)};this.waiters.push(w)})
 }
 close(){try{this.ws.close()}catch{}}
}
test('4クライアントの部屋参加・準備・開始・状態配信を統合確認',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'daifugo-it-'));
 const port=19000+Math.floor(Math.random()*10000);
 const child=spawn(process.execPath,['server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PORT:String(port),DATA_DIR:dir},stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
 const peers=[];
 t.after(async()=>{for(const p of peers)p.close();if(child.exitCode===null){child.kill('SIGTERM');await Promise.race([new Promise(r=>child.once('exit',r)),wait(1500)])}fs.rmSync(dir,{recursive:true,force:true})});
 await until(()=>logs.includes('listening on'));
 const url=`ws://127.0.0.1:${port}`;
 for(let i=0;i<4;i++){const p=new Peer(url);peers.push(p);await p.ready;await p.next('hello');}
 await peers[0].send('create',{name:'Integration Table',maxPlayers:4,playerName:'P1'});
 const created=await peers[0].next('joined');
 const code=created.room.code;
 const joined=[created];
 for(let i=1;i<4;i++){await peers[i].send('join',{code,playerName:`P${i+1}`});joined[i]=await peers[i].next('joined');}
 // ホスト以外の開始要求と、準備不足の開始要求は拒否される。
 await peers[1].send('start');
 assert.match((await peers[1].next('error')).message,/ホストのみ/);
 await peers[0].send('start');
 assert.match((await peers[0].next('error')).message,/準備完了/);
 // 先に3人だけ準備しても開始できない。
 for(let i=0;i<3;i++)await peers[i].send('ready',{ready:true});
 await peers[0].send('start');
 assert.match((await peers[0].next('error',m=>/準備完了/.test(m.message))).message,/準備完了/);
 await peers[3].send('ready',{ready:true});
 await until(()=>peers.every(p=>p.messages.some(m=>m.type==='presence'&&m.room?.players?.length===4&&m.room.players.every(x=>x.ready))));
 await peers[0].send('start');
 for(const p of peers)await p.next('gameStart');
 const states=await Promise.all(peers.map(p=>p.next('gameState')));
 assert.equal(states.length,4);
 assert.equal(states[0].state.players.length,4);
 assert.equal(states[0].state.hand.length+states[1].state.hand.length+states[2].state.hand.length+states[3].state.hand.length,54);
 assert.equal(states.filter(x=>x.state.isMyTurn).length,1);
 // 対局開始後の二重開始は拒否され、進行中の状態を壊さない。
 await peers[0].send('start');
 assert.match((await peers[0].next('error',m=>/すでに開始/.test(m.message))).message,/すでに開始/);
 await peers[1].send('nextRound');
 assert.match((await peers[1].next('error',m=>/ホストのみ/.test(m.message))).message,/ホストのみ/);
 // 手番でないプレイヤーの不正操作は拒否される。
 const turnIndex=states.findIndex(x=>x.state.isMyTurn);
 const other=(turnIndex+1)%4;
 await peers[other].send('gameAction',{action:'pass',cards:[]});
 assert.ok((await peers[other].next('error',m=>/手番|ターン|順番/.test(m.message))).message.length>0);
 // 対局中に切断したプレイヤーが、同じ認証情報で手札と席を保ったまま復帰できる。
 const reconnectIndex=(turnIndex+1)%4;
 const oldState=states[reconnectIndex].state;
 const oldPlayer=joined[reconnectIndex];
 peers[reconnectIndex].close();
 await until(()=>peers.filter((_,i)=>i!==reconnectIndex).some(p=>p.messages.some(m=>m.type==='presence'&&m.room?.players?.some(x=>x.id===oldPlayer.playerId&&!x.connected))));
 const replacement=new Peer(url);peers.push(replacement);await replacement.ready;await replacement.next('hello');
 await replacement.send('reconnect',{code,playerId:oldPlayer.playerId,playerToken:'invalid-token'});
 assert.match((await replacement.next('error')).message,/再接続認証/);
 await replacement.send('reconnect',{code,playerId:oldPlayer.playerId,playerToken:oldPlayer.playerToken});
 const restored=await replacement.next('joined');
 assert.equal(restored.reconnected,true);
 assert.equal(restored.playerId,oldPlayer.playerId);
 assert.equal(restored.room.players.find(x=>x.id===oldPlayer.playerId).seat,oldState.players.find(x=>x.id===oldPlayer.playerId).seat);
 const resumed=await replacement.next('gameState');
 assert.deepEqual(resumed.state.hand.map(x=>x.id).sort(),oldState.hand.map(x=>x.id).sort());
});


test('4人で実際に1ラウンドを完走し、順位交換まで進める',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'daifugo-fullgame-'));
 const port=21000+Math.floor(Math.random()*10000);
 const child=spawn(process.execPath,['server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PORT:String(port),DATA_DIR:dir},stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
 const peers=[];
 t.after(async()=>{for(const p of peers)p.close();if(child.exitCode===null){child.kill('SIGTERM');await Promise.race([new Promise(r=>child.once('exit',r)),wait(1500)])}fs.rmSync(dir,{recursive:true,force:true})});
 await until(()=>logs.includes('listening on'));
 const url=`ws://127.0.0.1:${port}`;
 for(let i=0;i<4;i++){const p=new Peer(url);peers.push(p);await p.ready;await p.next('hello');}
 await peers[0].send('create',{name:'Full Game',maxPlayers:4,playerName:'P1'});
 const created=await peers[0].next('joined'), code=created.room.code, joined=[created];
 for(let i=1;i<4;i++){await peers[i].send('join',{code,playerName:`P${i+1}`});joined[i]=await peers[i].next('joined');}
 for(const p of peers)await p.send('ready',{ready:true});
 await until(()=>peers.every(p=>p.messages.some(m=>m.type==='presence'&&m.room?.players?.length===4&&m.room.players.every(x=>x.ready))));
 await peers[0].send('start');
 await Promise.all(peers.map(p=>p.next('gameStart')));
 let latest=await Promise.all(peers.map(p=>p.next('gameState')));
 let turns=0;
 while(!latest[0].state.roundOver && turns<1200){
  const current=latest.findIndex(x=>x.state.isMyTurn);
  assert.notEqual(current,-1,'手番プレイヤーが必ず1人いる');
  const state=latest[current].state, hand=state.hand;
  let action;
  if(!state.field && state.history.length===0 && hand.some(c=>c.id==='D3')){
   action={action:'play',cards:['D3']};
  }else{
   const reverse=state.revolution!==state.elevenBack;
   // 組み合わせ種別の違いを無視せず、エンジン本体の判定関数で
   // 1枚出しが合法かを確認する。出せなければパスする。
   const candidates=hand.filter(c=>!state.field ||
    Game.beats([c],state.field,reverse,state.suitLock));
   if(!candidates.length && state.field) action={action:'pass'};
   else {
    const chosen=candidates.find(c=>c.value!==7&&c.value!==10) || candidates[0];
    const remaining=hand.filter(c=>c.id!==chosen.id);
    action={action:'play',cards:[chosen.id]};
    if(chosen.value===7&&remaining.length)action.transferCardId=remaining[0].id;
    if(chosen.value===10&&remaining.length)action.discardCardIds=[remaining[0].id];
   }
  }
  const starts=peers.map(p=>p.messages.length);
  await peers[current].send('gameAction',action);
  latest=await Promise.all(peers.map((p,i)=>p.nextAfter('gameState',starts[i])));
  turns++;
 }
 assert.ok(latest[0].state.roundOver,'制限ターン内にラウンドが終了する');
 const ranking=latest[0].state.ranking;
 assert.equal(ranking.length,4);
 assert.equal(new Set(ranking).size,4);
 await peers[0].send('nextRound');
 const starts=peers.map(p=>p.messages.length);
 let nextStates=await Promise.all(peers.map((p,i)=>p.nextAfter('gameState',starts[i])));
 assert.ok(nextStates.every(x=>x.state.round===2));
 const pending=nextStates[0].state.pendingExchange;
 assert.ok(Array.isArray(pending)&&pending.length===2,'大貧民・貧民の順位交換が発生する');
 for(const spec of pending){
  const playerIndex=joined.findIndex(x=>x.playerId===spec.from);
  assert.notEqual(playerIndex,-1);
  const ids=nextStates[playerIndex].state.hand.slice(0,spec.count).map(c=>c.id);
  const starts2=peers.map(p=>p.messages.length);
  await peers[playerIndex].send('exchangeCards',{cardIds:ids});
  nextStates=await Promise.all(peers.map((p,i)=>p.nextAfter('gameState',starts2[i])));
 }
 assert.ok(nextStates.every(x=>x.state.pendingExchange===null),'順位交換後に次ラウンドの手札が確定する');
});


test('サーバー再起動後も保存済みの部屋と認証情報で再接続できる',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'daifugo-restart-'));
 let port=31000+Math.floor(Math.random()*10000),child,logs='',peers=[];
 const launch=async()=>{
  logs='';
  child=spawn(process.execPath,['server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PORT:String(port),DATA_DIR:dir},stdio:['ignore','pipe','pipe']});
  child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
  await until(()=>logs.includes('listening on'));
 };
 const stop=async()=>{
  if(child&&child.exitCode===null){
   child.kill('SIGTERM');
   await Promise.race([new Promise(resolve=>child.once('exit',resolve)),wait(2500)]);
  }
 };
 t.after(async()=>{for(const peer of peers)peer.close();await stop();fs.rmSync(dir,{recursive:true,force:true})});
 await launch();
 const first=new Peer(`ws://127.0.0.1:${port}`);peers.push(first);await first.ready;await first.next('hello');
 await first.send('create',{name:'Restart Table',maxPlayers:4,playerName:'Persisted'});
 const joined=await first.next('joined');
 const code=joined.room.code,playerId=joined.playerId,token=joined.playerToken,seat=joined.room.players[0].seat;
 assert.ok(token);
 await stop();
 await launch();
 const resumed=new Peer(`ws://127.0.0.1:${port}`);peers.push(resumed);await resumed.ready;await resumed.next('hello');
 await resumed.send('reconnect',{code,playerId,playerToken:token});
 const restored=await resumed.next('joined');
 assert.equal(restored.reconnected,true);
 assert.equal(restored.playerId,playerId);
 assert.equal(restored.room.players.find(x=>x.id===playerId).seat,seat);
});


test('対局中のサーバー再起動後に4人全員が同じ手札・席で復帰できる',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'daifugo-live-restart-'));
 const port=41000+Math.floor(Math.random()*10000);
 let child,logs='',peers=[];
 const launch=async()=>{
  logs='';
  child=spawn(process.execPath,['server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PORT:String(port),DATA_DIR:dir},stdio:['ignore','pipe','pipe']});
  child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
  await until(()=>logs.includes('listening on'));
 };
 const stop=async()=>{
  if(child&&child.exitCode===null){
   child.kill('SIGTERM');
   await Promise.race([new Promise(resolve=>child.once('exit',resolve)),wait(2500)]);
  }
 };
 t.after(async()=>{for(const peer of peers)peer.close();await stop();fs.rmSync(dir,{recursive:true,force:true})});
 await launch();
 const url=`ws://127.0.0.1:${port}`;
 const joined=[];
 for(let i=0;i<4;i++){const peer=new Peer(url);peers.push(peer);await peer.ready;await peer.next('hello');}
 await peers[0].send('create',{name:'Live Restart',maxPlayers:4,playerName:'R1'});
 joined[0]=await peers[0].next('joined');
 for(let i=1;i<4;i++){await peers[i].send('join',{code:joined[0].room.code,playerName:`R${i+1}`});joined[i]=await peers[i].next('joined');}
 for(const peer of peers)await peer.send('ready',{ready:true});
 await until(()=>peers.every(peer=>peer.messages.some(m=>m.type==='presence'&&m.room?.players?.length===4&&m.room.players.every(x=>x.ready))));
 await peers[0].send('start');
 await Promise.all(peers.map(peer=>peer.next('gameStart')));
 const before=await Promise.all(peers.map(peer=>peer.next('gameState')));
 const expected=before.map(x=>({hand:x.state.hand.map(c=>c.id).sort(),seat:x.state.players.find(p=>p.id===x.state.myPlayerId)?.seat}));
 await stop();
 await launch();
 const replacements=[];
 for(let i=0;i<4;i++){
  const peer=new Peer(url);peers.push(peer);replacements.push(peer);await peer.ready;await peer.next('hello');
  await peer.send('reconnect',{code:joined[0].room.code,playerId:joined[i].playerId,playerToken:joined[i].playerToken});
  const restored=await peer.next('joined');
  assert.equal(restored.reconnected,true);
  assert.equal(restored.playerId,joined[i].playerId);
 }
 const after=await Promise.all(replacements.map(peer=>peer.next('gameState')));
 for(let i=0;i<4;i++){
  assert.deepEqual(after[i].state.hand.map(c=>c.id).sort(),expected[i].hand);
  assert.equal(after[i].state.players.find(p=>p.id===joined[i].playerId).seat,joined[i].room.players.find(p=>p.id===joined[i].playerId).seat);
 }
 assert.equal(after.filter(x=>x.state.isMyTurn).length,1);
});


test('複数テーブルを同時運用しても部屋・チャット・参加者が混線しない',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'daifugo-multiroom-'));
 const port=51000+Math.floor(Math.random()*10000);
 const child=spawn(process.execPath,['server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PORT:String(port),DATA_DIR:dir},stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
 const peers=[];
 t.after(async()=>{for(const peer of peers)peer.close();if(child.exitCode===null){child.kill('SIGTERM');await Promise.race([new Promise(resolve=>child.once('exit',resolve)),wait(1500)])}fs.rmSync(dir,{recursive:true,force:true})});
 await until(()=>logs.includes('listening on'));
 const url=`ws://127.0.0.1:${port}`,tables=[];
 for(let ri=0;ri<3;ri++){
  const group=[];
  for(let pi=0;pi<4;pi++){const peer=new Peer(url);peers.push(peer);group.push(peer);await peer.ready;await peer.next('hello');}
  await group[0].send('create',{name:`Table ${ri+1}`,maxPlayers:4,playerName:`T${ri+1}-P1`});
  const created=await group[0].next('joined');
  for(let pi=1;pi<4;pi++){await group[pi].send('join',{code:created.room.code,playerName:`T${ri+1}-P${pi+1}`});await group[pi].next('joined');}
  tables.push({group,code:created.room.code});
 }
 assert.equal(new Set(tables.map(x=>x.code)).size,3);
 for(let i=0;i<3;i++){
  const marker=`private-table-${i+1}`,group=tables[i].group,starts=group.map(peer=>peer.messages.length);
  await group[0].send('chat',{text:marker});
  for(let j=0;j<4;j++)await group[j].nextAfter('chat',starts[j],m=>m.item?.text===marker);
 }
 for(let i=0;i<3;i++)for(let j=0;j<3;j++)if(i!==j){
  const marker=`private-table-${i+1}`;
  assert.equal(tables[j].group.some(peer=>peer.messages.some(m=>m.type==='chat'&&m.item?.text===marker)),false);
 }
 const listing=new Peer(url);peers.push(listing);await listing.ready;await listing.next('hello');await listing.send('list');
 const rooms=await listing.next('rooms');
 assert.equal(rooms.rooms.length,3);
 assert.deepEqual(new Set(rooms.rooms.map(r=>r.code)),new Set(tables.map(x=>x.code)));
});


test('WebSocket接続は異なるOriginを拒否し、同一サイトOriginを許可する',async t=>{
 const net=require('node:net');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'daifugo-origin-'));
 const port=62000+Math.floor(Math.random()*2000);
 const child=spawn(process.execPath,['server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PORT:String(port),DATA_DIR:dir},stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
 t.after(async()=>{if(child.exitCode===null){child.kill('SIGTERM');await Promise.race([new Promise(resolve=>child.once('exit',resolve)),wait(1500)])}fs.rmSync(dir,{recursive:true,force:true})});
 await until(()=>logs.includes('listening on'));
 const handshake=origin=>new Promise((resolve,reject)=>{
  const socket=net.connect(port,'127.0.0.1');let data='';
  socket.setTimeout(2000,()=>{socket.destroy();reject(new Error('handshake timeout'))});
  socket.on('connect',()=>socket.write([
   'GET / HTTP/1.1',`Host: 127.0.0.1:${port}`,'Upgrade: websocket','Connection: Upgrade',
   'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==','Sec-WebSocket-Version: 13',`Origin: ${origin}`,'',''
  ].join('\r\n')));
  socket.on('data',chunk=>{data+=chunk.toString();if(data.includes('\r\n\r\n')){socket.destroy();resolve(data.split('\r\n')[0])}});
  socket.on('error',reject);
 });
 assert.equal(await handshake('https://evil.example'),'HTTP/1.1 403 Forbidden');
 assert.equal(await handshake(`https://127.0.0.1:${port}`),'HTTP/1.1 101 Switching Protocols');
});
