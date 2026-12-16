// =============================================================
// server/index.js — KHỞI ĐỘNG SERVER, GHÉP CÁC MODULE
// Người phụ trách: Phạm Duy Khánh (PM, tích hợp hệ thống)
// Jira: CTG-7 (kiểm thử tích hợp toàn hệ thống)
// Chạy: npm install  →  npm start  →  mở http://localhost:3000
// =============================================================
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import config from './config.js';
import authRouter from './auth.js';
import roomsRouter from './rooms.js';
import historyRouter from './history.js';
import { attachSocket } from './socket.js';
import { startCleanupJob } from './cleanup.js';
import { flush } from './db.js';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // API
  app.use('/api/auth', authRouter);       // Quang Khánh
  app.use('/api/rooms', roomsRouter);     // Hoàng
  app.use('/api/history', historyRouter); // Khải
  app.get('/api/health', (req, res) => res.json({ ok: true, time: Date.now() }));

  // File tĩnh: giao diện (Nam), code dùng chung (Nhân, Khải), thư viện Three.js
  app.use('/shared', express.static(path.join(config.root, 'shared')));
  app.use('/vendor/three', express.static(path.join(config.root, 'node_modules', 'three')));
  app.use(express.static(path.join(config.root, 'client')));

  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Lỗi máy chủ' });
  });
  return app;
}

export function startServer(port = config.port) {
  const app = createApp();
  const server = http.createServer(app);
  attachSocket(server);
  startCleanupJob();
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}

// Chạy trực tiếp bằng `node server/index.js`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer().then((s) => console.log(`♟  Cờ Tướng 3D đang chạy tại http://localhost:${s.address().port}`));
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { flush(); process.exit(0); });
}
