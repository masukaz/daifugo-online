'use strict';

function electHost(room) {
  const connected = [...room.players.values()]
    .filter(player => player.connected)
    .sort((a, b) => a.seat - b.seat);
  const next = connected[0] || [...room.players.values()].sort((a,b)=>a.seat-b.seat)[0];
  room.hostId = next?.id || null;
  return room.hostId;
}

function markDisconnected(room, playerId, now = Date.now()) {
  const player = room.players.get(playerId);
  if (!player) return null;
  player.connected = false;
  player.ws = null;
  player.disconnectedAt = now;
  const hostChanged = room.hostId === playerId;
  if (hostChanged) electHost(room);
  return { disconnectedAt: now, hostChanged, hostId: room.hostId };
}

function expireDisconnected(room, playerId, expectedAt, now = Date.now()) {
  const player = room.players.get(playerId);
  if (!player || player.connected || player.disconnectedAt !== expectedAt || now - expectedAt < 180000) {
    return { expired: false, removed: false, empty: room.players.size === 0 };
  }
  const wasHost = room.hostId === playerId;
  room.players.delete(playerId);
  if (wasHost) electHost(room);
  return { expired: true, removed: true, empty: room.players.size === 0, hostId: room.hostId };
}


function sweepExpired(room, now = Date.now()) {
  const removed = [];
  for (const [id, player] of room.players) {
    if (!player.connected && player.disconnectedAt && now - player.disconnectedAt >= 180000) {
      room.players.delete(id);
      removed.push(id);
    }
  }
  const hostRemoved = removed.includes(room.hostId);
  if (hostRemoved) electHost(room);
  return { removed, empty: room.players.size === 0, hostChanged: hostRemoved, hostId: room.hostId };
}

function canStart(room) {
  if (room.status !== 'waiting') return false;
  const active = [...room.players.values()].filter(player => player.connected);
  return active.length === room.maxPlayers && active.every(player => player.ready === true);
}

function canLeave(room) {
  return room.status !== 'playing' || !!room.game?.roundOver;
}

module.exports = { electHost, markDisconnected, expireDisconnected, sweepExpired, canLeave, canStart };

