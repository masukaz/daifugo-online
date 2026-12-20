const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
let WebSocketServer,WebSocket;
try { ({WebSocketServer,WebSocket}=require('ws')); }
catch { ({WebSocketServer,WebSocket}=require('./websocket-native')); }
const Game=require('./game-engine');
const Snapshot=require('./snapshot-store');
const RoomSnapshot=require('./room-snapshot');
const SessionAuth=require('./session-auth');
const RoomLifecycle=require('./room-lifecycle');
const RateLimiter=require('./rate-limiter');
const MessageValidation=require('./message-validation');
const CPU=require('./cpu-player');
const PORT=Number(process.env.PORT||8080),PUBLIC=path.join(__dirname,'public'),DATA_DIR=process.env.DATA_DIR||path.join(__dirname,'data'),SNAPSHOT=path.join(DATA_DIR,'rooms.json'),rooms=new Map(),clients=new Map(),rateLimiter=RateLimiter.createRateLimiter();
function persistRooms(){
 try{
  fs.mkdirSync(DATA_DIR,{recursive:true});
  Snapshot.writeAtomic(SNAPSHOT,RoomSnapshot.serializeRooms(rooms));
 }catch(e){console.error('Room snapshot save failed:',e.message)}
}
function restoreRooms(){
 try{
  if(!fs.existsSync(SNAPSHOT))return;
  const rows=Snapshot.read(SNAPSHOT);
  const restored=RoomSnapshot.restoreRooms(rows);
  for(const [code,room] of restored)rooms.set(code,room);
  if(rooms.size)console.log('Restored '+rooms.size+' room(s) from snapshot');
 }catch(e){console.error('Room snapshot restore failed:',e.message)}
}
restoreRooms();
const HttpHandler=require('./http-handler');
const server=http.createServer(HttpHandler.createHttpHandler({
 publicDir:PUBLIC,
 getHealth:()=>({ok:true,rooms:rooms.size,players:[...rooms.values()].reduce((n,r)=>n+r.players.size,0)})
}));
function sameSiteWebSocketOrigin(info, callback){
 const origin=info.origin||info.req?.headers?.origin;
 if(!origin){callback(true);return}
 let allowed=false;
 try{
  const parsed=new URL(origin);
  const host=String(info.req?.headers?.host||'').toLowerCase();
  allowed=!!host&&parsed.host.toLowerCase()===host&&['http:','https:'].includes(parsed.protocol);
 }catch{}
 callback(allowed,allowed?undefined:403,allowed?undefined:'WebSocket origin rejected');
}
const wss=new WebSocketServer({server,maxPayload:16000,verifyClient:sameSiteWebSocketOrigin});
const code=()=>String(100000+crypto.randomInt(900000));
const cleanText=(v,max,fallback='')=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):fallback;
const send=(ws,type,data={})=>{if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type,...data}))};
function view(r){return {code:r.code,name:r.name,maxPlayers:r.maxPlayers,privacy:r.privacy,status:r.status,players:[...r.players.values()].sort((a,b)=>a.seat-b.seat).map(p=>({id:p.id,name:p.name,avatarId:Number.isInteger(p.avatarId)&&p.avatarId>=0&&p.avatarId<=4?p.avatarId:0,seat:p.seat,ready:p.ready,connected:p.connected,cpu:!!p.isCpu,host:p.id===r.hostId}))}}
function broadcast(r,type,data={}){persistRooms();const packet=JSON.stringify({type,room:view(r),...data});for(const p of r.players.values())if(p.ws?.readyState===WebSocket.OPEN)p.ws.send(packet)}
function broadcastGame(r){persistRooms();for(const p of r.players.values())if(p.ws?.readyState===WebSocket.OPEN)send(p.ws,'gameState',{state:Game.clientState(r.game,r,p.id)})}
function scheduleCpuTurn(r){
 if(!r||r.status!=='playing'||!r.game||r.game.roundOver||r.cpuTimer)return;
 const pendingCpu=r.game.pendingExchange?.find(x=>r.players.get(x.id)?.isCpu&&!Array.isArray(x.cards));
 const current=r.game.players[r.game.turn],player=pendingCpu?r.players.get(pendingCpu.id):r.players.get(current);
 if(r.game.pendingExchange&&!pendingCpu)return;
 if(!r.game.pendingExchange&&!player?.isCpu)return;
 r.cpuTimer=setTimeout(()=>{r.cpuTimer=null;if(r.status!=='playing'||!r.game||r.game.roundOver)return;try{
  if(r.game.pendingExchange){const spec=r.game.pendingExchange.find(x=>x.id===player.id&&!Array.isArray(x.cards));if(spec){const hand=r.game.hands.get(player.id)||[];const picked=hand.slice().sort((a,b)=>(b.value===1?14:b.value===2?15:b.value)-(a.value===1?14:a.value===2?15:a.value)).slice(0,spec.count).map(c=>c.id);Game.exchange(r.game,r,player.id,picked);}}
  else {const move=CPU.chooseAction(r.game,r,player.id);if(move)Game.action(r.game,r,player.id,move);}
  broadcastGame(r);
 }catch(e){console.error('CPU turn failed:',e.message);r.cpuError=e.message;broadcast(r,'systemMessage',{message:'CPUの手番処理で問題が発生しました。'});return;}
 scheduleCpuTurn(r);
 },350);
 r.cpuTimer.unref?.();
}
function setCpuPlayers(r,count){
 for(const [id,p] of r.players)if(p.isCpu)r.players.delete(id);
 const humans=[...r.players.values()].filter(p=>!p.isCpu);
 const wanted=Math.max(0,Math.min(3,Math.trunc(Number(count)||0),r.maxPlayers-humans.length));
 const used=new Set(humans.map(p=>p.seat));let next=0;
 for(let i=0;i<wanted;i++){while(used.has(next))next++;const seat=next++;used.add(seat);const id='cpu-'+r.code+'-'+seat;r.players.set(id,{id,name:['CPU 1','CPU 2','CPU 3'][i],avatarId:0,seat,ready:true,connected:true,ws:null,isCpu:true});}
 persistRooms();broadcast(r,'presence');
}
// 再起動で復元された対局も、CPUの手番・順位交換待ちなら自動進行を再開する。
for(const room of rooms.values())scheduleCpuTurn(room);
function detach(ws){const c=clients.get(ws);if(!c)return;clients.delete(ws);const r=rooms.get(c.code),p=r?.players.get(c.id);if(!p||p.ws!==ws)return;const marked=RoomLifecycle.markDisconnected(r,c.id);if(r.game&&!r.game.roundOver){const skipped=Game.skipDisconnectedTurns(r.game,r);if(skipped)broadcastGame(r)}persistRooms();broadcast(r,'presence',{message:p.name+' が切断しました。3分以内は再接続できます。'+(marked?.hostChanged?' ホストを引き継ぎました。':'')});const expectedAt=marked?.disconnectedAt;setTimeout(()=>{const q=rooms.get(c.code);if(!q)return;const old=q.players.get(c.id);const result=RoomLifecycle.expireDisconnected(q,c.id,expectedAt,Date.now());if(!result.expired)return;if(result.empty){rooms.delete(q.code);persistRooms()}else broadcast(q,'presence',{message:old.name+' の再接続期限が終了しました。'})},180100)}
function join(ws,r,name,id,token,authenticatedTakeover=false,avatarId=0){id=id||crypto.randomUUID();let p=r.players.get(id);const reconnect=!!p;let issued=null;const safeAvatar=Number.isInteger(avatarId)&&avatarId>=0&&avatarId<=4?avatarId:0;if(p&&p.connected&&!authenticatedTakeover)return send(ws,'error',{message:'このIDはすでに接続中です。'});if(p){p.ws=ws;p.connected=true;p.disconnectedAt=null;p.name=cleanText(name,16,p.name)||p.name;p.avatarId=safeAvatar}else{if(r.players.size>=r.maxPlayers){const replaceable=[...r.players.values()].filter(x=>x.isCpu).sort((a,b)=>b.seat-a.seat)[0];if(r.status==='waiting'&&replaceable)r.players.delete(replaceable.id);else return send(ws,'error',{message:'満員です。'});}const seats=new Set([...r.players.values()].map(x=>x.seat));let seat=0;while(seats.has(seat))seat++;issued=SessionAuth.issue();p={id,tokenHash:issued.hash,name:cleanText(name,16,'プレイヤー')||'プレイヤー',avatarId:safeAvatar,seat,ready:false,connected:true,ws};r.players.set(id,p);persistRooms()}
 clients.set(ws,{code:r.code,id});send(ws,'joined',{playerId:id,playerToken:issued?.token||null,room:view(r),reconnected:reconnect});broadcast(r,'presence',{message:p.name+' が参加しました。'});if(r.game)send(ws,'gameState',{state:Game.clientState(r.game,r,id)})}
wss.on('connection',ws=>{
 ws.isAlive=true;ws.on('pong',()=>{ws.isAlive=true});
 send(ws,'hello',{protocol:3});
 ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return send(ws,'error',{message:'JSON形式が不正です'})}if(!m||typeof m!=='object'||Array.isArray(m)||typeof m.type!=='string'||m.type.length>32)return send(ws,'error',{message:'メッセージ形式が不正です'});if(!rateLimiter.allowed(ws,m.type)){send(ws,'error',{message:'操作が多すぎます。少し待ってから再試行してください。'});return ws.close(1008,'rate limit')}
 const c=clients.get(ws);
 if(m.type==='ping'){send(ws,'pong',{at:Date.now()});return}
 if(m.type==='list'){send(ws,'rooms',{rooms:[...rooms.values()].filter(r=>r.privacy==='public'&&r.status==='waiting').map(view)});return}
 if(m.type==='create'){if(c)return send(ws,'error',{message:'すでに部屋に参加中です'});if(rooms.size>=200)return send(ws,'error',{message:'部屋数上限です'});let id;do{id=code()}while(rooms.has(id));const r={code:id,name:cleanText(m.name,32,'大富豪ルーム')||'大富豪ルーム',maxPlayers:m.maxPlayers===3?3:4,privacy:m.privacy==='private'?'private':'public',status:'waiting',createdAt:Date.now(),hostId:null,players:new Map(),chat:[]};rooms.set(id,r);join(ws,r,cleanText(m.playerName,16,'プレイヤー')||'プレイヤー',m.playerId,undefined,false,m.avatarId);r.hostId=clients.get(ws)?.id||null;persistRooms();broadcast(r,'roomCreated');return}
 if(m.type==='join'||m.type==='reconnect'){if(c)return send(ws,'error',{message:'すでに参加中です'});const r=rooms.get(String(m.code||''));if(!r)return send(ws,'error',{message:'部屋が見つかりません'});if(m.type==='reconnect'){const p=r.players.get(String(m.playerId||''));if(!p||!SessionAuth.verify(m.playerToken,p.tokenHash))return send(ws,'error',{message:'再接続認証に失敗しました。'});const oldWs=p.connected?p.ws:null;if(oldWs&&oldWs!==ws){clients.delete(oldWs);try{oldWs.close(4001,'session resumed on another connection')}catch{}}return join(ws,r,cleanText(m.playerName,16,p.name)||p.name,p.id,m.playerToken,true,m.avatarId)}if(r.status!=='waiting')return send(ws,'error',{message:'対局中の部屋には参加できません'});return join(ws,r,cleanText(m.playerName,16,'プレイヤー')||'プレイヤー',m.playerId,undefined,false,m.avatarId)}
 if(!c)return send(ws,'error',{message:'先に部屋へ参加してください'});
 const r=rooms.get(c.code),p=r?.players.get(c.id);if(!r||!p)return send(ws,'error',{message:'部屋情報がありません'});
 if(m.type==='setCpuPlayers'){if(p.id!==r.hostId)return send(ws,'error',{message:'ホストのみCPU人数を変更できます'});if(r.status!=='waiting')return send(ws,'error',{message:'対局開始後はCPU人数を変更できません'});if(!Number.isInteger(m.count)||m.count<0||m.count>3)return send(ws,'error',{message:'CPU人数は0〜3人で指定してください'});setCpuPlayers(r,m.count);return}
 if(m.type==='ready'){if(r.status!=='waiting')return send(ws,'error',{message:'対局中は準備状態を変更できません'});if(typeof m.ready!=='boolean')return send(ws,'error',{message:'準備状態が不正です'});p.ready=m.ready;broadcast(r,'presence');return}
 if(m.type==='profile'){const nextName=cleanText(m.playerName,16,p.name)||p.name;const nextAvatar=Number.isInteger(m.avatarId)&&m.avatarId>=0&&m.avatarId<=4?m.avatarId:p.avatarId;p.name=nextName;p.avatarId=nextAvatar;persistRooms();broadcast(r,'presence',{message:p.name+' のプロフィールが更新されました。'});if(r.game)broadcastGame(r);return}
 if(m.type==='chat'){const text=cleanText(m.text,240,'');if(text){const item={name:p.name,text,at:new Date().toISOString()};r.chat.push(item);r.chat=r.chat.slice(-80);broadcast(r,'chat',{item})}return}
 if(m.type==='start'){if(p.id!==r.hostId)return send(ws,'error',{message:'ホストのみ開始できます'});if(!RoomLifecycle.canStart(r))return send(ws,'error',{message:r.status!=='waiting'?'この部屋の対局はすでに開始されています':'全員の参加と準備完了が必要です'});const active=[...r.players.values()].filter(x=>x.connected);r.status='playing';r.game=Game.start(r);for(const player of active)if(player.ws)send(player.ws,'gameStart',{seats:active.sort((a,b)=>a.seat-b.seat).map(x=>({id:x.id,name:x.name,seat:x.seat,cpu:!!x.isCpu})),state:Game.clientState(r.game,r,player.id)});broadcastGame(r);scheduleCpuTurn(r);return}
 if(m.type==='leave'){if(!RoomLifecycle.canLeave(r))return send(ws,'error',{message:'対局中は退出できません。対局終了後に退出してください。'});r.players.delete(p.id);clients.delete(ws);if(r.hostId===p.id)RoomLifecycle.electHost(r);if(!r.players.size)rooms.delete(r.code);persistRooms();if(r.players.size)broadcast(r,'presence',{message:p.name+' が退出しました'});return send(ws,'left')}
 if(m.type==='gameAction'){if(!MessageValidation.validateGameAction(m))return send(ws,'error',{message:'プレイ内容が不正です'});if(r.status!=='playing'||!r.game)return send(ws,'error',{message:'対局が開始されていません'});try{Game.action(r.game,r,p.id,m);Game.skipDisconnectedTurns(r.game,r);broadcastGame(r);scheduleCpuTurn(r)}catch(e){send(ws,'error',{message:e.message||'操作に失敗しました'})}return}
 if(m.type==='exchangeCards'){if(!MessageValidation.validateExchangeCards(m))return send(ws,'error',{message:'交換カードの指定が不正です'});if(!r.game)return send(ws,'error',{message:'対局情報がありません'});try{Game.exchange(r.game,r,p.id,m.cardIds);broadcastGame(r);scheduleCpuTurn(r)}catch(e){send(ws,'error',{message:e.message||'順位交換に失敗しました'})}return}
 if(m.type==='nextRound'){if(p.id!==r.hostId)return send(ws,'error',{message:'ホストのみ次の対局を開始できます'});if(!r.game?.roundOver)return send(ws,'error',{message:'現在の対局はまだ終了していません'});try{r.game=Game.beginNextRound(r.game,r);broadcast(r,'nextRound');broadcastGame(r);scheduleCpuTurn(r)}catch(e){send(ws,'error',{message:e.message||'次の対局を開始できません'})}return}
 send(ws,'error',{message:'未対応の操作です'});
 });
 ws.on('close',()=>detach(ws));ws.on('error',()=>detach(ws));
});
setInterval(()=>{let changed=false;const now=Date.now();for(const [id,r] of rooms){const swept=RoomLifecycle.sweepExpired(r,now);if(swept.removed.length){changed=true;if(swept.empty){rooms.delete(id);continue}broadcast(r,'presence',{message:swept.removed.length+'人の再接続期限が終了しました。'+(swept.hostChanged?' ホストを引き継ぎました。':'')})}if(!r.players.size&&now-(r.createdAt||now)>1800000){rooms.delete(id);changed=true}}if(changed)persistRooms()},15000).unref();
const heartbeat=setInterval(()=>{for(const ws of wss.clients){if(ws.isAlive===false){ws.terminate();continue}ws.isAlive=false;ws.ping()}},30000);heartbeat.unref();
let shuttingDown=false;
function shutdown(){
 if(shuttingDown)return;
 shuttingDown=true;clearInterval(heartbeat);
 // Save latest game state before closing sockets.
 persistRooms();
 for(const ws of wss.clients)ws.close(1001,'server shutdown');
 server.close(()=>process.exit(0));setTimeout(()=>process.exit(1),5000).unref();
}
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
server.listen(PORT,()=>console.log('Daifugo server listening on '+PORT));
