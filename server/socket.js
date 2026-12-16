// =============================================================
// server/socket.js — ĐÁNH CỜ REALTIME QUA SOCKET.IO
// Người phụ trách: Ngô Ngọc Quốc Hoàng
// Jira: CTG-25 (socket lan truyền nước đi), CTG-26 (mất kết nối / kết nối lại),
//       CTG-27 (đầu hàng và xin hòa)
//
// Client → server:  room:enter {roomId} · move {roomId, from, to} · resign {roomId}
//                   draw:offer {roomId} · draw:answer {roomId, accept} · room:leave {roomId}
// Server → client:  lobby [rooms] · state {room} · moved {move, room} · gameover {room}
//                   draw:offered {by} · draw:declined · opponent:away {graceMs} · opponent:back · error:msg
// =============================================================
import { Server } from 'socket.io';
import { verifyToken } from './auth.js';
import config from './config.js';
import {
  events, roomState, listRooms, getRoom, colorOf, playMove, finishGame, leaveRoom,
} from './rooms.js';

const channel = (id) => `room:${id}`;

export function attachSocket(httpServer) {
  const io = new Server(httpServer, { cors: { origin: '*' } });
  const awayTimers = new Map(); // `${roomId}:${userId}` → timeout

  // Xác thực bằng JWT gửi kèm khi kết nối
  io.use((socket, next) => {
    const user = verifyToken(socket.handshake.auth?.token);
    if (!user) return next(new Error('unauthorized'));
    socket.data.user = user;
    next();
  });

  // Sự kiện từ rooms.js → phát cho client
  events.on('lobby', () => io.emit('lobby', listRooms()));
  events.on('room', (room) => io.to(channel(room.id)).emit('state', roomState(room)));
  events.on('moved', (room, move) => io.to(channel(room.id)).emit('moved', { move, room: roomState(room) }));
  events.on('gameover', (room) => {
    io.to(channel(room.id)).emit('gameover', roomState(room));
    for (const [k, t] of awayTimers) if (k.startsWith(room.id + ':')) { clearTimeout(t); awayTimers.delete(k); }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.emit('lobby', listRooms());

    const withRoom = (roomId, fn) => {
      const room = getRoom(roomId);
      if (!room) return socket.emit('error:msg', 'Không tìm thấy phòng');
      try { fn(room); } catch (e) { socket.emit('error:msg', e.message); }
    };

    // Vào kênh của phòng (cả người chơi lẫn người xem)
    socket.on('room:enter', ({ roomId } = {}) => withRoom(roomId, (room) => {
      for (const r of socket.rooms) if (r.startsWith('room:')) socket.leave(r);
      socket.join(channel(room.id));
      socket.data.roomId = room.id;
      socket.emit('state', roomState(room));
      // CTG-26: người chơi quay lại trong thời gian chờ
      const key = `${room.id}:${user.id}`;
      if (awayTimers.has(key)) {
        clearTimeout(awayTimers.get(key));
        awayTimers.delete(key);
        socket.to(channel(room.id)).emit('opponent:back');
      }
    }));

    // CTG-25: nhận nước đi, kiểm tra luật trên server rồi phát cho cả phòng
    socket.on('move', ({ roomId, from, to } = {}) => withRoom(roomId, (room) => {
      playMove(room, user, { from, to });
    }));

    // CTG-27: đầu hàng và xin hòa
    socket.on('resign', ({ roomId } = {}) => withRoom(roomId, (room) => {
      const c = colorOf(room, user.id);
      if (c && room.status === 'playing') finishGame(room, c === 'r' ? 'b' : 'r', 'resign');
    }));

    socket.on('draw:offer', ({ roomId } = {}) => withRoom(roomId, (room) => {
      const c = colorOf(room, user.id);
      if (!c || room.status !== 'playing') return;
      room.drawOffer = c;
      socket.to(channel(room.id)).emit('draw:offered', { by: c });
    }));

    socket.on('draw:answer', ({ roomId, accept } = {}) => withRoom(roomId, (room) => {
      const c = colorOf(room, user.id);
      if (!c || !room.drawOffer || room.drawOffer === c) return;
      if (accept) finishGame(room, null, 'agreement');
      else { room.drawOffer = null; socket.to(channel(room.id)).emit('draw:declined'); }
    }));

    socket.on('room:leave', ({ roomId } = {}) => withRoom(roomId, (room) => {
      leaveRoom(room, user);
      socket.leave(channel(room.id));
      socket.data.roomId = null;
    }));

    // CTG-26: mất kết nối → chờ một lúc, không quay lại thì xử thua
    socket.on('disconnect', async () => {
      const roomId = socket.data.roomId;
      const room = roomId && getRoom(roomId);
      if (!room || room.status !== 'playing') return;
      const c = colorOf(room, user.id);
      if (!c) return;
      const sockets = await io.in(channel(room.id)).fetchSockets();
      if (sockets.some((s) => s.data.user?.id === user.id)) return; // còn tab khác đang mở
      io.to(channel(room.id)).emit('opponent:away', { graceMs: config.reconnectGraceMs, color: c });
      const key = `${room.id}:${user.id}`;
      awayTimers.set(key, setTimeout(() => {
        awayTimers.delete(key);
        finishGame(room, c === 'r' ? 'b' : 'r', 'disconnect');
      }, config.reconnectGraceMs));
    });
  });

  return io;
}

export default attachSocket;
