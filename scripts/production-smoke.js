#!/usr/bin/env node
'use strict';
const base=(process.argv[2]||process.env.SMOKE_URL||'').replace(/\/+$/,'');
if(!base){console.error('使い方: node scripts/production-smoke.js https://公開URL');process.exit(2)}
(async()=>{
 const failures=[];
 async function check(label,path,validate){
  try{
   const response=await fetch(base+path,{redirect:'manual',signal:AbortSignal.timeout(8000)});
   const body=await response.text();
   const ok=validate(response,body);
   console.log(`${ok?'PASS':'FAIL'} ${label} (${response.status})`);
   if(!ok)failures.push(label);
  }catch(error){console.log(`FAIL ${label} (${error.message})`);failures.push(label)}
 }
 await check('health endpoint','/health',(r,b)=>r.ok&&JSON.parse(b).ok===true);
 await check('game page','/',(r,b)=>r.ok&&r.headers.get('content-type')?.includes('text/html')&&b.includes('online-client.js'));
 await check('client script','/online-client.js',(r,b)=>r.ok&&r.headers.get('content-type')?.includes('javascript')&&b.length>100);
 await check('player portrait beat.jpeg','/assets/beat.jpeg',(r,b)=>r.ok&&r.headers.get('content-type')==='image/jpeg'&&b.length>1000);\n for(const file of ['masukazu.jpeg','kiba.jpeg','yuumi.jpeg']){
  await check('player portrait '+file,'/assets/'+file,(r,b)=>r.ok&&r.headers.get('content-type')==='image/jpeg'&&b.length>1000);
 }
 for(let i=0;i<=4;i++){
  const file=`avatar-${i}.jpg`;
  await check('avatar choice '+i,'/assets/avatars/'+file,(r,b)=>r.ok&&r.headers.get('content-type')==='image/jpeg'&&b.length>1000);
 }
 await checkWebSocket();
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
