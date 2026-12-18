#!/usr/bin/env node
'use strict';
const path = require('node:path');

function checkIntegrationDependency(projectDir = path.resolve(__dirname, '..')) {
  try {
    const resolved = require.resolve('ws', { paths: [projectDir] });
    return { ok: true, resolved };
  } catch {
    return {
      ok: false,
      message: '実WebSocket統合テストには ws が必要です。プロジェクト直下で npm install を実行してください。'
    };
  }
}

if (require.main === module) {
  const result = checkIntegrationDependency();
  if (!result.ok) {
    console.error('INTEGRATION BLOCKED: ' + result.message);
    process.exitCode = 1;
  } else {
    console.log('INTEGRATION READY: ws -> ' + result.resolved);
  }
}
module.exports = { checkIntegrationDependency };
