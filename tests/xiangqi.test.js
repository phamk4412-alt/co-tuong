// =============================================================
// tests/xiangqi.test.js — TEST CASE LUẬT CỜ VÀ AI
// Người phụ trách: Trần Quang Khải
// Jira: CTG-50 (viết test case và test các chức năng)
// Chạy: npm test
// =============================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import { Xiangqi, START_FEN, RED, BLACK } from '../shared/xiangqi.js';
import { bestMove } from '../shared/ai.js';

const mv = (fx, fy, tx, ty) => ({ from: { x: fx, y: fy }, to: { x: tx, y: ty } });

test('thế cờ ban đầu: 32 quân, Đỏ đi trước, 44 nước hợp lệ', () => {
  const g = new Xiangqi();
  assert.equal(g.pieces().length, 32);
  assert.equal(g.turn, RED);
  assert.equal(g.legalMoves().length, 44);
  assert.equal(g.fen(), START_FEN);
});

test('Tướng chỉ đi trong cung', () => {
  const g = new Xiangqi('4k4/9/9/9/9/9/9/9/9/3K5 w');
  const ms = g.movesFrom(3, 0).map((m) => `${m.to.x},${m.to.y}`).sort();
  // không ra ngoài cung (x=2); (4,0) bị cấm vì hai tướng đối mặt trên cột 4
  assert.deepEqual(ms, ['3,1']);
});

test('Hai tướng không được đối mặt', () => {
  const g = new Xiangqi('4k4/9/9/9/9/9/9/9/9/3K5 w');
  assert.equal(g.isLegal(mv(3, 0, 4, 0)), false);
});

test('Sĩ đi chéo trong cung', () => {
  const g = new Xiangqi('3k5/9/9/9/9/9/9/9/9/3AK4 w');
  const ms = g.movesFrom(3, 0).map((m) => `${m.to.x},${m.to.y}`);
  assert.deepEqual(ms, ['4,1']);
});

test('Tượng bị cản mắt và không qua sông', () => {
  const g = new Xiangqi('3k5/9/9/9/9/9/9/9/3P5/2E1K4 w');
  const ms = g.movesFrom(2, 0).map((m) => `${m.to.x},${m.to.y}`);
  assert.deepEqual(ms, ['0,2']); // (4,2) bị cản mắt bởi tốt ở (3,1)
  const g2 = new Xiangqi('3k5/9/9/9/9/2E6/9/9/9/4K4 w');
  assert.ok(g2.movesFrom(2, 4).every((m) => m.to.y <= 4));
});

test('Mã bị cản chân', () => {
  const g = new Xiangqi(START_FEN);
  const ms = g.movesFrom(1, 0).map((m) => `${m.to.x},${m.to.y}`).sort();
  // Mã ở (1,0): chân ngang (2,0) bị Tượng chặn, nên chỉ còn 2 nước tiến lên
  assert.deepEqual(ms, ['0,2', '2,2']);
});

test('Pháo ăn phải có đúng 1 ngòi', () => {
  const g = new Xiangqi(START_FEN);
  // Pháo Đỏ ở (1,2) ăn Mã Đen ở (1,9) qua ngòi Pháo Đen (1,7)
  assert.equal(g.isLegal(mv(1, 2, 1, 9)), true);
  assert.equal(g.isLegal(mv(1, 2, 1, 7)), false);
});

test('Tốt chưa qua sông không đi ngang, qua sông thì được', () => {
  const g = new Xiangqi('3k5/9/9/9/4P4/9/P8/9/9/4K4 w');
  assert.deepEqual(g.movesFrom(0, 3).map((m) => `${m.to.x},${m.to.y}`), ['0,4']);
  const ms = g.movesFrom(4, 5).map((m) => `${m.to.x},${m.to.y}`).sort();
  assert.deepEqual(ms, ['3,5', '4,6', '5,5']);
});

test('Xe ăn quân và chiếu tướng', () => {
  const g = new Xiangqi('3k5/9/9/9/9/9/9/9/9/R3K4 w');
  const r = g.move(mv(0, 0, 0, 9)); // hết hàng → nhưng (3,9) là tướng, xe ở (0,9) chiếu ngang
  assert.ok(r.check);
});

test('Chiếu bí: Đỏ thắng', () => {
  // Đen chỉ còn tướng ở (4,9), hai Xe Đỏ khóa hàng 8 và 9
  const g = new Xiangqi('4k4/R8/9/9/9/9/9/9/9/3K4R w');
  const r = g.move(mv(8, 0, 8, 9));
  assert.ok(r.checkmate);
  assert.equal(r.status.winner, RED);
});

test('Undo trả lại đúng thế cờ', () => {
  const g = new Xiangqi();
  g.move(mv(1, 2, 4, 2));
  g.undo();
  assert.equal(g.fen(), START_FEN);
});

test('AI: ăn Xe treo và tìm được nước chiếu bí', () => {
  const g = new Xiangqi('3k5/9/9/9/9/9/9/9/r8/R3K4 w');
  const m = bestMove(g.fen(), 'easy');
  assert.deepEqual(m.to, { x: 0, y: 1 });
  const g2 = new Xiangqi('4k4/R8/9/9/9/9/9/9/9/3K4R w');
  const m2 = bestMove(g2.fen(), 'medium');
  const r = g2.move(m2);
  // cờ tướng: chiếu bí hoặc vây hết nước đều thắng
  assert.ok(r.status.over);
  assert.equal(r.status.winner, RED);
});

test('AI mức khó trả lời trong giới hạn thời gian ở thế khai cuộc', () => {
  const t = Date.now();
  const m = bestMove(START_FEN, 'hard');
  assert.ok(m && new Xiangqi().isLegal(m));
  assert.ok(Date.now() - t < 8000);
});
