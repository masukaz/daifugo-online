'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { createHttpHandler } = require('../http-handler');

async function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'daifugo-http-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<h1>Daifugo</h1>');
  fs.writeFileSync(path.join(dir, 'client.js'), 'window.ok=true;');
  fs.writeFileSync(path.join(dir, 'avatar.jpeg'), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  const outside = path.join(os.tmpdir(), `daifugo-outside-${process.pid}-${Date.now()}.txt`);
  fs.writeFileSync(outside, 'private-file');
  try { fs.symlinkSync(outside, path.join(dir, 'outside-link.txt')); } catch {}
  t.after(() => { try { fs.unlinkSync(outside); } catch {} });
  const server = http.createServer(createHttpHandler({
    publicDir: dir,
    getHealth: () => ({ ok: true, rooms: 2, players: 7 })
  }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return `http://127.0.0.1:${server.address().port}`;
}
async function request(base, pathname, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request(base + pathname, { method }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({
        status: res.statusCode, headers: res.headers,
        body: Buffer.concat(chunks).toString()
      }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('トップページとJavaScriptを正しいMIMEタイプで配信する', async t => {
  const base = await fixture(t);
  const page = await request(base, '/');
  assert.equal(page.status, 200);
  assert.equal(page.headers['content-type'], 'text/html; charset=utf-8');
  assert.match(page.body, /Daifugo/);
  const js = await request(base, '/client.js');
  assert.match(js.headers['content-type'], /javascript/);
  assert.match(js.headers['x-content-type-options'], /nosniff/);
  assert.equal(js.headers['referrer-policy'], 'no-referrer');
  assert.match(js.headers['content-security-policy'], /frame-ancestors 'none'/);
});

test('アバター画像はimage/jpegとして配信する', async t => {
  const base = await fixture(t);
  const image = await request(base, '/avatar.jpeg');
  assert.equal(image.status, 200);
  assert.equal(image.headers['content-type'], 'image/jpeg');
  assert.equal(Number(image.headers['content-length']), 4);
});

test('healthは稼働状況を返しHEADでは本文を返さない', async t => {
  const base = await fixture(t);
  const health = await request(base, '/health');
  assert.deepEqual(JSON.parse(health.body), { ok: true, rooms: 2, players: 7 });
  assert.equal(health.headers['cache-control'], 'no-store');
  const head = await request(base, '/health', 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
});

test('POSTなどのメソッドを拒否する', async t => {
  const base = await fixture(t);
  const response = await request(base, '/', 'POST');
  assert.equal(response.status, 405);
  assert.equal(response.headers.allow, 'GET, HEAD');
});

test('公開ディレクトリ外へのパストラバーサルを拒否する', async t => {
  const base = await fixture(t);
  const response = await request(base, '/..%2f..%2fetc%2fpasswd');
  assert.equal(response.status, 403);
});

test('存在しないファイルは404、HEADでは本文を返さない', async t => {
  const base = await fixture(t);
  const missing = await request(base, '/missing.txt');
  assert.equal(missing.status, 404);
  const head = await request(base, '/missing.txt', 'HEAD');
  assert.equal(head.status, 404);
  assert.equal(head.body, '');
});

test('public配下のシンボリックリンク経由でも公開ディレクトリ外を読めない', async t => {
  const base = await fixture(t);
  const response = await request(base, '/outside-link.txt');
  if (response.status === 404) return; // Symlink creation may be unavailable on restricted platforms.
  assert.equal(response.status, 403);
  assert.doesNotMatch(response.body, /private-file/);
});
