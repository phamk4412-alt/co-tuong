// =============================================================
// client/js/effects.js — HIỆU ỨNG KẾT LIỄU, CHIẾU TƯỚNG, CHIẾU BÍ + ÂM THANH
// Người phụ trách: Lê Hữu Nhân
// Jira: CTG-43 (di chuyển, ăn quân), CTG-44 (chiếu tướng, chiếu bí)
//
// - Ăn quân = "kết liễu": quân tấn công bật nhảy (Pháo thì bắn đạn), quân bị ăn vỡ
//   thành mảnh, sóng xung kích, chớp sáng, rung camera, chậm thời gian.
// - Chiếu tướng: vòng đỏ nhấp nháy dưới chân Tướng + tiếng cồng.
// - Chiếu bí: camera lao tới Tướng thua, Tướng run rẩy, cột sáng giáng xuống,
//   ngã và nổ tung thành bụi vàng.
// =============================================================
import * as THREE from 'three';

const rand = (a, b) => a + Math.random() * (b - a);
const ease = {
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inQuad: (t) => t * t,
};

// ---------- Âm thanh tổng hợp bằng Web Audio (không cần file mp3) ----------
class Sfx {
  constructor() { this.ctx = null; this.enabled = true; }
  _c() {
    if (!this.enabled) return null;
    this.ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  _noise(dur, freq, gain, type = 'bandpass') {
    const c = this._c(); if (!c) return;
    const buf = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = c.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(c.destination); src.start();
  }
  _tone(freq, dur, gain, type = 'sine', slideTo = null, delay = 0) {
    const c = this._c(); if (!c) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + dur);
  }
  move() { this._noise(0.08, 1800, 0.5); this._tone(420, 0.06, 0.15, 'triangle'); }
  whoosh() { this._noise(0.35, 600, 0.35, 'lowpass'); }
  capture() { this._tone(140, 0.7, 0.8, 'sine', 35); this._noise(0.6, 300, 0.9, 'lowpass'); this._noise(0.25, 3000, 0.3); }
  cannon() { this._tone(90, 0.4, 0.7, 'square', 40); this._noise(0.3, 900, 0.8, 'lowpass'); }
  check() { [196, 392, 588].forEach((f, i) => this._tone(f, 1.6, 0.25 / (i + 1), 'sine')); }
  win() { [262, 330, 392, 523].forEach((f, i) => this._tone(f, 1.2, 0.2, 'triangle', null, i * 0.12)); }
  lose() { [392, 330, 262, 196].forEach((f, i) => this._tone(f, 1.0, 0.2, 'triangle', null, i * 0.15)); }
}
export const sfx = new Sfx();

export class Effects {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.timeScale = 1;      // < 1 = chậm thời gian
    this.particles = [];     // { obj, vel, spin, life, maxLife, gravity, fade }
    this.tickers = new Set();// hàm cập nhật mỗi khung hình
    this.shakeAmp = 0;
    this._shakeOffset = new THREE.Vector3();
    this.checkRing = null;
    this.flash = new THREE.PointLight(0xffcc66, 0, 8, 2);
    scene.add(this.flash);
    this.sparkTex = this._makeSparkTexture();
  }

  _makeSparkTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,210,120,0.9)'); grd.addColorStop(1, 'rgba(255,120,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  // Tween theo thời gian game (bị ảnh hưởng bởi slow-motion)
  tween(duration, fn) {
    return new Promise((resolve) => {
      let t = 0;
      const tick = (dt) => {
        t += dt;
        const k = Math.min(1, t / duration);
        fn(k);
        if (k >= 1) { this.tickers.delete(tick); resolve(); }
      };
      this.tickers.add(tick);
    });
  }
  wait(s) { return this.tween(s, () => {}); }

  // Gọi mỗi khung hình từ board3d.js
  update(realDt) {
    const dt = Math.min(realDt, 0.05) * this.timeScale;
    for (const f of [...this.tickers]) f(dt);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.scene.remove(p.obj); p.obj.geometry?.dispose?.(); this.particles.splice(i, 1); continue; }
      p.vel.y -= p.gravity * dt;
      p.obj.position.addScaledVector(p.vel, dt);
      if (p.obj.position.y < 0.03 && p.vel.y < 0) { p.obj.position.y = 0.03; p.vel.y *= -0.35; p.vel.x *= 0.7; p.vel.z *= 0.7; }
      if (p.spin) { p.obj.rotation.x += p.spin.x * dt; p.obj.rotation.y += p.spin.y * dt; }
      const k = p.life / p.maxLife;
      if (p.fade && p.obj.material) p.obj.material.opacity = Math.min(1, k * 2);
      if (p.shrink) p.obj.scale.setScalar(Math.max(0.01, k));
    }
    this.shakeAmp *= Math.pow(0.02, realDt);
    if (this.flash.intensity > 0) this.flash.intensity = Math.max(0, this.flash.intensity - realDt * 60);
    if (this.checkRing) {
      const s = 1 + 0.15 * Math.sin(performance.now() / 120);
      this.checkRing.scale.set(s, s, s);
      this.checkRing.material.opacity = 0.55 + 0.35 * Math.sin(performance.now() / 120);
    }
  }

  // Rung camera: gọi trước và sau khi render
  preRender() {
    if (this.shakeAmp < 0.002) return;
    this._shakeOffset.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(this.shakeAmp);
    this.camera.position.add(this._shakeOffset);
  }
  postRender() {
    if (this._shakeOffset.lengthSq()) { this.camera.position.sub(this._shakeOffset); this._shakeOffset.set(0, 0, 0); }
  }
  shake(a) { this.shakeAmp = Math.max(this.shakeAmp, a); }

  // ---------- Các mảnh hiệu ứng ----------
  shatter(obj, count = 70, power = 1) {
    const pos = new THREE.Vector3();
    obj.getWorldPosition(pos);
    const colorMat = obj.userData.color === 'r' ? 0xb0141c : 0x1c1b1f;
    const shardGeo = new THREE.TetrahedronGeometry(0.06);
    for (let i = 0; i < count; i++) {
      const gold = Math.random() < 0.25;
      const m = new THREE.MeshStandardMaterial({
        color: gold ? 0xd9a63a : colorMat, metalness: gold ? 0.9 : 0.3, roughness: 0.3, transparent: true,
      });
      const s = new THREE.Mesh(shardGeo, m);
      s.castShadow = true;
      s.scale.setScalar(rand(0.5, 1.8));
      s.position.copy(pos).add(new THREE.Vector3(rand(-0.25, 0.25), rand(0.15, 1.1), rand(-0.25, 0.25)));
      this.scene.add(s);
      const dir = s.position.clone().sub(pos).setY(0).normalize();
      this.particles.push({
        obj: s,
        vel: new THREE.Vector3(dir.x * rand(1, 4) * power, rand(2, 6) * power, dir.z * rand(1, 4) * power),
        spin: new THREE.Vector3(rand(-15, 15), rand(-15, 15), 0),
        life: rand(1.2, 2.2), maxLife: 2.2, gravity: 12, fade: true,
      });
    }
    this.sparks(pos.clone().setY(pos.y + 0.5), 70 * power);
  }

  sparks(pos, count = 40, color = 0xffc861) {
    for (let i = 0; i < count; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.sparkTex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      }));
      sp.scale.setScalar(rand(0.08, 0.25));
      sp.position.copy(pos);
      this.scene.add(sp);
      const v = new THREE.Vector3(rand(-1, 1), rand(0.2, 1.4), rand(-1, 1)).normalize().multiplyScalar(rand(2, 7));
      this.particles.push({ obj: sp, vel: v, life: rand(0.4, 1.0), maxLife: 1.0, gravity: 6, fade: true, shrink: true });
    }
  }

  shockwave(pos, color = 0xffb347, size = 3) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.42, 48),
      new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, 0.02, pos.z);
    this.scene.add(ring);
    this.tween(0.7, (k) => {
      const s = 1 + ease.outCubic(k) * size;
      ring.scale.set(s, s, s);
      ring.material.opacity = 1 - k;
      if (k >= 1) { this.scene.remove(ring); ring.geometry.dispose(); }
    });
  }

  flashAt(pos, intensity = 40, color = 0xffcc66) {
    this.flash.color.set(color);
    this.flash.position.set(pos.x, 1.2, pos.z);
    this.flash.intensity = intensity;
  }

  // ---------- KẾT LIỄU: quân `attacker` ăn quân `victim` ----------
  async capture(attacker, victim, toWorld) {
    const type = attacker.userData.type;
    const from = attacker.position.clone();
    const target = toWorld.clone();

    if (type === 'C') {
      // Pháo: giật nòng, bắn đạn bay vòng qua ngòi
      sfx.cannon();
      const barrel = attacker.getObjectByName('barrel');
      if (barrel) this.tween(0.25, (k) => { barrel.position.z = -0.18 - Math.sin(k * Math.PI) * 0.12; });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xff5500, emissiveIntensity: 1.5 }));
      this.scene.add(ball);
      const dist = from.distanceTo(target);
      this.timeScale = 0.6;
      await this.tween(0.25 + dist * 0.06, (k) => {
        ball.position.lerpVectors(from, target, k);
        ball.position.y = 0.9 + Math.sin(k * Math.PI) * (1 + dist * 0.25);
        if (Math.random() < 0.6) this.sparks(ball.position, 1, 0xff7a1a);
      });
      this.scene.remove(ball);
      this._impact(victim, target, 1.2);
      await this.wait(0.15);
      this.timeScale = 1;
      // Pháo trượt tới ô vừa ăn
      await this.tween(0.35, (k) => {
        const e = ease.inOutCubic(k);
        attacker.position.lerpVectors(from, target, e);
        attacker.position.y = Math.sin(k * Math.PI) * 0.25;
      });
      return;
    }

    // Các quân khác: bật nhảy, xoay, giáng xuống
    sfx.whoosh();
    const height = type === 'R' ? 0.8 : type === 'H' ? 1.8 : 1.4;
    const spin = type === 'H' ? Math.PI * 2 : type === 'R' ? 0 : Math.PI;
    const baseRotY = attacker.rotation.y;
    let struck = false;
    this.timeScale = 1;
    await this.tween(0.75, (k) => {
      const e = ease.inOutCubic(k);
      attacker.position.lerpVectors(from, target, e);
      attacker.position.y = Math.sin(e * Math.PI) * height * (k < 0.5 ? 1 : 1 - (k - 0.5) * 0.4);
      attacker.rotation.y = baseRotY + spin * e;
      // chậm thời gian ở đỉnh cú nhảy
      this.timeScale = k > 0.35 && k < 0.7 ? 0.35 : 1;
      if (!struck && k > 0.8) { struck = true; this._impact(victim, target, 1); }
    });
    attacker.rotation.y = baseRotY;
    attacker.position.copy(target).setY(0);
    this.timeScale = 1;
    this.shake(0.08);
  }

  // Quả cầu lửa bùng lên tại điểm va chạm
  fireball(pos, power = 1) {
    for (let i = 0; i < 14 * power; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.sparkTex, color: i % 3 ? 0xff7a2a : 0xffd27a,
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      }));
      sp.position.set(pos.x + rand(-0.2, 0.2), rand(0.3, 0.9), pos.z + rand(-0.2, 0.2));
      this.scene.add(sp);
      const grow = rand(1.2, 2.4) * power;
      const vel = new THREE.Vector3(rand(-0.6, 0.6), rand(0.8, 2), rand(-0.6, 0.6));
      this.tween(rand(0.5, 0.9), (k) => {
        sp.scale.setScalar(0.2 + ease.outCubic(k) * grow);
        sp.material.opacity = 1 - k;
        sp.position.addScaledVector(vel, 0.016);
        if (k >= 1) this.scene.remove(sp);
      });
    }
  }

  _impact(victim, pos, power) {
    sfx.capture();
    this.fireball(pos, power);
    this.shatter(victim, Math.round(90 * power), power);
    victim.visible = false;
    this.shockwave(pos, 0xffb347, 3 * power);
    this.flashAt(pos, 45 * power);
    this.shake(0.18 * power);
  }

  // ---------- Chiếu tướng ----------
  showCheck(king) {
    this.clearCheck();
    if (!king) return;
    sfx.check();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.48, 0.62, 48),
      new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(king.position.x, 0.015, king.position.z);
    this.scene.add(ring);
    this.checkRing = ring;
    this.shake(0.05);
  }
  clearCheck() {
    if (this.checkRing) { this.scene.remove(this.checkRing); this.checkRing = null; }
  }

  // ---------- CHIẾU BÍ: màn kết liễu cuối ván ----------
  async checkmate(king, controls) {
    this.clearCheck();
    if (!king) return;
    if (controls) controls.enabled = false;
    const kp = king.position.clone();
    const startPos = this.camera.position.clone();
    const startTarget = controls ? controls.target.clone() : new THREE.Vector3();
    const side = king.userData.color === 'r' ? 1 : -1;
    const camEnd = new THREE.Vector3(kp.x + 1.6, 2.2, kp.z + 2.6 * side);
    const lookEnd = kp.clone().setY(0.7);

    sfx.check();
    this.timeScale = 0.5;
    await this.tween(0.9, (k) => {
      const e = ease.inOutCubic(k);
      this.camera.position.lerpVectors(startPos, camEnd, e);
      if (controls) controls.target.lerpVectors(startTarget, lookEnd, e);
      this.camera.lookAt(controls ? controls.target : lookEnd);
    });

    // Tướng run rẩy + cột sáng đỏ giáng xuống
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.55, 8, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }),
    );
    beam.position.set(kp.x, 4, kp.z);
    this.scene.add(beam);
    await this.tween(0.8, (k) => {
      king.position.x = kp.x + Math.sin(k * 90) * 0.03 * k;
      king.position.z = kp.z + Math.cos(k * 77) * 0.03 * k;
      beam.material.opacity = k * 0.6;
      beam.scale.x = beam.scale.z = 1 - k * 0.5;
    });

    // Ngã xuống
    const fig = king.getObjectByName('figure') || king;
    await this.tween(0.45, (k) => {
      fig.rotation.x = ease.inQuad(k) * (Math.PI / 2) * -side;
      fig.position.y = -ease.inQuad(k) * 0.1;
    });
    this.shake(0.12);

    // Nổ tung
    this.timeScale = 0.4;
    sfx.capture();
    this.shatter(king, 160, 1.4);
    this.sparks(kp.clone().setY(0.8), 120, 0xffd27a);
    king.visible = false;
    this.shockwave(kp, 0xff4a2a, 6);
    this.shockwave(kp, 0xffd27a, 4);
    this.flashAt(kp, 80, 0xff6a3a);
    this.shake(0.3);
    await this.tween(0.6, (k) => { beam.material.opacity = 0.6 * (1 - k); });
    this.scene.remove(beam);
    await this.wait(0.6);
    this.timeScale = 1;
  }
}

export default Effects;
