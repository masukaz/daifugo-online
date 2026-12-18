#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const checks = [
  ['package.json', 'package.json'],
  ['起動スクリプト', 'server.js'],
  ['Docker設定', 'Dockerfile'],
  ['Render設定', 'render.yaml'],
  ['CI設定', '.github/workflows/ci.yml'],
  ['公開画面', 'public/index.html'],
  ['オンライン通信', 'public/online-client.js'],
  ['本番確認スクリプト', 'scripts/production-smoke.js'],
  ['ヘルスチェック実装', 'http-handler.js']
];
let failed = false;
console.log('大富豪オンライン 公開準備チェック');
for (const [label, relative] of checks) {
  const ok = fs.existsSync(path.join(root, relative));
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label} (${relative})`);
  if (!ok) failed = true;
}
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const major = Number((pkg.engines?.node || '').match(/\d+/)?.[0] || 0);
const nodeOk = major >= 22;
console.log(`${nodeOk ? 'PASS' : 'FAIL'} Node.js要件 (${pkg.engines?.node || '未設定'})`);
if (!nodeOk) failed = true;
const render = fs.readFileSync(path.join(root, 'render.yaml'), 'utf8');
for (const [label, pattern] of [
  ['単一インスタンス', /numInstances:\s*1/],
  ['ヘルスチェック', /healthCheckPath:\s*\/health/],
  ['永続データ領域', /mountPath:\s*\/var\/data/],
  ['データ保存先', /key:\s*DATA_DIR[\s\S]*?value:\s*\/var\/data/]
]) {
  const ok = pattern.test(render);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
  if (!ok) failed = true;
}
if (failed) {
  console.error('\n不足があります。公開前に修正してください。');
  process.exitCode = 1;
} else {
  console.log('\n公開用ファイル一式を確認しました。アカウント上の公開操作と実機確認は別途必要です。');
}
