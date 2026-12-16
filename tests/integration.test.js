// =============================================================
// tests/integration.test.js — KIỂM THỬ TÍCH HỢP TOÀN HỆ THỐNG
// Người phụ trách: Phạm Duy Khánh
// Jira: CTG-7 (kiểm thử tích hợp) — tương ứng IT-01, IT-02, IT-03, IT-04, IT-05 trong hồ sơ QLDA
// Chạy: npm test
// =============================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cotuong-')), 'db.json');
const { startServer } = await import('../server/index.js');
const { io: connect } = await import('socket.io-client');

const server = await startServer(0);
const base = `http://127.0.0.1:${server.address().port}`;
const api = async (method, url, body, token) => {
  const r = await fetch(base + url, {
    method, redirect: 'manual',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, headers: r.headers };
};
const once = (sock, ev) => new Promise((res) => sock.once(ev, res));

async function makeUser(name) {
  const reg = await api('POST', '/api/auth/register', { username: name, email: `${name}@test.vn`, password: 'matkhau1' });
  assert.equal(reg.status, 201);
  const notYet = await api('POST', '/api/auth/login', { login: name, password: 'matkhau1' });
  assert.equal(notYet.status, 403, 'chưa kích hoạt thì không đăng nhập được');
  const act = await fetch(reg.json.devLink, { redirect: 'manual' });
  assert.equal(act.status, 302);
  const login = await api('POST', '/api/auth/login', { login: name, password: 'matkhau1' });
  assert.equal(login.status, 200);
  return login.json.token;
}

test('IT-01/02: đăng ký → kích hoạt → đăng nhập → quên mật khẩu', async () => {
  const t = await makeUser('khanh');
  const me = await api('GET', '/api/auth/me', null, t);
  assert.equal(me.json.user.username, 'khanh');
  const f = await api('POST', '/api/auth/forgot', { email: 'khanh@test.vn' });
  const token = new URL(f.json.devLink).searchParams.get('reset');
  assert.equal((await api('POST', '/api/auth/reset', { token, password: 'moi123456' })).status, 200);
  assert.equal((await api('POST', '/api/auth/login', { login: 'khanh', password: 'moi123456' })).status, 200);
});

test('IT-03/04/05: tạo phòng → vào phòng → đánh online → đầu hàng → lưu lịch sử', async () => {
  const tRed = await makeUser('hoang');
  const tBlack = await makeUser('nhan');
  const created = await api('POST', '/api/rooms', { name: 'Phòng test', minutes: 5 }, tRed);
  assert.equal(created.json.color, 'r');
  const roomId = created.json.room.id;

  const red = connect(base, { auth: { token: tRed } });
  const black = connect(base, { auth: { token: tBlack } });
  await Promise.all([once(red, 'connect'), once(black, 'connect')]);
  red.emit('room:enter', { roomId });
  await once(red, 'state');

  const joined = await api('POST', `/api/rooms/${roomId}/join`, null, tBlack);
  assert.equal(joined.json.color, 'b');
  assert.equal(joined.json.room.status, 'playing');
  black.emit('room:enter', { roomId });
  await once(black, 'state');

  // Đen đi sai lượt → báo lỗi
  black.emit('move', { roomId, from: { x: 1, y: 7 }, to: { x: 4, y: 7 } });
  assert.match(await once(black, 'error:msg'), /lượt/);

  // Đỏ: Pháo 2-5 → bên Đen nhận được nước đi
  const got = once(black, 'moved');
  red.emit('move', { roomId, from: { x: 1, y: 2 }, to: { x: 4, y: 2 } });
  const { move, room } = await got;
  assert.equal(move.notation, 'Pháo 8-5');
  assert.equal(room.turn, 'b');
  assert.ok(room.clock.black <= 5 * 60000);

  const board = await api('GET', `/api/rooms/${roomId}/board`, null, tRed);
  assert.equal(board.json.pieces.length, 32);

  const over = once(red, 'gameover');
  black.emit('resign', { roomId });
  const final = await over;
  assert.deepEqual(final.result, { winner: 'r', reason: 'resign' });

  const hist = await api('GET', '/api/history', null, tRed);
  assert.equal(hist.json.games.length, 1);
  assert.equal(hist.json.games[0].winner, 'r');
  red.close(); black.close();
});

test('IT-06: lưu ván chơi với máy (server kiểm tra lại nước đi)', async () => {
  const t = await makeUser('khai');
  const ok = await api('POST', '/api/history', { moves: [{ from: { x: 1, y: 2 }, to: { x: 4, y: 2 } }], level: 'hard', winner: 'b', reason: 'resign' }, t);
  assert.equal(ok.status, 201);
  const bad = await api('POST', '/api/history', { moves: [{ from: { x: 0, y: 0 }, to: { x: 5, y: 5 } }] }, t);
  assert.equal(bad.status, 400);
});

test.after(() => { server.close(); setTimeout(() => process.exit(0), 100); });
