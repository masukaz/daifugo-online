#!/usr/bin/env node
'use strict';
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
 await check('game page','/',(r,b)=>r.ok&&r.headers.get('content-type')?.includes('text/html')&&b.includes('online-client.js')&&b.includes('Ver.75: lock the match layout'));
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
   return {ws,messages,ready,next,send:async(type,data={})=>{await ready;ws.send(JSON.stringify({type,...data}))}};
  }
  try{
   for(let i=0;i<4;i++){const p=peer();sockets.push(p);await p.ready;await p.next('hello')}
   await sockets[0].send('create',{name:'Production smoke',maxPlayers:4,privacy:'private',playerName:'Smoke1',avatarId:0});
   const created=await sockets[0].next('joined');const code=created.room.code;
   for(let i=1;i<4;i++){await sockets[i].send('join',{code,playerName:'Smoke'+(i+1),avatarId:i});await sockets[i].next('joined')}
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
   const after=await Promise.all(sockets.map((p,i)=>p.next('gameState',m=>m.state?.history?.length>0,10000)));
   if(!after.every(m=>m.state?.history?.length>0))throw new Error('カード提出が全員に配信されません');
   console.log('PASS '+label+'・実対局開始・カード提出');
  }catch(error){console.log('FAIL '+label+' ('+error.message+')');failures.push(label)}
  finally{
   for(const p of sockets){try{if(p.ws.readyState===WebSocket.OPEN){p.ws.send(JSON.stringify({type:'ready',ready:false}));p.ws.send(JSON.stringify({type:'leave'}))}}catch{}}
   await new Promise(r=>setTimeout(r,300));
   for(const p of sockets){try{p.ws.close()}catch{}}
  }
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
