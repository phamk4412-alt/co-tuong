// =============================================================
// server/history.js — LƯU VÀ XEM LẠI LỊCH SỬ VÁN ĐẤU
// Người phụ trách: Trần Quang Khải
// Jira: CTG-49 (lưu và xem lại lịch sử ván)
//
// GET  /api/history         các ván của tôi (mới nhất trước)
// GET  /api/history/:id     chi tiết 1 ván (để xem lại từng nước)
// POST /api/history         lưu ván chơi với máy từ client { moves, winner, reason, level, myColor }
// =============================================================
import express from 'express';
import { games, users } from './db.js';
import { requireAuth } from './auth.js';
import { Xiangqi } from '../shared/xiangqi.js';

function bumpStats(player, winner, color) {
  if (!player?.id) return;
  const u = users.byId(player.id);
  if (!u) return;
  const s = { ...u.stats };
  if (!winner) s.draws++;
  else if (winner === color) s.wins++;
  else s.losses++;
  users.update(u.id, { stats: s });
}

export function saveGame({ red, black, mode, moves, winner, reason, startedAt, endedAt, roomId, level }) {
  const g = games.insert({
    red: red ? { id: red.id, username: red.username } : null,
    black: black ? { id: black.id, username: black.username } : null,
    mode, roomId: roomId || null, level: level || null,
    moves, winner, reason,
    startedAt: startedAt || endedAt, endedAt,
  });
  bumpStats(red, winner, 'r');
  bumpStats(black, winner, 'b');
  return g;
}

const router = express.Router();
router.use(requireAuth);

const mine = (g, uid) => g.red?.id === uid || g.black?.id === uid;
const brief = (g) => ({
  id: g.id, mode: g.mode, level: g.level, red: g.red?.username || 'Máy', black: g.black?.username || 'Máy',
  winner: g.winner, reason: g.reason, moves: g.moves.length, endedAt: g.endedAt,
});

router.get('/', (req, res) => {
  const list = games.all().filter((g) => mine(g, req.user.id)).sort((a, b) => b.endedAt - a.endedAt).slice(0, 50);
  res.json({ games: list.map(brief) });
});

router.get('/:id', (req, res) => {
  const g = games.byId(req.params.id);
  if (!g || !mine(g, req.user.id)) return res.status(404).json({ error: 'Không tìm thấy ván cờ' });
  res.json({ game: { ...brief(g), moves: g.moves } });
});

// Lưu ván chơi với máy: server chạy lại từng nước để kiểm tra hợp lệ
router.post('/', (req, res) => {
  const { moves = [], level, myColor = 'r' } = req.body || {};
  const game = new Xiangqi();
  const saved = [];
  for (const m of moves) {
    const r = game.move(m);
    if (!r) return res.status(400).json({ error: 'Danh sách nước đi không hợp lệ' });
    saved.push({ from: r.from, to: r.to, notation: r.notation });
  }
  const st = game.status();
  const me = { id: req.user.id, username: req.user.username };
  const g = saveGame({
    red: myColor === 'r' ? me : null, black: myColor === 'b' ? me : null,
    mode: 'ai', level, moves: saved,
    winner: st.over ? st.winner : (req.body.winner ?? null),
    reason: st.over ? st.reason : (req.body.reason || 'resign'),
    endedAt: Date.now(),
  });
  res.status(201).json({ id: g.id });
});

export default router;
