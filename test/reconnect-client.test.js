'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const client=fs.readFileSync(path.join(__dirname,'../public/online-client.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');

test('再接続認証失敗時は古い資格情報を消し、以前の部屋番号を通知に残す',()=>{
 assert.match(client,/const previous=session\(\);[\s\S]*clearSession\(\);[\s\S]*emit\('sessionExpired',\{\.\.\.m,previous\}\)/);
});

test('再接続できなかった場合に部屋番号を入力欄へ戻し、手動参加方法を案内する',()=>{
 assert.match(html,/DaifugoOnline\.on\('sessionExpired'/);
 assert.match(html,/m\.previous\?\.code/);
 assert.match(html,/部屋番号を確認して「参加」を押してください/);
});

test('再接続後に受け取った新しい参加情報でセッションを更新する',()=>{
 assert.match(client,/if\(m\.type==='joined'\)[\s\S]*sessionStorage\.setItem\(KEY/);
});


test('古いWebSocketのcloseイベントで新しい接続を重複生成しない',()=>{
 assert.match(client,/古いWebSocketのcloseイベントで、\s*新しい接続を重複生成しない/);
 assert.match(client,/\|\|\(ws&&ws\.readyState!==WebSocket\.CLOSED\)\)return/);
});

test('iOS Safariの画面復帰時に保存済みセッションで自動再接続する',()=>{
 assert.match(client,/function resumeConnection\(\)/);
 assert.match(client,/document\.addEventListener\('visibilitychange',[\s\S]*document\.visibilityState==='visible'\)resumeConnection\(\)/);
 assert.match(client,/window\.addEventListener\('pageshow',resumeConnection\)/);
});
