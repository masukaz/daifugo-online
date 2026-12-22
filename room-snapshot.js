'use strict';

function serializeRooms(rooms, now = Date.now()) {
  return [...rooms.values()].map(room => {
    // Runtime timers are process-local handles and cannot be JSON-snapshotted.
    // In particular, CPU turn timers contain circular Node.js timer references.
    const { cpuTimer, ...persistedRoom } = room;
    return {
      ...persistedRoom,
      players: [...room.players.values()].map(player => ({
        ...player,
        ws: null,
        connected: false,
        disconnectedAt: player.connected ? now : (player.disconnectedAt || now)
      }))
    };
  });
}

function restoreRooms(rows, now = Date.now()) {
  if (!Array.isArray(rows)) throw new TypeError('Room snapshot must be an array');
  const restored = new Map();
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    if (typeof raw.code !== 'string' || !/^\\d{6}$/.test(raw.code)) continue;
    if (!Array.isArray(raw.players) || raw.players.length > 4) continue;
    if (raw.players.some(p => !p || typeof p !== 'object' ||
      typeof p.id !== 'string' || !p.id || !Number.isInteger(p.seat) ||
      p.seat < 0 || p.seat > 3)) continue;
    const ids = new Set(raw.players.map(p => p.id));
    const seats = new Set(raw.players.map(p => p.seat));
    if (ids.size !== raw.players.length || seats.size !== raw.players.length) continue;
    const room = {
      ...raw,
      players: new Map(raw.players.map(player => [player.id, {
        ...player,
        ws: null,
        connected: !!player.isCpu,
        disconnectedAt: player.isCpu ? null : now
      }]))
    };
    restored.set(room.code, room);
  }
  return restored;
}

module.exports = { serializeRooms, restoreRooms };
