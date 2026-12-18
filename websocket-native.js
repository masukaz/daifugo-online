// Minimal RFC 6455 server for this game's text-message protocol.
// Uses only Node.js built-ins; supports masked client text, ping/pong and close frames.
'use strict';
const crypto = require('node:crypto');
const EventEmitter = require('node:events');
const { TextDecoder } = require('node:util');

const OPEN = 1, CLOSING = 2, CLOSED = 3;
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function frame(opcode, payload = Buffer.alloc(0)) {
  payload = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  let header;
  if (payload.length < 126) {
    header = Buffer.from([0x80 | opcode, payload.length]);
  } else if (payload.length <= 0xffff) {
    header = Buffer.alloc(4); header[0] = 0x80 | opcode; header[1] = 126; header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10); header[0] = 0x80 | opcode; header[1] = 127; header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  return Buffer.concat([header, payload]);
}

class NativeWebSocket extends EventEmitter {
  constructor(socket, maxPayload) {
    super();
    this._socket = socket;
    this._buffer = Buffer.alloc(0);
    this._maxPayload = maxPayload;
    this._fragmentOpcode = null;
    this._fragments = [];
    this._fragmentBytes = 0;
    this.readyState = OPEN;
    this.isAlive = true;
    socket.on('data', chunk => this._consume(chunk));
    socket.on('close', () => this._finish());
    socket.on('error', error => this.emit('error', error));
  }
  send(data) {
    if (this.readyState !== OPEN) throw new Error('WebSocket is not open');
    this._socket.write(frame(1, Buffer.from(String(data))));
  }
  ping(data = Buffer.alloc(0)) {
    if (this.readyState !== OPEN) return;
    this._socket.write(frame(9, data));
  }
  close(code = 1000, reason = '') {
    if (this.readyState >= CLOSING) return;
    this.readyState = CLOSING;
    const text = Buffer.from(String(reason));
    const payload = Buffer.alloc(Math.min(125, 2 + text.length));
    payload.writeUInt16BE(code, 0); text.copy(payload, 2, 0, payload.length - 2);
    this._socket.end(frame(8, payload));
    const timer = setTimeout(() => this._socket.destroy(), 1000); timer.unref?.();
  }
  terminate() { this.readyState = CLOSED; this._socket.destroy(); }
  _finish() {
    if (this.readyState === CLOSED) return;
    this.readyState = CLOSED; this.emit('close');
  }
  _consume(chunk) {
    this._buffer = Buffer.concat([this._buffer, chunk]);
    while (this._buffer.length >= 2) {
      const a = this._buffer[0], b = this._buffer[1];
      const fin = !!(a & 0x80), opcode = a & 0x0f, masked = !!(b & 0x80);
      let length = b & 0x7f, offset = 2;
      if (!masked || (a & 0x70)) return this.close(1002, 'protocol error');
      if (length === 126) { if (this._buffer.length < 4) return; length = this._buffer.readUInt16BE(2); offset = 4; }
      else if (length === 127) {
        if (this._buffer.length < 10) return;
        const big = this._buffer.readBigUInt64BE(2);
        if (big > BigInt(this._maxPayload)) return this.close(1009, 'payload too large');
        length = Number(big); offset = 10;
      }
      const control = opcode >= 8;
      if (control && (!fin || length > 125)) return this.close(1002, 'invalid control frame');
      if (length > this._maxPayload || this._fragmentBytes + length > this._maxPayload) return this.close(1009, 'payload too large');
      if (this._buffer.length < offset + 4 + length) return;
      const mask = this._buffer.subarray(offset, offset + 4); offset += 4;
      const payload = Buffer.from(this._buffer.subarray(offset, offset + length));
      this._buffer = this._buffer.subarray(offset + length);
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];

      if (opcode === 8) {
        if (payload.length === 1) return this.close(1002, 'invalid close frame');
        if (payload.length >= 2) {
          const code = payload.readUInt16BE(0);
          if (code < 1000 || [1004,1005,1006,1015].includes(code) || code >= 5000) return this.close(1002, 'invalid close code');
          try { new TextDecoder('utf-8', { fatal: true }).decode(payload.subarray(2)); }
          catch { return this.close(1007, 'invalid close reason'); }
        }
        if (this.readyState === OPEN) this._socket.end(frame(8, payload));
        this._finish(); return;
      }
      if (opcode === 9) { this._socket.write(frame(10, payload)); continue; }
      if (opcode === 10) { this.emit('pong', payload); continue; }
      if (opcode === 1 || opcode === 2) {
        if (this._fragmentOpcode !== null) return this.close(1002, 'interleaved data message');
        if (fin) {
          if (opcode === 2) return this.close(1003, 'binary unsupported');
          try { new TextDecoder('utf-8', { fatal: true }).decode(payload); }
          catch { return this.close(1007, 'invalid utf8'); }
          this.emit('message', payload, false);
        } else {
          if (opcode === 2) return this.close(1003, 'binary unsupported');
          this._fragmentOpcode = opcode; this._fragments = [payload]; this._fragmentBytes = payload.length;
        }
      } else if (opcode === 0) {
        if (this._fragmentOpcode === null) return this.close(1002, 'unexpected continuation');
        this._fragments.push(payload); this._fragmentBytes += payload.length;
        if (fin) {
          const message = Buffer.concat(this._fragments, this._fragmentBytes);
          this._fragmentOpcode = null; this._fragments = []; this._fragmentBytes = 0;
          try { new TextDecoder('utf-8', { fatal: true }).decode(message); }
          catch { return this.close(1007, 'invalid utf8'); }
          this.emit('message', message, false);
        }
      } else return this.close(1002, 'unsupported opcode');
    }
  }
}

class WebSocketServer extends EventEmitter {
  constructor({ server, maxPayload = 16 * 1024 * 1024, verifyClient } = {}) {
    super();
    this.clients = new Set();
    this.maxPayload = maxPayload;
    this._upgrade = (req, socket, head) => {
      const key = req.headers['sec-websocket-key'];
      const version = req.headers['sec-websocket-version'];
      const validKey = typeof key === 'string' && Buffer.from(key, 'base64').length === 16;
      if (req.headers.upgrade?.toLowerCase() !== 'websocket' ||
          !String(req.headers.connection || '').toLowerCase().split(/,\s*/).includes('upgrade') ||
          version !== '13' || !validKey) {
        socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
        socket.destroy(); return;
      }
      if (typeof verifyClient === 'function') {
        let accepted = false;
        try { verifyClient({ origin: req.headers.origin, req, secure: !!req.socket.encrypted }, ok => { accepted = !!ok; }); }
        catch { accepted = false; }
        if (!accepted) {
          socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return;
        }
      }
      const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
      socket.write([
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '\r\n'
      ].join('\r\n'));
      const ws = new NativeWebSocket(socket, this.maxPayload);
      this.clients.add(ws);
      ws.on('close', () => this.clients.delete(ws));
      this.emit('connection', ws, req);
      if (head?.length) ws._consume(head);
    };
    server.on('upgrade', this._upgrade);
  }
  close(callback) {
    for (const ws of this.clients) ws.close(1001, 'server shutdown');
    if (callback) callback();
  }
}
module.exports = { WebSocketServer, NativeWebSocket, WebSocket: { OPEN } };
