(()=>{
 let ws=null,url=null,retry=null,heartbeat=null,stableTimer=null,closing=false,connecting=null,lastPongAt=0;
 let retryAttempt=0,lastState='idle';
 const events=new Map(),KEY='daifugo_online_session_v3';
 const emit=(t,d)=>(events.get(t)||[]).forEach(f=>{try{f(d)}catch(e){console.error(e)}});
 const session=()=>{try{return JSON.parse(sessionStorage.getItem(KEY)||'null')}catch{return null}};
 const clearSession=()=>{try{sessionStorage.removeItem(KEY)}catch{}};
 const clearTimers=()=>{clearTimeout(retry);clearInterval(heartbeat);clearTimeout(stableTimer);retry=null;heartbeat=null;stableTimer=null};
 function retryDelay(){const base=Math.min(15000,1000*Math.pow(1.7,Math.min(retryAttempt,6)));retryAttempt++;return Math.round(base*(.8+Math.random()*.4))}
 function scheduleReconnect(){
  // 古いWebSocketのcloseイベントで、新しい接続を重複生成しない。
  if(closing||!url||retry||navigator.onLine===false||(ws&&ws.readyState!==WebSocket.CLOSED))return;
  const delay=retryDelay();
  lastState='retrying';emit('connectionState',{state:lastState,delay,attempt:retryAttempt});
  retry=setTimeout(()=>{retry=null;connect(url).catch(()=>{})},delay);
 }
 function connect(u){
  url=u;closing=false;
  if(ws&&(ws.readyState===WebSocket.OPEN||ws.readyState===WebSocket.CONNECTING))return connecting||Promise.resolve();
  return connecting=new Promise((resolve,reject)=>{
   let settled=false;
   try{ws=new WebSocket(u)}catch(e){connecting=null;scheduleReconnect();reject(e);return}
   const current=ws;
   lastState='connecting';emit('connectionState',{state:lastState});
   current.addEventListener('open',()=>{
    settled=true;connecting=null;lastState='connected';lastPongAt=Date.now();emit('connected',{});
    emit('connectionState',{state:lastState});
    const s=session();
    try{let profile={};try{profile=JSON.parse(localStorage.getItem('classic_daifugo_avatar_v2')||'{}')}catch{};current.send(JSON.stringify(s?.code&&s?.id&&s?.token?{type:'reconnect',code:s.code,playerId:s.id,playerToken:s.token,playerName:typeof profile.name==='string'?profile.name:undefined,avatarId:Number.isInteger(profile.selected)?profile.selected:0}:{type:'list'}))}
    catch(e){emit('socketError',e)}
    clearInterval(heartbeat);
    heartbeat=setInterval(()=>{
     if(current.readyState!==WebSocket.OPEN)return;
     // Pongが45秒以上返らない半開き接続を検知して再接続へ移す。
     if(Date.now()-lastPongAt>45000){
      emit('connectionState',{state:'stale',reason:'heartbeat-timeout'});
      try{current.close(4000,'heartbeat timeout')}catch{}
      return;
     }
     try{current.send(JSON.stringify({type:'ping'}))}catch(e){emit('socketError',e)}
    },20000);
    clearTimeout(stableTimer);stableTimer=setTimeout(()=>{retryAttempt=0},10000);
    resolve();
   },{once:true});
   current.addEventListener('message',e=>{
    try{
     const m=JSON.parse(e.data);
     if(m.type==='joined'){
      try{sessionStorage.setItem(KEY,JSON.stringify({code:m.room.code,id:m.playerId,token:m.playerToken||session()?.token||null}))}catch{}
     }
     if(m.type==='left')clearSession();
     if(m.type==='pong'){lastPongAt=Date.now();return;}
     if(m.type==='error'&&/再接続認証に失敗|再接続用の席がありません|部屋が見つかりません/.test(m.message||'')){
      const previous=session();
      clearSession();
      try{if(current.readyState===WebSocket.OPEN)current.send(JSON.stringify({type:'list'}))}catch{}
      emit('sessionExpired',{...m,previous});
     }
     emit(m.type,m);
    }catch(e){emit('protocolError',{error:e})}
   });
   current.addEventListener('close',()=>{
    clearInterval(heartbeat);heartbeat=null;clearTimeout(stableTimer);stableTimer=null;
    if(ws===current)ws=null;
    lastState='disconnected';emit('disconnected',{});
    emit('connectionState',{state:lastState});
    if(!settled){connecting=null;reject(new Error('接続できませんでした'))}
    scheduleReconnect();
   });
   current.addEventListener('error',e=>{
    emit('socketError',e);
    if(!settled){connecting=null;reject(new Error('接続できませんでした'))}
   });
  });
 }
 function send(type,data={}){
  if(!ws||ws.readyState!==WebSocket.OPEN)throw Error('サーバー未接続');
  ws.send(JSON.stringify({type,...data}));
 }
 function disconnect(){
  closing=true;clearTimers();connecting=null;
  const current=ws;ws=null;lastState='closed';
  if(current&&(current.readyState===WebSocket.OPEN||current.readyState===WebSocket.CONNECTING))current.close(1000,'client disconnect');
  emit('connectionState',{state:lastState});
 }
 window.addEventListener('online',()=>{if(!closing&&url&&(!ws||ws.readyState===WebSocket.CLOSED)){clearTimeout(retry);retry=null;connect(url).catch(()=>{})}});
 window.addEventListener('offline',()=>{
  emit('connectionState',{state:'offline'});
  // iOS/モバイル回線ではoffline後もWebSocketがOPENのまま残る場合がある。
  // 半開き接続を保持せず閉じ、onlineイベントで保存済みセッションから復帰させる。
  const current=ws;
  if(current&&(current.readyState===WebSocket.OPEN||current.readyState===WebSocket.CONNECTING)){
   try{current.close(4001,'network offline')}catch{}
  }
 });
 // iOS Safariはバックグラウンド中にタイマーとWebSocketを停止することがある。
 // visibilitychange と bfcache 復帰の pageshow の両方で同じ復帰判定を行う。
 function resumeConnection(){
  if(closing||!url||navigator.onLine===false)return;
  // OPEN表示でも応答が止まった半開き接続は、closeイベント経由で再接続へ移す。
  if(ws&&ws.readyState===WebSocket.OPEN&&Date.now()-lastPongAt>45000){
   try{ws.close(4000,'resume after suspended page')}catch{}
   return;
  }
  if(!ws||ws.readyState===WebSocket.CLOSED){
   clearTimeout(retry);retry=null;
   connect(url).catch(()=>{});
  }
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible')resumeConnection();
 });
 window.addEventListener('pageshow',resumeConnection);
 window.DaifugoOnline={
  connect,send,disconnect,
  on(t,f){if(!events.has(t))events.set(t,[]);events.get(t).push(f);return()=>{const a=events.get(t)||[];events.set(t,a.filter(x=>x!==f))}},
  get connected(){return !!ws&&ws.readyState===WebSocket.OPEN},
  get session(){return session()},
  get state(){return lastState}
 };
})();