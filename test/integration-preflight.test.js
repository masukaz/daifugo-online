const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { checkIntegrationDependency } = require('../scripts/integration-preflight');

test('実通信テストの依存関係がない場合は明確な案内を返す', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'daifugo-ws-missing-'));
  const result = checkIntegrationDependency(dir);
  assert.equal(result.ok, false);
  assert.match(result.message, /npm install/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('ws が存在する場合は解決先を返す', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'daifugo-ws-present-'));
  const moduleDir = path.join(dir, 'node_modules', 'ws');
  fs.mkdirSync(moduleDir, { recursive: true });
  fs.writeFileSync(path.join(moduleDir, 'index.js'), 'module.exports = {};');
  const result = checkIntegrationDependency(dir);
  assert.equal(result.ok, true);
  assert.match(result.resolved, /node_modules[\\/]ws/);
  fs.rmSync(dir, { recursive: true, force: true });
});
