// =============================================================
// server/config.js — CẤU HÌNH CHUNG
// Người phụ trách: Phạm Duy Khánh (PM, tích hợp hệ thống)
// Jira: CTG-7 (kiểm thử tích hợp toàn hệ thống)
// Đổi cấu hình bằng biến môi trường, ví dụ:  PORT=4000 JWT_SECRET=abc npm start
// =============================================================
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const config = {
  root,
  port: Number(process.env.PORT || 3000),
  jwtSecret: process.env.JWT_SECRET || 'cotuong23dtha7-doi-khi-deploy',
  jwtExpires: '7d',
  dataFile: process.env.DATA_FILE || path.join(root, 'data', 'db.json'),

  // Email: để trống thì link kích hoạt / đặt lại mật khẩu được in ra console (tiện khi demo)
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'Cờ Tướng 3D <no-reply@cotuong.local>',
  },

  activationHours: 24,               // CTG-14: xóa tài khoản chưa kích hoạt sau 24 giờ
  cleanupEveryMs: 10 * 60 * 1000,    // quét 10 phút/lần
  defaultClockMs: 10 * 60 * 1000,    // mỗi bên 10 phút
  reconnectGraceMs: 60 * 1000,       // CTG-26: mất kết nối quá 60 giây thì xử thua
};

export default config;
