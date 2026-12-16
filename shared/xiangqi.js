// =============================================================
// shared/xiangqi.js — ENGINE LUẬT CỜ TƯỚNG
// Người phụ trách: Lê Hữu Nhân
// Jira: CTG-33 (mô hình bàn cờ), CTG-36..42 (nước đi 7 loại quân),
//       CTG-43 (di chuyển, ăn quân), CTG-44 (chiếu, chiếu bí, tướng đối mặt)
//
// Dùng chung cho server (Node) và client (trình duyệt) — ES module, không phụ thuộc thư viện.
//
// Tọa độ: x = cột 0..8 (trái → phải nhìn từ phía Đỏ), y = hàng 0..9
//         y = 0 là hàng cuối của Đỏ, y = 9 là hàng cuối của Đen.
// Quân cờ: chuỗi 2 ký tự  màu + loại
//   màu:  'r' = Đỏ, 'b' = Đen
//   loại: 'K' Tướng, 'A' Sĩ, 'E' Tượng, 'R' Xe, 'H' Mã, 'C' Pháo, 'P' Tốt
// =============================================================

export const RED = 'r';
export const BLACK = 'b';

export const PIECE_NAMES = {
  K: 'Tướng', A: 'Sĩ', E: 'Tượng', R: 'Xe', H: 'Mã', C: 'Pháo', P: 'Tốt',
};

export const START_FEN = 'rheakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RHEAKAEHR w';

const FEN_TO_TYPE = { k: 'K', a: 'A', e: 'E', b: 'E', r: 'R', h: 'H', n: 'H', c: 'C', p: 'P' };
const TYPE_TO_FEN = { K: 'k', A: 'a', E: 'e', R: 'r', H: 'h', C: 'c', P: 'p' };

export const opponent = (c) => (c === RED ? BLACK : RED);
const inBoard = (x, y) => x >= 0 && x <= 8 && y >= 0 && y <= 9;
const inPalace = (color, x, y) =>
  x >= 3 && x <= 5 && (color === RED ? y >= 0 && y <= 2 : y >= 7 && y <= 9);
const ownSide = (color, y) => (color === RED ? y <= 4 : y >= 5);

const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

export class Xiangqi {
  constructor(fen = START_FEN) {
    this.load(fen);
  }

  // ---------- Mô hình bàn cờ (CTG-33) ----------
  load(fen) {
    const [rows, turn] = fen.trim().split(/\s+/);
    const lines = rows.split('/');
    if (lines.length !== 10) throw new Error('FEN không hợp lệ: cần 10 hàng');
    this.board = Array.from({ length: 10 }, () => Array(9).fill(null));
    lines.forEach((line, i) => {
      const y = 9 - i;
      let x = 0;
      for (const ch of line) {
        if (/\d/.test(ch)) { x += Number(ch); continue; }
        const type = FEN_TO_TYPE[ch.toLowerCase()];
        if (!type) throw new Error('Ký tự FEN lạ: ' + ch);
        const color = ch === ch.toUpperCase() ? RED : BLACK;
        this.board[y][x] = color + type;
        x++;
      }
    });
    this.turn = turn === 'b' ? BLACK : RED;
    this.history = [];
    this.positionCount = new Map();
    this.halfmoveNoCapture = 0;
    this._countPosition();
  }

  fen() {
    const rows = [];
    for (let y = 9; y >= 0; y--) {
      let s = '', empty = 0;
      for (let x = 0; x < 9; x++) {
        const p = this.board[y][x];
        if (!p) { empty++; continue; }
        if (empty) { s += empty; empty = 0; }
        const ch = TYPE_TO_FEN[p[1]];
        s += p[0] === RED ? ch.toUpperCase() : ch;
      }
      if (empty) s += empty;
      rows.push(s);
    }
    return rows.join('/') + ' ' + (this.turn === RED ? 'w' : 'b');
  }

  get(x, y) { return inBoard(x, y) ? this.board[y][x] : null; }

  clone() {
    const g = new Xiangqi(this.fen());
    g.history = this.history.slice();
    g.positionCount = new Map(this.positionCount);
    g.halfmoveNoCapture = this.halfmoveNoCapture;
    return g;
  }

  findKing(color) {
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 9; x++)
        if (this.board[y][x] === color + 'K') return { x, y };
    return null;
  }

  // ---------- Nước đi giả (chưa xét tự chiếu) cho từng quân (CTG-36..42) ----------
  pseudoMoves(x, y) {
    const p = this.get(x, y);
    if (!p) return [];
    const color = p[0], type = p[1];
    const out = [];
    const add = (tx, ty) => {
      if (!inBoard(tx, ty)) return;
      const t = this.board[ty][tx];
      if (t && t[0] === color) return;
      out.push({ from: { x, y }, to: { x: tx, y: ty } });
    };

    switch (type) {
      case 'K': // Tướng: 1 bước ngang/dọc trong cung (CTG-36)
        for (const [dx, dy] of ORTHO)
          if (inPalace(color, x + dx, y + dy)) add(x + dx, y + dy);
        break;

      case 'A': // Sĩ: 1 bước chéo trong cung (CTG-37)
        for (const [dx, dy] of DIAG)
          if (inPalace(color, x + dx, y + dy)) add(x + dx, y + dy);
        break;

      case 'E': // Tượng: 2 bước chéo, không qua sông, không bị cản mắt (CTG-38)
        for (const [dx, dy] of DIAG) {
          const tx = x + 2 * dx, ty = y + 2 * dy;
          if (!inBoard(tx, ty) || !ownSide(color, ty)) continue;
          if (this.board[y + dy][x + dx]) continue; // bị cản mắt tượng
          add(tx, ty);
        }
        break;

      case 'R': // Xe: đi thẳng không giới hạn (CTG-39)
        for (const [dx, dy] of ORTHO) {
          let tx = x + dx, ty = y + dy;
          while (inBoard(tx, ty)) {
            const t = this.board[ty][tx];
            if (!t) out.push({ from: { x, y }, to: { x: tx, y: ty } });
            else { if (t[0] !== color) out.push({ from: { x, y }, to: { x: tx, y: ty } }); break; }
            tx += dx; ty += dy;
          }
        }
        break;

      case 'C': // Pháo: đi như xe, ăn phải có đúng 1 ngòi (CTG-40)
        for (const [dx, dy] of ORTHO) {
          let tx = x + dx, ty = y + dy, jumped = false;
          while (inBoard(tx, ty)) {
            const t = this.board[ty][tx];
            if (!jumped) {
              if (!t) out.push({ from: { x, y }, to: { x: tx, y: ty } });
              else jumped = true;
            } else if (t) {
              if (t[0] !== color) out.push({ from: { x, y }, to: { x: tx, y: ty } });
              break;
            }
            tx += dx; ty += dy;
          }
        }
        break;

      case 'H': // Mã: chữ L, bị cản chân (CTG-41)
        for (const [dx, dy] of ORTHO) {
          if (this.get(x + dx, y + dy)) continue; // cản chân mã
          if (!inBoard(x + dx, y + dy)) continue;
          if (dx !== 0) { add(x + 2 * dx, y + 1); add(x + 2 * dx, y - 1); }
          else { add(x + 1, y + 2 * dy); add(x - 1, y + 2 * dy); }
        }
        break;

      case 'P': { // Tốt: tiến 1; qua sông được đi ngang (CTG-42)
        const fwd = color === RED ? 1 : -1;
        add(x, y + fwd);
        if (!ownSide(color, y)) { add(x + 1, y); add(x - 1, y); }
        break;
      }
    }
    return out;
  }

  // Ô (x,y) có bị bên `byColor` tấn công không
  isAttacked(x, y, byColor) {
    for (let yy = 0; yy < 10; yy++)
      for (let xx = 0; xx < 9; xx++) {
        const p = this.board[yy][xx];
        if (!p || p[0] !== byColor) continue;
        for (const m of this.pseudoMoves(xx, yy))
          if (m.to.x === x && m.to.y === y) return true;
      }
    return false;
  }

  // Hai tướng đối mặt trên cùng cột, không có quân ở giữa (CTG-44)
  generalsFacing() {
    const r = this.findKing(RED), b = this.findKing(BLACK);
    if (!r || !b || r.x !== b.x) return false;
    for (let y = r.y + 1; y < b.y; y++) if (this.board[y][r.x]) return false;
    return true;
  }

  // Bên `color` đang bị chiếu? (CTG-44)
  inCheck(color = this.turn) {
    const k = this.findKing(color);
    if (!k) return true;
    return this.isAttacked(k.x, k.y, opponent(color)) || this.generalsFacing();
  }

  // ---------- Nước đi hợp lệ ----------
  _apply(m) {
    const piece = this.board[m.from.y][m.from.x];
    const captured = this.board[m.to.y][m.to.x];
    this.board[m.to.y][m.to.x] = piece;
    this.board[m.from.y][m.from.x] = null;
    return { piece, captured };
  }
  _revert(m, piece, captured) {
    this.board[m.from.y][m.from.x] = piece;
    this.board[m.to.y][m.to.x] = captured;
  }

  legalMoves(color = this.turn) {
    const out = [];
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 9; x++) {
        const p = this.board[y][x];
        if (!p || p[0] !== color) continue;
        for (const m of this.pseudoMoves(x, y)) {
          const { piece, captured } = this._apply(m);
          const bad = this.inCheck(color);
          this._revert(m, piece, captured);
          if (!bad) out.push(m);
        }
      }
    return out;
  }

  movesFrom(x, y) {
    const p = this.get(x, y);
    if (!p || p[0] !== this.turn) return [];
    return this.legalMoves(this.turn).filter((m) => m.from.x === x && m.from.y === y);
  }

  isLegal(m) {
    return this.legalMoves().some(
      (l) => l.from.x === m.from.x && l.from.y === m.from.y && l.to.x === m.to.x && l.to.y === m.to.y,
    );
  }

  // Đi một nước (CTG-43). Trả về thông tin để giao diện chạy hiệu ứng.
  move(m) {
    if (!this.isLegal(m)) return null;
    const { piece, captured } = this._apply(m);
    const mover = this.turn;
    this.turn = opponent(this.turn);
    const prevHalfmove = this.halfmoveNoCapture;
    this.halfmoveNoCapture = captured ? 0 : this.halfmoveNoCapture + 1;
    const record = {
      from: { ...m.from }, to: { ...m.to }, piece, captured,
      notation: this.notation(piece, m),
      prevHalfmove,
    };
    this.history.push(record);
    this._countPosition();
    const status = this.status();
    return {
      ...record,
      color: mover,
      check: this.inCheck(this.turn),
      checkmate: status.over && status.reason === 'checkmate',
      status,
    };
  }

  undo() {
    const last = this.history.pop();
    if (!last) return null;
    const key = this._posKey();
    this.positionCount.set(key, (this.positionCount.get(key) || 1) - 1);
    this.board[last.from.y][last.from.x] = last.piece;
    this.board[last.to.y][last.to.x] = last.captured;
    this.turn = opponent(this.turn);
    this.halfmoveNoCapture = last.prevHalfmove ?? 0;
    return last;
  }

  _posKey() { return this.fen(); }
  _countPosition() {
    const k = this._posKey();
    this.positionCount.set(k, (this.positionCount.get(k) || 0) + 1);
  }

  // Trạng thái ván: chiếu bí / hết nước = thua; lặp 3 lần hoặc 120 nửa nước không ăn = hòa
  status() {
    if (!this.findKing(RED)) return { over: true, winner: BLACK, reason: 'checkmate' };
    if (!this.findKing(BLACK)) return { over: true, winner: RED, reason: 'checkmate' };
    if (this.legalMoves(this.turn).length === 0) {
      return {
        over: true,
        winner: opponent(this.turn),
        reason: this.inCheck(this.turn) ? 'checkmate' : 'stalemate', // cờ tướng: hết nước đi = thua
      };
    }
    if ((this.positionCount.get(this._posKey()) || 0) >= 3) return { over: true, winner: null, reason: 'repetition' };
    if (this.halfmoveNoCapture >= 120) return { over: true, winner: null, reason: 'no-capture' };
    return { over: false, winner: null, reason: null };
  }

  // Ký hiệu đơn giản kiểu Việt Nam, ví dụ "Pháo 2-5", "Mã 8+7"
  notation(piece, m) {
    const color = piece[0];
    const file = (x) => (color === RED ? 9 - x : x + 1);
    const dy = m.to.y - m.from.y;
    const forward = color === RED ? dy > 0 : dy < 0;
    let sign, target;
    if (dy === 0) { sign = '-'; target = file(m.to.x); }
    else {
      sign = forward ? '+' : '/';
      target = ['R', 'C', 'P', 'K'].includes(piece[1]) ? Math.abs(dy) : file(m.to.x);
    }
    return `${PIECE_NAMES[piece[1]]} ${file(m.from.x)}${sign}${target}`;
  }

  pieces() {
    const out = [];
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 9; x++) if (this.board[y][x]) out.push({ x, y, piece: this.board[y][x] });
    return out;
  }
}

export default Xiangqi;
