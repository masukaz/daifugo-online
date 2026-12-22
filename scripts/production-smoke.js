#!/usr/bin/env node
'use strict';
const Game=require('../game-engine');
const base=(process.argv[2]||process.env.SMOKE_URL||'').replace(/\/+$/,'');
if(!base){console.error('使い方: node scripts/production-smoke.js https://公開URL');process.exit(2)}
(async()=>{
 const failures=[];
 async function check(label,path,validate){
  let lastError='unknown';
  for(let attempt=1;attempt<=3;attempt++){
   try{
    const response=await fetch(base+path,{redirect:'manual',signal:AbortSignal.timeout(12000)});
    const body=await response.text();
    const ok=validate(response,body);
    if(ok){console.log(`PASS ${label} (${response.status})`);return}
    lastError=`HTTP ${response.status} / validation failed`;
   }catch(error){lastError=error.message}
   if(attempt<3)await new Promise(resolve=>setTimeout(resolve,1500*attempt));
  }
  console.log(`FAIL ${label} (${lastError})`);failures.push(label);
 }
 await check('health endpoint','/health',(r,b)=>{try{return r.ok&&JSON.parse(b).ok===true}catch{return false}});
 await check('game page and reference-layout structure','/',(r,b)=>r.ok&&r.headers.get('content-type')?.includes('text/html')&&b.includes('online-client.js')&&b.includes('Ver.124: portrait phones use the full screen instead of shrinking a landscape board to a thumbnail.')&&['id="stage"','#stage .profile.pt','#stage .profile.pl','#stage .profile.pr','#stage .profile.pb','#stage .playarea','#stage .controls #pass','#stage .myhand','#stage .chatbar','Ver.123: single authoritative mobile layout; replaces conflicting Ver.118-122 overrides.'].every(x=>b.includes(x))&&b.split('class="avatarPortrait" src="data:image/jpeg;base64,').length-1>=4);
 await check('client script','/online-client.js',(r,b)=>r.ok&&r.headers.get('content-type')?.includes('javascript')&&b.length>100);
 await check('player portrait beat.jpeg','/assets/beat.jpeg',(r,b)=>r.ok&&r.headers.get('content-type')==='image/jpeg'&&b.length>1000);
 for(const file of ['masukazu.jpeg','kiba.jpeg','yuumi.jpeg']){
  await check('player portrait '+file,'/assets/'+file,(r,b)=>r.ok&&r.headers.get('content-type')==='image/jpeg'&&b.length>1000);
 }
 for(let i=0;i<=4;i++){
  const file=`avatar-${i}.jpg`;
  await check('avatar choice '+i,'/assets/avatars/'+file,(r,b)=>r.ok&&r.headers.get('content-type')==='image/jpeg'&&b.length>1000);
 }

 await checkLiveFourPlayerLobby();
 await checkWebSocket();

 async function checkLiveFourPlayerLobby(){
  const label='本番4人ロビー・準備・チャット・プロフィール';
  const sockets=[];
  const waiters=[];
  const endpoint=new URL(base);endpoint.protocol=endpoint.protocol==='https:'?'wss:':'ws:';endpoint.pathname='/';endpoint.search='';endpoint.hash='';
  function peer(){
   const ws=new WebSocket(endpoint);const messages=[];const waiters=[];
   ws.addEventListener('message',event=>{let m;try{m=JSON.parse(String(event.data))}catch{return}messages.push(m);for(const w of [...waiters])if(w.test(m)){waiters.splice(waiters.indexOf(w),1);clearTimeout(w.timer);w.resolve(m)}});
   const ready=new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})});
   function next(type,test=()=>true,timeout=7000){const found=messages.find(m=>m.type===type&&test(m));if(found)return Promise.resolve(found);return new Promise((resolve,reject)=>{const w={test:m=>m.type===type&&test(m),resolve,timer:setTimeout(()=>{waiters.splice(waiters.indexOf(w),1);reject(new Error('timeout '+type))},timeout)};waiters.push(w)})}
   function nextAfter(type,fromIndex,test=()=>true,timeout=7000){const found=messages.slice(fromIndex).find(m=>m.type===type&&test(m));if(found)return Promise.resolve(found);return new Promise((resolve,reject)=>{const w={test:m=>m.type===type&&test(m),resolve,timer:setTimeout(()=>{waiters.splice(waiters.indexOf(w),1);reject(new Error('timeout new '+type+(messages.slice(fromIndex).filter(m=>m.type==='error').map(m=>' / server: '+m.message).join('')||'')+' / recent: '+messages.slice(fromIndex).slice(-3).map(m=>m.type+(m.message?':'+m.message:'')).join(',')))},timeout)};waiters.push(w)})}
   return {ws,messages,ready,next,nextAfter,send:async(type,data={})=>{await ready;ws.send(JSON.stringify({type,...data}))}};
  }
  try{
   for(let i=0;i<4;i++){const p=peer();sockets.push(p);await p.ready;await p.next('hello')}
   await sockets[0].send('create',{name:'Production smoke',maxPlayers:4,privacy:'private',playerName:'Smoke1',avatarId:0});
   const created=await sockets[0].next('joined');const code=created.room.code;const playerIds=[created.playerId];
   for(let i=1;i<4;i++){await sockets[i].send('join',{code,playerName:'Smoke'+(i+1),avatarId:i});const joined=await sockets[i].next('joined');playerIds.push(joined.playerId)}
   const presence=await sockets[0].next('presence',m=>m.room?.players?.length===4);
   if(presence.room.players.length!==4)throw new Error('4席が揃いません');
   const chatStart=sockets.map(p=>p.messages.length);
   await sockets[2].send('chat',{text:'production-smoke-'+Date.now()});
   for(let i=0;i<4;i++)await sockets[i].next('chat',m=>m.item?.text?.startsWith('production-smoke-'));
   await sockets[1].send('profile',{playerName:'SmokeProfile',avatarId:4});
   await sockets[0].next('presence',m=>m.room?.players?.some(p=>p.name==='SmokeProfile'&&p.avatarId===4));
   for(const p of sockets)await p.send('ready',{ready:true});
   await sockets[0].next('presence',m=>m.room?.players?.length===4&&m.room.players.every(x=>x.ready));
   await sockets[0].send('start');
   await Promise.all(sockets.map(p=>p.next('gameStart')));
   const initial=await Promise.all(sockets.map(p=>p.next('gameState')));
   const turnIndex=initial.findIndex(m=>m.state?.isMyTurn);
   if(turnIndex<0)throw new Error('開始後の手番が見つかりません');
   const firstCard=initial[turnIndex].state.hand.find(c=>c.id==='D3');
   if(!firstCard)throw new Error('先手の手札にダイヤ3がありません');
   const before=sockets.map(p=>p.messages.length);
   await sockets[turnIndex].send('gameAction',{action:'play',cards:['D3']});
   let latest=await Promise.all(sockets.map((p,i)=>p.next('gameState',m=>m.state?.history?.length>0,10000)));
   if(!latest.every(m=>m.state?.history?.length>0))throw new Error('カード提出が全員に配信されません');
   let turns=0;
   while(!latest[0].state.roundOver&&turns<1200){
    const current=latest.findIndex(m=>m.state?.isMyTurn);
    if(current<0)throw new Error('手番プレイヤーが見つかりません');
    const state=latest[current].state;
    const reverse=state.revolution!==state.elevenBack;
    let action;
    const candidates=state.hand.filter(card=>!state.field||Game.beats([card],state.field,reverse,state.suitLock));
    if(!candidates.length&&state.field)action={action:'pass'};
    else{
     const chosen=candidates.find(card=>card.value!==7&&card.value!==10)||candidates[0];
     const remaining=state.hand.filter(card=>card.id!==chosen.id);
     action={action:'play',cards:[chosen.id]};
     if(chosen.value===7&&remaining.length)action.transferCardId=remaining[0].id;
     if(chosen.value===10&&remaining.length)action.discardCardIds=[remaining[0].id];
    }
    const starts=sockets.map(p=>p.messages.length);
    await sockets[current].send('gameAction',action);
    latest=await Promise.all(sockets.map((p,i)=>p.nextAfter('gameState',starts[i],()=>true,10000)));
    turns++;
   }
   if(!latest[0].state.roundOver)throw new Error('1200手以内にラウンドが終了しません');
   const ranking=latest[0].state.ranking;
   if(!Array.isArray(ranking)||ranking.length!==4||new Set(ranking).size!==4)throw new Error('4人分の順位が確定しません');
   const nextStarts=sockets.map(p=>p.messages.length);
   await sockets[0].send('nextRound');
   latest=await Promise.all(sockets.map((p,i)=>p.nextAfter('gameState',nextStarts[i],m=>m.state?.round===2,10000)));
   const pending=latest[0].state.pendingExchange;
   if(!Array.isArray(pending)||pending.length!==2)throw new Error('次ラウンドの順位交換が開始されません');
   for(const exchange of pending){
    const playerIndex=playerIds.indexOf(exchange.from);
    const ids=latest[playerIndex].state.hand.slice(0,exchange.count).map(card=>card.id);
    const starts=sockets.map(p=>p.messages.length);
    await sockets[playerIndex].send('exchangeCards',{cardIds:ids});
    latest=await Promise.all(sockets.map((p,i)=>p.nextAfter('gameState',starts[i],m=>m.state?.round===2,10000)));
   }
   if(latest.some(m=>m.state.pendingExchange!==null))throw new Error('順位交換後の手札が確定しません');
   console.log('PASS '+label+'・4人対局完走・順位確定・次ラウンド交換');
  }catch(error){console.log('FAIL '+label+' ('+error.message+')');failures.push(label)}
  finally{
   for(const p of sockets){try{if(p.ws.readyState===WebSocket.OPEN){p.ws.send(JSON.stringify({type:'ready',ready:false}));p.ws.send(JSON.stringify({type:'leave'}))}}catch{}}
   await new Promise(r=>setTimeout(r,300));
   for(const p of sockets){try{p.ws.close()}catch{}}
  }
 }


 await checkReconnect();

 async function checkReconnect(){
  const label='本番対局中の切断・認証付き再接続・手札復元';
  const endpoint=new URL(base);endpoint.protocol=endpoint.protocol==='https:'?'wss:':'ws:';endpoint.pathname='/';endpoint.search='';endpoint.hash='';
  const makePeer=()=>{
   const ws=new WebSocket(endpoint),messages=[],waiters=[];
   const ready=new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})});
   ws.addEventListener('message',event=>{let m;try{m=JSON.parse(String(event.data))}catch{return}messages.push(m);for(const w of [...waiters])if(w.test(m)){waiters.splice(waiters.indexOf(w),1);clearTimeout(w.timer);w.resolve(m)}});
   const next=(type,test=()=>true,timeout=8000)=>{const found=messages.find(m=>m.type===type&&test(m));if(found)return Promise.resolve(found);return new Promise((resolve,reject)=>{const w={test:m=>m.type===type&&test(m),resolve,timer:setTimeout(()=>{waiters.splice(waiters.indexOf(w),1);reject(new Error('timeout '+type))},timeout)};waiters.push(w)})};
   return {ws,messages,ready,next,send:async(type,data={})=>{await ready;ws.send(JSON.stringify({type,...data}))}};
  };
  const peers=[];
  try{
   for(let i=0;i<4;i++){const p=makePeer();peers.push(p);await p.ready;await p.next('hello')}
   await peers[0].send('create',{name:'Reconnect smoke',maxPlayers:4,privacy:'private',playerName:'Reconnect1'});
   const joined=[await peers[0].next('joined')],code=joined[0].room.code;
   for(let i=1;i<4;i++){await peers[i].send('join',{code,playerName:'Reconnect'+(i+1)});joined[i]=await peers[i].next('joined')}
   for(const p of peers)await p.send('ready',{ready:true});
   await peers[0].next('presence',m=>m.room?.players?.length===4&&m.room.players.every(x=>x.ready));
   await peers[0].send('start');
   await Promise.all(peers.map(p=>p.next('gameStart')));
   const before=await Promise.all(peers.map(p=>p.next('gameState')));
   const target=1,expected=before[target].state.hand.map(x=>x.id).sort(),seat=before[target].state.players.find(x=>x.id===joined[target].playerId)?.seat;
   peers[target].ws.close();
   // close handshake processing is asynchronous on hosted WebSocket servers; reconnect auth is the authoritative check.
   await new Promise(resolve=>setTimeout(resolve,500));
   const replacement=makePeer();peers.push(replacement);await replacement.ready;await replacement.next('hello');
   await replacement.send('reconnect',{code,playerId:joined[target].playerId,playerToken:joined[target].playerToken});
   const restored=await replacement.next('joined');
   if(!restored.reconnected||restored.playerId!==joined[target].playerId)throw new Error('再接続認証に失敗');
   if(restored.room.players.find(x=>x.id===joined[target].playerId)?.seat!==seat)throw new Error('席が保持されません');
   const state=await replacement.next('gameState');
   if(state.state.hand.map(x=>x.id).sort().join(',')!==expected.join(','))throw new Error('手札が復元されません');
   console.log('PASS '+label);
  }catch(error){console.log('FAIL '+label+' ('+error.message+')');failures.push(label)}
  finally{for(const p of peers)try{p.ws.close()}catch{}}
 }
 await checkCpuMatch();

 async function checkCpuMatch(){
  const label='本番CPUローカル対戦・自動手番';
  const peers=[];
  const endpoint=new URL(base);endpoint.protocol=endpoint.protocol==='https:'?'wss:':'ws:';endpoint.pathname='/';endpoint.search='';endpoint.hash='';
  try{
   const ws=new WebSocket(endpoint),messages=[],waiters=[];
   const ready=new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})});
   ws.addEventListener('message',event=>{let m;try{m=JSON.parse(String(event.data))}catch{return}messages.push(m);for(const w of [...waiters])if(w.test(m)){waiters.splice(waiters.indexOf(w),1);clearTimeout(w.timer);w.resolve(m)}});
   const next=(type,test=()=>true,timeout=8000)=>{const found=messages.find(m=>m.type===type&&test(m));if(found)return Promise.resolve(found);return new Promise((resolve,reject)=>{const w={test:m=>m.type===type&&test(m),resolve,timer:setTimeout(()=>{waiters.splice(waiters.indexOf(w),1);reject(new Error('timeout '+type))},timeout)};waiters.push(w)})};
   const send=async(type,data={})=>{await ready;ws.send(JSON.stringify({type,...data}))};
   await ready;await next('hello');
   await send('create',{name:'CPU smoke',maxPlayers:4,privacy:'private',playerName:'SmokeHuman',avatarId:0});
   const joined=await next('joined');
   await send('setCpuPlayers',{count:3});
   await next('presence',m=>m.room?.players?.filter(p=>p.cpu).length===3);
   await send('ready',{ready:true});
   await next('presence',m=>m.room?.players?.length===4&&m.room.players.every(p=>p.ready));
   await send('start');
   await next('gameStart');
   const initial=await next('gameState');
   if(initial.state.isMyTurn){
    const card=initial.state.hand.find(x=>x.id==='D3');
    if(!card)throw new Error('人間プレイヤーの先手カードが見つかりません');
    await send('gameAction',{action:'play',cards:['D3']});
   }
   await next('gameState',m=>m.state?.history?.length>0,12000);
   console.log('PASS '+label);
   ws.close();
  }catch(error){console.log('FAIL '+label+' ('+error.message+')');failures.push(label);for(const p of peers)try{p.close()}catch{}}
 }

 if(failures.length){console.error(`\n${failures.length}項目が失敗：${failures.join('、')}`);process.exitCode=1}
 else console.log('\n公開HTTP・全アバター画像・WebSocketスモークテスト完了。4人の実機UIテストは別途必要です。');

 async function checkWebSocket(){
  const label='WebSocket接続・応答';
  let socket;
  try{
   const endpoint=new URL(base);
   endpoint.protocol=endpoint.protocol==='https:'?'wss:':'ws:';
   endpoint.pathname='/';endpoint.search='';endpoint.hash='';
   socket=new WebSocket(endpoint);
   await new Promise((resolve,reject)=>{
    let greeted=false,finished=false;
    const timer=setTimeout(()=>finish(new Error('8秒以内に応答がありません')),8000);
    function finish(error){if(finished)return;finished=true;clearTimeout(timer);error?reject(error):resolve()}
    socket.addEventListener('message',event=>{
     let packet;try{packet=JSON.parse(String(event.data))}catch{return finish(new Error('JSON応答が不正です'))}
     if(packet.type==='hello'&&!greeted){greeted=true;socket.send(JSON.stringify({type:'ping'}));return}
     if(packet.type==='pong'&&greeted)return finish();
     if(packet.type==='error')return finish(new Error(packet.message||'サーバーエラー'));
    });
    socket.addEventListener('error',()=>finish(new Error('WebSocket接続に失敗しました')),{once:true});
    socket.addEventListener('close',event=>{if(!finished)finish(new Error(`接続が閉じられました (${event.code})`))},{once:true});
   });
   console.log(`PASS ${label}`);
  }catch(error){console.log(`FAIL ${label} (${error.message})`);failures.push(label)}
  finally{try{socket?.close()}catch{}}
 }
})();
