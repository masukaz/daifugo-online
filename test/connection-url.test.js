'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');

test('接続先はページと同じホスト・ポートから自動設定する',()=>{
 assert.match(html,/const protocol=location\.protocol==='https:'\?'wss:'\s*:\s*'ws:'/);
 assert.match(html,/endpoint\.value=location\.host\?`\$\{protocol\}\/\/\$\{location\.host\}`/);
});

test('HTTPSページでは安全なWSS、HTTPページではWSを使う',()=>{
 assert.match(html,/location\.protocol==='https:'\?'wss:'\s*:\s*'ws:'/);
});

test('fileプレビュー時だけlocalhost:8080へフォールバックする',()=>{
 assert.match(html,/:`\$\{protocol\}\/\/localhost:8080`/);
});

test('接続先入力欄は自動設定値を上書きできる',()=>{
 assert.match(html,/<input id="onlineUrl" value=""/);
});



test('招待URLのroom/codeパラメータから部屋番号を読み取り自動参加する',()=>{
 assert.ok(html.includes("new URLSearchParams(location.search).get('room')"));
 assert.ok(html.includes("new URLSearchParams(location.search).get('code')"));
 assert.ok(html.includes("send('join',{code:inviteRoomCode"));
});

test('招待コピーは現在の公開ページURLと部屋番号を含める',()=>{
 assert.ok(html.includes("location.origin+location.pathname+'?room='"));
 assert.ok(html.includes('招待URLをコピーしました'));
});
