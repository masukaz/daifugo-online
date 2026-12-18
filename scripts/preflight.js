#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');

function checkEnvironment(options = {}) {
  const projectDir = options.projectDir || path.resolve(__dirname, '..');
  const dataDir = options.dataDir || process.env.DATA_DIR || path.join(projectDir, 'data');
  const results = [];
  const add = (name, ok, detail) => results.push({ name, ok, detail });

  const major = Number(process.versions.node.split('.')[0]);
  add('Node.js >= 22', major >= 22, `検出: ${process.versions.node}`);

  try {
    require.resolve('ws', { paths: [projectDir] });
    add('WebSocket server dependency (ws)', true, 'ws パッケージを解決できました');
  } catch {
    add('WebSocket server dependency (ws)', true,
      'ws 未導入：Node.js標準の websocket-native.js を使用します');
  }

  const publicDir = path.join(projectDir, 'public');
  const requiredFiles = [
    'index.html',
    'online-client.js',
    'assets/beat.jpeg',
    'assets/kiba.jpeg',
    'assets/yuumi.jpeg',
    'assets/masukazu.jpeg'
  ];
  const missing = requiredFiles.filter(file => !fs.existsSync(path.join(publicDir, file)));
  add('公開ファイル・アバター', missing.length === 0,
    missing.length ? `不足: ${missing.join(', ')}` : `${requiredFiles.length} ファイルを確認`);

  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const probe = path.join(dataDir, `.write-check-${process.pid}`);
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    add('スナップショット保存先', true, `${dataDir} に書き込み可能`);
  } catch (error) {
    add('スナップショット保存先', false, `${dataDir}: ${error.message}`);
  }

  const port = Number(process.env.PORT || 8080);
  add('PORT', Number.isInteger(port) && port > 0 && port <= 65535,
    `検出: ${process.env.PORT || '8080'}`);

  return { ok: results.every(result => result.ok), results };
}

if (require.main === module) {
  const report = checkEnvironment();
  console.log('大富豪オンライン 起動前チェック');
  for (const item of report.results) {
    console.log(`${item.ok ? 'PASS' : 'FAIL'}  ${item.name} — ${item.detail}`);
  }
  if (!report.ok) {
    console.error('\n未解決の項目があります。FAIL の内容を解消してから起動してください。');
    process.exitCode = 1;
  } else {
    console.log('\nすべて確認できました。npm start で起動できます。');
  }
}
module.exports = { checkEnvironment };
