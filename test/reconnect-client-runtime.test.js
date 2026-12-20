'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
class Target{constructor(){this.listeners={}}addEventListener(t,f){(this.listeners[t]??=[]).push(f)}dispatch(t,e={}){for(const f of this.listeners[t]||[])f(e)}}
class FakeWebSocket extends Target{static instances=[];static CONNECTING=0;static OPEN=1;static CLOSING=2;static CLOSED=3;constructor(url){super();this.url=url;this.readyState=0;this.sent=[];FakeWebSocket.instances.push(this)}send(d){if(this.readyState!==1)throw Error('not open');this.sent.push(JSON.parse(d))}open(){this.readyState=1;this.dispatch('open')}message(d){this.dispatch('message',{data:JSON.stringify(d)})}close(code=1000,reason=''){this.readyState=3;this.dispatch('close',{code,reason})}}
function boot(){FakeWebSocket.instances=[];const win=new Target(),doc=new Target();doc.visibilityState='visible';const session=new Map(),local=new Map([['classic_daifugo_avatar_v2',JSON.stringify({name:'ますかず',selected:2})]]);const storage=m=>({getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)});const context={window:win,document:doc,navigator:{onLine:true},WebSocket:FakeWebSocket,sessionStorage:storage(session),localStorage:storage(local),console,setTimeout,clearTimeout,setInterval,clearInterval,Date,Math,Promise,Error,JSON};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/online-client.js'),'utf8'),context);return{win,doc,session,navigator:context.navigator,api:win.DaifugoOnline}}
test('保存済みセッションで接続時に一度だけ再接続認証を送る',async()=>{const x=boot();x.session.set('daifugo_online_session_v3',JSON.stringify({code:'123456',id:'p1',token:'secret-token'}));const promise=x.api.connect('wss://example.test');const ws=FakeWebSocket.instances[0];ws.open();await promise;assert.deepEqual(JSON.parse(JSON.stringify(ws.sent[0])),{type:'reconnect',code:'123456',playerId:'p1',playerToken:'secret-token',playerName:'ますかず',avatarId:2});x.api.disconnect()});
test('joinedイベントで更新された再接続トークンを保存する',async()=>{const x=boot();const promise=x.api.connect('wss://example.test');const ws=FakeWebSocket.instances[0];ws.open();await promise;ws.message({type:'joined',playerId:'p2',playerToken:'new-token',room:{code:'654321'}});assert.deepEqual(JSON.parse(x.session.get('daifugo_online_session_v3')),{code:'654321',id:'p2',token:'new-token'});x.api.disconnect()});
test('iOS復帰時、切断済みWebSocketなら保存済みセッションで即時再接続する',async()=>{const x=boot();x.session.set('daifugo_online_session_v3',JSON.stringify({code:'123456',id:'p1',token:'secret-token'}));const promise=x.api.connect('wss://example.test');const first=FakeWebSocket.instances[0];first.open();await promise;first.close(1006,'background suspension');x.doc.dispatch('visibilitychange');assert.equal(FakeWebSocket.instances.length,2);const second=FakeWebSocket.instances[1];second.open();assert.equal(second.sent[0].type,'reconnect');x.api.disconnect()});

test('offlineで半開きWebSocketを閉じ、online復帰時に保存済みセッションで再接続する',async()=>{const x=boot();x.session.set('daifugo_online_session_v3',JSON.stringify({code:'123456',id:'p1',token:'secret-token'}));const promise=x.api.connect('wss://example.test');const first=FakeWebSocket.instances[0];first.open();await promise;x.navigator.onLine=false;x.win.dispatch('offline');assert.equal(first.readyState,3);x.navigator.onLine=true;x.win.dispatch('online');assert.equal(FakeWebSocket.instances.length,2);const second=FakeWebSocket.instances[1];second.open();assert.equal(second.sent[0].type,'reconnect');x.api.disconnect();});

test('bfcacheからpageshowで復帰した際も応答停止中の半開き接続を閉じて再接続する',async()=>{
 const x=boot();
 x.session.set('daifugo_online_session_v3',JSON.stringify({code:'123456',id:'p1',token:'secret-token'}));
 const promise=x.api.connect('wss://example.test');
 const first=FakeWebSocket.instances[0];first.open();await promise;
 const originalNow=Date.now;
 Date.now=()=>originalNow()+46000;
 try{
  x.win.dispatch('pageshow',{persisted:true});
  assert.equal(first.readyState,3);
  assert.equal(x.api.state,'retrying');
 } finally { Date.now=originalNow; x.api.disconnect(); }
});
