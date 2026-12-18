'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const docker=fs.readFileSync(path.join(__dirname,'../Dockerfile'),'utf8');
const render=fs.readFileSync(path.join(__dirname,'../render.yaml'),'utf8');
const pkg=require('../package.json');

test('Dockerイメージはhealth endpointを定期確認する',()=>{
 assert.match(docker,/HEALTHCHECK --interval=30s/);
 assert.match(docker,/127\.0\.0\.1:8080\/health/);
});

test('Renderは単一インスタンスと永続ディスクを使う',()=>{
 assert.match(render,/numInstances:\s*1/);
 assert.match(render,/mountPath:\s*\/var\/data/);
 assert.match(render,/healthCheckPath:\s*\/health/);
});

test('本番起動とWebSocket統合テストのコマンドを定義する',()=>{
 assert.equal(pkg.scripts.start,'node server.js');
 assert.match(pkg.scripts['test:integration'],/server\.integration\.test\.js/);
 assert.equal(pkg.dependencies.ws,'^8.18.0');
});


test('公開後のHTTPスモークテストを提供する',()=>{
 const fs=require('node:fs');
 const smoke=fs.readFileSync(path.join(__dirname,'../scripts/production-smoke.js'),'utf8');
 assert.match(smoke,/\/health/);
 assert.match(smoke,/\/online-client\.js/);
 assert.match(smoke,/\/assets\/beat\.jpeg/);
 assert.match(smoke,/AbortSignal\.timeout/);
});


test('公開スモークテストはWebSocketのhelloとping/pongを確認する',()=>{
 const smoke=fs.readFileSync(path.join(__dirname,'../scripts/production-smoke.js'),'utf8');
 assert.match(smoke,/new WebSocket\(endpoint\)/);
 assert.match(smoke,/packet\.type==='hello'/);
 assert.match(smoke,/type:'ping'/);
 assert.match(smoke,/packet\.type==='pong'/);
 assert.match(smoke,/wss:/);
});
