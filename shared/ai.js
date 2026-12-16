// =============================================================
// shared/ai.js — MÁY CHƠI CỜ (minimax + cắt tỉa alpha-beta)
// Người phụ trách: Trần Quang Khải
// Jira: CTG-46 (AI minimax + alpha-beta), CTG-47 (3 mức độ khó)
// =============================================================
import { Xiangqi, RED, BLACK } from './xiangqi.js';

// Giá trị quân
const VALUE = { K: 10000, R: 900, C: 450, H: 400, E: 200, A: 200, P: 100 };

// Thưởng vị trí đơn giản (nhìn từ phía Đỏ, y = 0 là hàng cuối của Đỏ)
function positionBonus(piece, x, y) {
  const color = piece[0], type = piece[1];
  const fy = color === RED ? y : 9 - y; // số hàng đã tiến
  const center = 4 - Math.abs(4 - x);   // 0..4, càng giữa càng cao
  switch (type) {
    case 'P':
      if (fy <= 4) return fy * 5;                     // chưa qua sông
      return 60 + center * 10 + (fy >= 8 ? -20 : 0);  // qua sông mạnh hơn, đáy cờ yếu
    case 'H': return center * 8 + (fy >= 3 && fy <= 7 ? 20 : 0);
    case 'C': return center * 4 + (fy === 2 || fy === 7 ? 10 : 0);
    case 'R': return center * 3 + (fy >= 5 ? 20 : 0);
    default: return 0;
  }
}

// Điểm của thế cờ, dương = có lợi cho Đỏ
export function evaluate(game) {
  let score = 0;
  for (let y = 0; y < 10; y++)
    for (let x = 0; x < 9; x++) {
      const p = game.board[y][x];
      if (!p) continue;
      const v = VALUE[p[1]] + positionBonus(p, x, y);
      score += p[0] === RED ? v : -v;
    }
  return score;
}

// Sắp xếp nước đi: ăn quân giá trị cao trước → alpha-beta cắt tỉa tốt hơn
function orderMoves(game, moves) {
  return moves
    .map((m) => {
      const t = game.board[m.to.y][m.to.x];
      const a = game.board[m.from.y][m.from.x];
      return { m, s: t ? VALUE[t[1]] * 10 - VALUE[a[1]] : 0 };
    })
    .sort((p, q) => q.s - p.s)
    .map((o) => o.m);
}

const MATE = 100000;

function search(game, depth, alpha, beta, ply, ctx) {
  ctx.nodes++;
  if (Date.now() > ctx.deadline) throw TIMEOUT;
  const color = game.turn;
  const sign = color === RED ? 1 : -1;
  const moves = game.legalMoves(color);
  if (moves.length === 0) return -MATE + ply; // hết nước = thua (kể cả bị chiếu bí)
  if (depth === 0) return sign * evaluate(game);

  let best = -Infinity;
  for (const m of orderMoves(game, moves)) {
    const piece = game.board[m.from.y][m.from.x];
    const captured = game.board[m.to.y][m.to.x];
    game.board[m.to.y][m.to.x] = piece;
    game.board[m.from.y][m.from.x] = null;
    game.turn = color === RED ? BLACK : RED;
    const v = -search(game, depth - 1, -beta, -alpha, ply + 1, ctx);
    game.turn = color;
    game.board[m.from.y][m.from.x] = piece;
    game.board[m.to.y][m.to.x] = captured;
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}
const TIMEOUT = new Error('timeout');

// 3 mức độ khó (CTG-47)
export const LEVELS = {
  easy:   { label: 'Dễ',         depth: 1, randomness: 120, timeMs: 800 },
  medium: { label: 'Trung bình', depth: 2, randomness: 30,  timeMs: 2000 },
  hard:   { label: 'Khó',        depth: 3, randomness: 0,   timeMs: 6000 },
};

/**
 * Chọn nước đi tốt nhất cho bên đang tới lượt.
 * @param {string} fen  thế cờ hiện tại
 * @param {'easy'|'medium'|'hard'} level
 * @returns {{from,to,score,nodes,depth}|null}
 */
export function bestMove(fen, level = 'medium') {
  const cfg = LEVELS[level] || LEVELS.medium;
  const game = new Xiangqi(fen);
  const color = game.turn;
  const moves = orderMoves(game, game.legalMoves(color));
  if (moves.length === 0) return null;

  const ctx = { nodes: 0, deadline: Date.now() + cfg.timeMs };
  let result = { ...moves[0], score: 0, depth: 0 };

  // Đào sâu dần: hết thời gian thì dùng kết quả của độ sâu trước
  for (let depth = 1; depth <= cfg.depth; depth++) {
    try {
      const scored = [];
      for (const m of moves) {
        const piece = game.board[m.from.y][m.from.x];
        const captured = game.board[m.to.y][m.to.x];
        game.board[m.to.y][m.to.x] = piece;
        game.board[m.from.y][m.from.x] = null;
        game.turn = color === RED ? BLACK : RED;
        let v;
        try { v = -search(game, depth - 1, -Infinity, Infinity, 1, ctx); }
        finally {
          game.turn = color;
          game.board[m.from.y][m.from.x] = piece;
          game.board[m.to.y][m.to.x] = captured;
        }
        // thêm chút ngẫu nhiên cho mức dễ, nhưng không bao giờ bỏ lỡ nước chiếu bí
        const noise = cfg.randomness && Math.abs(v) < MATE / 2 ? Math.random() * cfg.randomness : 0;
        scored.push({ m, v: v + noise });
      }
      scored.sort((a, b) => b.v - a.v);
      result = { ...scored[0].m, score: Math.round(scored[0].v), depth };
      // đưa nước tốt nhất lên đầu cho vòng sâu hơn
      moves.sort((a, b) => (a === scored[0].m ? -1 : b === scored[0].m ? 1 : 0));
    } catch (e) {
      if (e !== TIMEOUT) throw e;
      break;
    }
  }
  return { from: result.from, to: result.to, score: result.score, depth: result.depth, nodes: ctx.nodes };
}

export default bestMove;
