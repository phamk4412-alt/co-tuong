// =============================================================
// server/rooms.js — QUẢN LÝ PHÒNG CHƠI
// Người phụ trách: Ngô Ngọc Quốc Hoàng
// Jira: CTG-20 (API tạo / vào / rời phòng), CTG-21 (API trả về bàn cờ cho từng phòng)
//
// GET  /api/rooms                 danh sách phòng
// POST /api/rooms                 { name, minutes }  tạo phòng
// POST /api/rooms/:id/join        vào phòng (tự nhận màu còn trống)
// POST /api/rooms/:id/leave       rời phòng (đang chơi thì tính là đầu hàng)
// GET  /api/rooms/:id/board       bàn cờ hiện tại của phòng
// =============================================================
import express from 'express';
import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import { Xiangqi } from '../shared/xiangqi.js';
import { GameClock } from './clock.js';
import { requireAuth } from './auth.js';
import { publicUser } from './db.js';
import { saveGame } from './history.js';
import config from './config.js';

export const events = new EventEmitter(); // socket.js lắng nghe để phát cho client
const rooms = new Map();

const shortId = () => crypto.randomBytes(3).toString('hex').toUpperCase();
const colorOf = (room, userId) =>
  room.players.r?.id === userId ? 'r' : room.players.b?.id === userId ? 'b' : null;

export function roomState(room) {
  return {
    id: room.id,
    name: room.name,
    minutes: room.timeMs / 60000,
    status: room.status,              // waiting | playing | finished
    players: { red: room.players.r, black: room.players.b },
    fen: room.game.fen(),
    turn: room.game.turn,
    lastMove: room.game.history.at(-1) || null,
    moves: room.game.history.map((h) => h.notation),
    check: room.status === 'playing' && room.game.inCheck(),
    clock: room.clock.snapshot(),
    result: room.result,
    drawOffer: room.drawOffer,
  };
}

const summary = (room) => ({
  id: room.id, name: room.name, minutes: room.timeMs / 60000, status: room.status,
  red: room.players.r?.username || null, black: room.players.b?.username || null,
});

export const listRooms = () => [...rooms.values()].filter((r) => r.status !== 'finished').map(summary);
export const getRoom = (id) => rooms.get(String(id).toUpperCase());
export { colorOf };

export function createRoom(user, { name, minutes } = {}) {
  const id = shortId();
  const timeMs = Math.min(60, Math.max(1, Number(minutes) || config.defaultClockMs / 60000)) * 60000;
  const room = {
    id,
    name: (name || `Phòng của ${user.username}`).slice(0, 40),
    timeMs,
    players: { r: null, b: null },
    game: new Xiangqi(),
    status: 'waiting',
    result: null,
    drawOffer: null,
    createdAt: Date.now(),
    startedAt: null,
  };
  room.clock = new GameClock(timeMs, (color) =>
    finishGame(room, color === 'r' ? 'b' : 'r', 'timeout'));
  rooms.set(id, room);
  events.emit('lobby');
  return room;
}

export function joinRoom(room, user) {
  const existing = colorOf(room, user.id);
  if (existing) return existing;
  if (room.status !== 'waiting') throw new Error('Phòng đã đủ người');
  const color = !room.players.r ? 'r' : 'b';
  room.players[color] = publicUser(user);
  if (room.players.r && room.players.b) {
    room.status = 'playing';
    room.startedAt = Date.now();
    room.clock.start('r'); // Đỏ đi trước
  }
  events.emit('room', room);
  events.emit('lobby');
  return color;
}

export function leaveRoom(room, user) {
  const color = colorOf(room, user.id);
  if (!color) return;
  if (room.status === 'playing') return finishGame(room, color === 'r' ? 'b' : 'r', 'resign');
  if (room.status === 'waiting') {
    room.players[color] = null;
    if (!room.players.r && !room.players.b) rooms.delete(room.id);
    else events.emit('room', room);
    events.emit('lobby');
  }
}

// Áp một nước đi (được socket.js gọi). Trả về kết quả hoặc ném lỗi.
export function playMove(room, user, move) {
  if (room.status !== 'playing') throw new Error('Ván cờ chưa bắt đầu hoặc đã kết thúc');
  const color = colorOf(room, user.id);
  if (color !== room.game.turn) throw new Error('Chưa tới lượt bạn');
  const result = room.game.move(move);
  if (!result) throw new Error('Nước đi không hợp lệ');
  room.drawOffer = null;
  room.clock.switchTo(room.game.turn);
  events.emit('moved', room, result);
  if (result.status.over) finishGame(room, result.status.winner, result.status.reason);
  return result;
}

export function finishGame(room, winner, reason) {
  if (room.status === 'finished') return;
  room.status = 'finished';
  room.clock.stop();
  room.result = { winner, reason };
  saveGame({
    red: room.players.r, black: room.players.b, mode: 'online', roomId: room.id,
    moves: room.game.history.map((h) => ({ from: h.from, to: h.to, notation: h.notation })),
    winner, reason, startedAt: room.startedAt, endedAt: Date.now(),
  });
  events.emit('gameover', room);
  events.emit('lobby');
  // dọn phòng sau 10 phút
  setTimeout(() => rooms.delete(room.id), 10 * 60 * 1000).unref();
}

// ---------- REST API ----------
const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => res.json({ rooms: listRooms() }));

router.post('/', (req, res) => {
  const room = createRoom(req.user, req.body || {});
  const color = joinRoom(room, req.user);
  res.status(201).json({ room: roomState(room), color });
});

router.post('/:id/join', (req, res) => {
  const room = getRoom(req.params.id);
  if (!room) return res.status(404).json({ error: 'Không tìm thấy phòng' });
  try {
    const color = joinRoom(room, req.user);
    res.json({ room: roomState(room), color });
  } catch (e) {
    res.status(409).json({ error: e.message });
  }
});

router.post('/:id/leave', (req, res) => {
  const room = getRoom(req.params.id);
  if (room) leaveRoom(room, req.user);
  res.json({ ok: true });
});

// CTG-21: trả về bàn cờ của phòng
router.get('/:id/board', (req, res) => {
  const room = getRoom(req.params.id);
  if (!room) return res.status(404).json({ error: 'Không tìm thấy phòng' });
  res.json({ ...roomState(room), pieces: room.game.pieces() });
});

export default router;
