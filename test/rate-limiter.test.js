'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createRateLimiter } = require('../rate-limiter');

test('ソケットごとに10秒間60メッセージまで許可する', () => {
  const limiter = createRateLimiter();
  const socket = {};
  for (let i = 0; i < 60; i++) assert.equal(limiter.allowed(socket, 'ping', 1000), true);
  assert.equal(limiter.allowed(socket, 'ping', 1000), false);
});

test('チャットは他の操作と別に10秒間8件まで許可する', () => {
  const limiter = createRateLimiter();
  const socket = {};
  for (let i = 0; i < 8; i++) assert.equal(limiter.allowed(socket, 'chat', 2000), true);
  assert.equal(limiter.allowed(socket, 'chat', 2000), false);
  assert.equal(limiter.allowed(socket, 'ping', 2000), true);
});

test('期間経過後は上限がリセットされ、別ソケットの制限に影響しない', () => {
  const limiter = createRateLimiter();
  const first = {}, second = {};
  for (let i = 0; i < 60; i++) limiter.allowed(first, 'ping', 5000);
  assert.equal(limiter.allowed(first, 'ping', 15000), true);
  assert.equal(limiter.allowed(second, 'ping', 5000), true);
});

test('時計が後退した場合も古い期間を引きずらない', () => {
  const limiter = createRateLimiter();
  const socket = {};
  for (let i = 0; i < 60; i++) limiter.allowed(socket, 'ping', 9000);
  assert.equal(limiter.allowed(socket, 'ping', 8000), true);
});
