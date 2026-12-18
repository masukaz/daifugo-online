const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { checkEnvironment } = require('../scripts/preflight');

function makeProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'daifugo-preflight-'));
  fs.mkdirSync(path.join(dir, 'public', 'assets'), { recursive: true });
  for (const file of ['index.html', 'online-client.js', 'assets/beat.jpeg',
    'assets/kiba.jpeg', 'assets/yuumi.jpeg', 'assets/masukazu.jpeg']) {
    fs.writeFileSync(path.join(dir, 'public', file), 'x');
  }
  return dir;
}

test('preflight reports all required public assets and writable data directory', () => {
  const projectDir = makeProject();
  const report = checkEnvironment({ projectDir, dataDir: path.join(projectDir, 'data') });
  assert.equal(report.results.find(x => x.name === '公開ファイル・アバター').ok, true);
  assert.equal(report.results.find(x => x.name === 'スナップショット保存先').ok, true);
  fs.rmSync(projectDir, { recursive: true, force: true });
});

test('preflight identifies missing public assets', () => {
  const projectDir = makeProject();
  fs.unlinkSync(path.join(projectDir, 'public', 'assets', 'beat.jpeg'));
  const report = checkEnvironment({ projectDir, dataDir: path.join(projectDir, 'data') });
  const assets = report.results.find(x => x.name === '公開ファイル・アバター');
  assert.equal(assets.ok, false);
  assert.match(assets.detail, /beat\.jpeg/);
  fs.rmSync(projectDir, { recursive: true, force: true });
});

test('preflight validates PORT', () => {
  const projectDir = makeProject();
  const previous = process.env.PORT;
  process.env.PORT = '70000';
  const report = checkEnvironment({ projectDir, dataDir: path.join(projectDir, 'data') });
  assert.equal(report.results.find(x => x.name === 'PORT').ok, false);
  if (previous === undefined) delete process.env.PORT;
  else process.env.PORT = previous;
  fs.rmSync(projectDir, { recursive: true, force: true });
});
