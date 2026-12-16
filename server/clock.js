// =============================================================
// server/clock.js — ĐỒNG HỒ THỜI GIAN PHÍA SERVER
// Người phụ trách: Ngô Ngọc Quốc Hoàng
// Jira: CTG-29 (API đồng hồ thời gian phía server)
// Mỗi bên có tổng thời gian; server là nơi tính giờ chuẩn, hết giờ thì thua.
// =============================================================
export class GameClock {
  /**
   * @param {number} totalMs  thời gian mỗi bên (ms)
   * @param {(color:'r'|'b')=>void} onTimeout  gọi khi một bên hết giờ
   */
  constructor(totalMs, onTimeout) {
    this.remaining = { r: totalMs, b: totalMs };
    this.running = null;   // 'r' | 'b' | null
    this.since = 0;        // thời điểm bên đang chạy bắt đầu tính
    this.onTimeout = onTimeout;
    this.timer = null;
  }

  _settle(now = Date.now()) {
    if (!this.running) return;
    this.remaining[this.running] = Math.max(0, this.remaining[this.running] - (now - this.since));
    this.since = now;
  }

  _arm() {
    clearTimeout(this.timer);
    if (!this.running) return;
    const color = this.running;
    this.timer = setTimeout(() => {
      this._settle();
      if (this.remaining[color] <= 0) { this.stop(); this.onTimeout?.(color); }
      else this._arm();
    }, this.remaining[color] + 5);
    this.timer.unref?.();
  }

  start(color) {
    this._settle();
    this.running = color;
    this.since = Date.now();
    this._arm();
  }

  // Sau mỗi nước đi: dừng giờ bên vừa đi, chạy giờ bên kia
  switchTo(color) { this.start(color); }

  stop() {
    this._settle();
    this.running = null;
    clearTimeout(this.timer);
  }

  // Ảnh chụp để gửi cho client hiển thị
  snapshot() {
    const now = Date.now();
    const r = { ...this.remaining };
    if (this.running) r[this.running] = Math.max(0, r[this.running] - (now - this.since));
    return { red: r.r, black: r.b, running: this.running, serverTime: now };
  }
}

export default GameClock;
