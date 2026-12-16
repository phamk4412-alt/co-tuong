// =============================================================
// client/js/ai-worker.js — CHẠY AI TRONG WEB WORKER (không làm đơ giao diện 3D)
// Người phụ trách: Trần Quang Khải
// Jira: CTG-46 (AI minimax + alpha-beta), CTG-47 (3 mức độ khó)
// =============================================================
import { bestMove } from '/shared/ai.js';

self.onmessage = (e) => {
  const { id, fen, level } = e.data;
  const t = performance.now();
  const move = bestMove(fen, level);
  self.postMessage({ id, move, ms: Math.round(performance.now() - t) });
};
