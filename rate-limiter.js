'use strict';

const WINDOW_MS = 10000;
const MAX_MESSAGES = 60;
const MAX_CHAT_PER_WINDOW = 8;

function createRateLimiter(options = {}) {
  const windowMs = options.windowMs ?? WINDOW_MS;
  const maxMessages = options.maxMessages ?? MAX_MESSAGES;
  const maxChat = options.maxChat ?? MAX_CHAT_PER_WINDOW;
  const buckets = new WeakMap();

  function allowed(socket, type, now = Date.now()) {
    if ((typeof socket !== 'object' && typeof socket !== 'function') || socket === null) {
      throw new TypeError('socket must be an object');
    }
    let bucket = buckets.get(socket);
    if (!bucket || now - bucket.start >= windowMs || now < bucket.start) {
      bucket = { start: now, count: 0, chat: 0 };
    }
    bucket.count += 1;
    if (type === 'chat') bucket.chat += 1;
    buckets.set(socket, bucket);
    return bucket.count <= maxMessages && (type !== 'chat' || bucket.chat <= maxChat);
  }

  return { allowed };
}

module.exports = { createRateLimiter, WINDOW_MS, MAX_MESSAGES, MAX_CHAT_PER_WINDOW };
