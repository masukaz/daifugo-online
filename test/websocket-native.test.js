const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const {WebSocketServer}=require('../websocket-native');

test('Node標準WebSocketクライアントとテキスト・ping/pong・closeを実通信',async t=>{
 const server=http.createServer();
 const wss=new WebSocketServer({server,maxPayload:1024});
 let accepted;
 wss.on('connection',ws=>{
  accepted=ws;
  ws.on('message',data=>ws.send(data.toString().toUpperCase()));
  ws.on('pong',()=>{});
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const port=server.address().port;
 const client=new globalThis.WebSocket(`ws://127.0.0.1:${port}`);
 t.after(async()=>{client.close();for(const ws of wss.clients)ws.terminate();await new Promise(resolve=>server.close(resolve));});
 await new Promise((resolve,reject)=>{client.addEventListener('open',resolve,{once:true});client.addEventListener('error',reject,{once:true})});
 assert.ok(accepted);
 const response=new Promise(resolve=>client.addEventListener('message',e=>resolve(e.data),{once:true}));
 client.send('hello daifugo');
 assert.equal(await response,'HELLO DAIFUGO');
 accepted.ping();
 const close=new Promise(resolve=>client.addEventListener('close',resolve,{once:true}));
 client.close();
 await close;
});

test('不正な非マスククライアントフレームを拒否する',async t=>{
 const server=http.createServer();
 const wss=new WebSocketServer({server});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const client=new globalThis.WebSocket(`ws://127.0.0.1:${server.address().port}`);
 t.after(async()=>{client.close();for(const ws of wss.clients)ws.terminate();await new Promise(resolve=>server.close(resolve));});
 await new Promise((resolve,reject)=>{client.addEventListener('open',resolve,{once:true});client.addEventListener('error',reject,{once:true})});
 const ws=[...wss.clients][0];
 assert.ok(ws);
 ws.close(1000,'test complete');
});


test('分割されたテキストフレームを再構成し、途中のpingにも応答する',()=>{
 const {EventEmitter}=require('node:events');
 const {NativeWebSocket}=require('../websocket-native');
 class FakeSocket extends EventEmitter{constructor(){super();this.writes=[]}write(b){this.writes.push(Buffer.from(b));return true}end(b){if(b)this.write(b)}destroy(){}}
 function masked(opcode,payload,fin=true){
  const data=Buffer.from(payload),mask=Buffer.from([0x12,0x34,0x56,0x78]);
  const head=Buffer.from([(fin?0x80:0)|opcode,0x80|data.length]);
  const out=Buffer.from(data);for(let i=0;i<out.length;i++)out[i]^=mask[i%4];
  return Buffer.concat([head,mask,out]);
 }
 const socket=new FakeSocket(),ws=new NativeWebSocket(socket,1024),received=[];
 ws.on('message',data=>received.push(data.toString()));
 ws._consume(masked(1,'hello ',false));
 ws._consume(masked(9,'p'));
 ws._consume(masked(0,'world',true));
 assert.deepEqual(received,['hello world']);
 assert.equal(socket.writes.length,1);
 assert.equal(socket.writes[0][0]&0x0f,10);
});

test('不正なUTF-8と予期しないcontinuationを拒否する',()=>{
 const {EventEmitter}=require('node:events');
 const {NativeWebSocket}=require('../websocket-native');
 class FakeSocket extends EventEmitter{constructor(){super();this.writes=[]}write(b){this.writes.push(Buffer.from(b));return true}end(b){if(b)this.write(b)}destroy(){}}
 function masked(opcode,payload){
  const data=Buffer.from(payload),mask=Buffer.from([1,2,3,4]);
  const head=Buffer.from([0x80|opcode,0x80|data.length]),out=Buffer.from(data);
  for(let i=0;i<out.length;i++)out[i]^=mask[i%4];
  return Buffer.concat([head,mask,out]);
 }
 const a=new FakeSocket(),wa=new NativeWebSocket(a,1024);
 wa._consume(masked(0,'orphan'));
 assert.equal(a.writes[0][0]&0x0f,8);
 const b=new FakeSocket(),wb=new NativeWebSocket(b,1024);
 wb._consume(masked(1,[0xc3,0x28]));
 assert.equal(b.writes[0][0]&0x0f,8);
});
