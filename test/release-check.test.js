'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

test('release check passes for the prepared deployment bundle', () => {
  const script = path.join(__dirname, '..', 'scripts', 'release-check.js');
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /永続データ領域/);
  assert.match(result.stdout, /公開用ファイル一式を確認しました/);
});
