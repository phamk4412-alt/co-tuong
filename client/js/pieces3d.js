// =============================================================
// client/js/pieces3d.js — MÔ HÌNH 3D 7 LOẠI QUÂN CỜ (dạng tượng như bộ cờ mẫu)
// Người phụ trách: Lê Hữu Nhân
// Jira: CTG-33 (mô hình dữ liệu bàn cờ và quân cờ)
//
// createPiece('rK') → THREE.Group: đế trống + bệ mây + tượng, đế bán kính ~0.45.
// Ưu tiên mô hình Blender (pieces.glb); dự phòng: dựng từ hình khối cơ bản ngay trong code.
// Hướng: TƯỢNG nhìn về phía ĐỐI THỦ; HUY HIỆU CHỮ trên đế quay về phía NGƯỜI CẦM QUÂN để dễ đọc.
// =============================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { PIECE_NAMES } from '/shared/xiangqi.js';

// ---------- Mô hình dựng bằng Blender (blender/make_pieces.py → client/models/pieces.glb) ----------
// Nạp xong thì quân cờ dùng mô hình Blender; nạp lỗi thì dùng mô hình dựng bằng code bên dưới.
const templates = {};
const draco = new DRACOLoader().setDecoderPath('/vendor/three/examples/jsm/libs/draco/gltf/');
const loader = new GLTFLoader().setDRACOLoader(draco);
// Ưu tiên 1: bộ quân Tripo (14 quân có texture, tách từ mô hình AI bằng blender/tach_quan_tripo.py)
// Ưu tiên 2: bộ quân dựng bằng code Blender (blender/make_pieces.py)
const tripo = {};
export const modelsReady = loader.loadAsync('/models/pieces_tripo.glb')
  .then((gltf) => {
    for (const c of ['r', 'b']) for (const t of ['K', 'A', 'E', 'R', 'H', 'C', 'P']) {
      const o = gltf.scene.getObjectByName(c + t);
      if (o) {
        o.position.set(0, 0, 0);
        o.traverse((m) => {
          if (!m.isMesh) return;
          m.castShadow = m.receiveShadow = true;
          // Tripo xuất vật liệu "trong suốt + 2 mặt" → mặt trong bị vẽ đè lên ngoài thành vệt; ép về đặc, 1 mặt
          Object.assign(m.material, { transparent: false, depthWrite: true, alphaTest: 0, side: THREE.FrontSide, envMapIntensity: 0.45 });
          m.material.needsUpdate = true;
        });
        tripo[c + t] = o;
      }
    }
    return true;
  })
  .catch(() => loader.loadAsync('/models/pieces.glb').then((gltf) => {
    for (const t of ['K', 'A', 'E', 'R', 'H', 'C', 'P']) {
      const o = gltf.scene.getObjectByName(t);
      if (o) { o.position.set(0, 0, 0); templates[t] = o; }
    }
    return true;
  }))
  .catch((e) => { console.warn('Không nạp được mô hình quân cờ, dùng mô hình dự phòng', e); return false; });

const CJK = {
  rK: '帥', bK: '將', rA: '仕', bA: '士', rE: '相', bE: '象',
  rR: '車', bR: '車', rH: '馬', bH: '馬', rC: '炮', bC: '炮', rP: '兵', bP: '卒',
};

// Vật liệu cho mô hình Blender (tên vật liệu trong pieces.glb → vật liệu theo phe)
const std = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const GM = {
  body: { r: std(0x86101a, 0.42, 0.12), b: std(0x1e2740, 0.36, 0.2) },
  base: { r: std(0x7e0e14, 0.3, 0.25), b: std(0x161d33, 0.3, 0.3) },
  gold: std(0xd8a441, 0.28, 0.95),
  cream: std(0xd6c09a, 0.6, 0.02),
  skin: std(0xe0b08c, 0.55, 0),
  dark: std(0x141012, 0.55, 0),
  steel: std(0xd7dbe0, 0.2, 1.0),
};
const glbMat = (name, color) =>
  name === 'body' || name === 'base' ? GM[name][color] : GM[name] || GM.body[color];

// Huy hiệu tròn trên thân trống: chữ Hán lớn + tên tiếng Việt nhỏ
const medalCache = new Map();
function medallion(code) {
  if (!medalCache.has(code)) {
    const S = 256, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const red = code[0] === 'r';
    g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 4, 0, Math.PI * 2);
    g.fillStyle = '#d8a441'; g.fill();
    g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 18, 0, Math.PI * 2);
    g.fillStyle = red ? '#a3121a' : '#1b2540'; g.fill();
    g.lineWidth = 4; g.strokeStyle = '#f3d28a'; g.stroke();
    g.fillStyle = red ? '#fff1d0' : '#f3e6c8';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 128px "KaiTi", "STKaiti", "Microsoft YaHei", "Noto Serif CJK SC", "Noto Sans CJK SC", serif';
    g.fillText(CJK[code], S / 2, S / 2 - 14);
    g.font = 'bold 30px "Segoe UI", Arial, sans-serif';
    g.fillStyle = '#f3d28a';
    g.fillText(PIECE_NAMES[code[1]].toUpperCase(), S / 2, S / 2 + 74);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    medalCache.set(code, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, metalness: 0.2, transparent: true,
      polygonOffset: true, polygonOffsetFactor: -2 }));
  }
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.105, 40), medalCache.get(code));
  m.position.set(0, 0.135, 0.42);
  return m;
}

// ---------- Vật liệu dùng chung ----------
const mats = {
  r: new THREE.MeshStandardMaterial({ color: 0xb0141c, roughness: 0.32, metalness: 0.25 }),
  b: new THREE.MeshStandardMaterial({ color: 0x1c1b1f, roughness: 0.3, metalness: 0.35 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xd9a63a, roughness: 0.25, metalness: 0.9 }),
  skin: {
    r: new THREE.MeshStandardMaterial({ color: 0xc2242a, roughness: 0.45, metalness: 0.15 }),
    b: new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.45, metalness: 0.2 }),
  },
  dark: new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.6 }),
};
export const pieceMaterials = mats;

// ---------- Hình học dùng chung ----------
const geo = {
  base: new THREE.CylinderGeometry(0.42, 0.45, 0.16, 40),
  rim: new THREE.TorusGeometry(0.43, 0.022, 10, 48),
  head: new THREE.SphereGeometry(0.11, 20, 16),
  sphereS: new THREE.SphereGeometry(0.05, 12, 10),
};

// xoay một mesh rồi trả lại chính nó (Object3D.add trả về cha, không phải con)
const rot = (o, axis, v) => { o.rotation[axis] = v; return o; };

const lathe = (pts, seg = 32) =>
  new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

// Thân áo bào (dùng cho Tướng, Sĩ, Tượng)
const robeGeo = {
  wide: lathe([[0, 0], [0.33, 0], [0.32, 0.08], [0.27, 0.3], [0.21, 0.5], [0.17, 0.62], [0.08, 0.68], [0, 0.69]]),
  slim: lathe([[0, 0], [0.28, 0], [0.27, 0.08], [0.22, 0.32], [0.17, 0.55], [0.14, 0.66], [0.07, 0.71], [0, 0.72]]),
};

function mesh(g, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

// Bảng tên nhỏ phía trước đế (giống tấm biển trong ảnh mẫu)
const plaqueCache = new Map();
function plaque(code) {
  if (!plaqueCache.has(code)) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#f3e2c0'; g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#a07428'; g.lineWidth = 10; g.strokeRect(5, 5, 246, 118);
    g.fillStyle = code[0] === 'r' ? '#a3121a' : '#1b1b1f';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 58px "Segoe UI", Arial, sans-serif';
    g.fillText(PIECE_NAMES[code[1]], 128, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    plaqueCache.set(code, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.18), plaqueCache.get(code));
  m.position.set(0, 0.085, 0.452);
  m.rotation.x = -0.12;
  return m;
}

// Chữ Hán trên mặt đế (nhìn từ trên xuống vẫn nhận ra quân)
const topCache = new Map();
function topSeal(code) {
  if (!topCache.has(code)) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#d9a63a';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 54px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", serif';
    g.fillText(CJK[code], 64, 68);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    topCache.set(code, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), topCache.get(code));
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, 0.162, 0.3);
  return m;
}

// ---------- Từng loại quân ----------
function person(group, color, robe, headY) {
  const body = mats[color], gold = mats.gold;
  group.add(mesh(robe, body, 0, 0.16, 0));
  // thắt lưng + viền cổ áo vàng
  const belt = mesh(new THREE.TorusGeometry(0.235, 0.022, 8, 32), gold, 0, 0.16 + 0.34, 0);
  belt.rotation.x = Math.PI / 2;
  group.add(belt);
  const collar = mesh(new THREE.TorusGeometry(0.1, 0.02, 8, 24), gold, 0, headY - 0.1, 0);
  collar.rotation.x = Math.PI / 2;
  group.add(collar);
  // tay chắp trước ngực
  group.add(mesh(new THREE.SphereGeometry(0.075, 14, 10), body, 0, 0.16 + 0.42, 0.18));
  group.add(mesh(geo.head, mats.skin[color], 0, headY, 0));
}

function buildKing(g, c) {
  // ngai vàng phía sau
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.62, 0.07), mats[c], 0, 0.47, -0.24));
  g.add(mesh(new THREE.BoxGeometry(0.56, 0.05, 0.09), mats.gold, 0, 0.8, -0.24));
  person(g, c, robeGeo.wide, 0.95);
  // mũ miện + râu
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.1, 20), mats[c], 0, 1.07, 0));
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.025, 0.2), mats.gold, 0, 1.13, 0));
  g.add(mesh(geo.sphereS, mats.gold, 0, 1.17, 0));
  g.add(rot(mesh(new THREE.ConeGeometry(0.045, 0.16, 10), mats.dark, 0, 0.82, 0.09), 'x', Math.PI));
  // vương trượng
  const s = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), mats.gold, 0.12, 0.66, 0.2);
  s.rotation.z = -0.3;
  g.add(s);
}

function buildAdvisor(g, c) {
  person(g, c, robeGeo.slim, 0.99);
  g.add(rot(mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.12, 4), mats[c], 0, 1.11, 0), 'y', Math.PI / 4));
  g.add(mesh(new THREE.BoxGeometry(0.16, 0.02, 0.16), mats.gold, 0, 1.18, 0));
}

function buildElephant(g, c) {
  person(g, c, robeGeo.wide, 0.95);
  g.add(mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.13, 16), mats[c], 0, 1.07, 0));
  // cánh mũ quan
  for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.16, 0.025, 0.04), mats.gold, sx * 0.16, 1.07, -0.02));
  g.add(rot(mesh(new THREE.ConeGeometry(0.04, 0.12, 10), mats.dark, 0, 0.83, 0.09), 'x', Math.PI));
}

function buildChariot(g, c) {
  // tháp thành như quân Xe trong ảnh mẫu
  g.add(mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.6, 8), mats[c], 0, 0.46, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.06, 8), mats.gold, 0, 0.78, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.add(rot(mesh(new THREE.BoxGeometry(0.1, 0.1, 0.08), mats[c], Math.sin(a) * 0.26, 0.86, Math.cos(a) * 0.26), 'y', a));
  }
  // mái chùa
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.16, 8), mats[c], 0, 0.95, 0));
  g.add(rot(mesh(new THREE.ConeGeometry(0.24, 0.14, 4), mats.gold, 0, 1.09, 0), 'y', Math.PI / 4));
  g.add(mesh(geo.sphereS, mats.gold, 0, 1.18, 0));
  // cổng vòm
  g.add(mesh(new THREE.BoxGeometry(0.14, 0.2, 0.05), mats.dark, 0, 0.3, 0.27));
  g.add(mesh(new THREE.TorusGeometry(0.08, 0.015, 6, 16, Math.PI), mats.gold, 0, 0.4, 0.28));
}

function buildHorse(g, c) {
  const m = mats[c];
  // ức + cổ
  g.add(mesh(lathe([[0, 0], [0.27, 0], [0.26, 0.12], [0.2, 0.35], [0, 0.4]]), m, 0, 0.16, 0));
  const neck = mesh(new THREE.CylinderGeometry(0.11, 0.17, 0.5, 16), m, 0, 0.72, -0.02);
  neck.rotation.x = -0.35;
  g.add(neck);
  // đầu
  const head = mesh(new THREE.BoxGeometry(0.17, 0.17, 0.36), m, 0, 0.98, 0.13);
  head.rotation.x = 0.45;
  g.add(head);
  const muzzle = mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 14), m, 0, 0.88, 0.3);
  muzzle.rotation.x = Math.PI / 2 + 0.45;
  g.add(muzzle);
  // tai, mắt, bờm vàng, dây cương
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.ConeGeometry(0.035, 0.11, 8), m, sx * 0.06, 1.13, -0.02));
    g.add(mesh(new THREE.SphereGeometry(0.022, 8, 6), mats.gold, sx * 0.087, 1.0, 0.15));
  }
  for (let i = 0; i < 5; i++)
    g.add(rot(mesh(new THREE.BoxGeometry(0.04, 0.1, 0.07), mats.gold, 0, 1.03 - i * 0.1, -0.08 - i * 0.045), 'x', -0.35));
  const rein = mesh(new THREE.TorusGeometry(0.1, 0.014, 6, 20), mats.gold, 0, 0.92, 0.2);
  rein.rotation.y = Math.PI / 2;
  g.add(rein);
}

function buildCannon(g, c) {
  const m = mats[c];
  // giá pháo
  g.add(mesh(new THREE.BoxGeometry(0.32, 0.1, 0.46), m, 0, 0.26, -0.02));
  for (const sx of [-1, 1]) {
    const w = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 18), m, sx * 0.21, 0.32, -0.02);
    w.rotation.z = Math.PI / 2;
    g.add(w);
    const hub = mesh(new THREE.TorusGeometry(0.13, 0.018, 6, 20), mats.gold, sx * 0.24, 0.32, -0.02);
    hub.rotation.y = Math.PI / 2;
    g.add(hub);
  }
  // nòng pháo chếch lên
  const barrel = new THREE.Group();
  barrel.add(mesh(new THREE.CylinderGeometry(0.075, 0.12, 0.62, 20), m, 0, 0.31, 0));
  barrel.add(rot(mesh(new THREE.TorusGeometry(0.085, 0.025, 8, 20), mats.gold, 0, 0.6, 0), 'x', Math.PI / 2));
  barrel.add(rot(mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 20), mats.gold, 0, 0.14, 0), 'x', Math.PI / 2));
  barrel.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12), mats.dark, 0, 0.62, 0));
  barrel.position.set(0, 0.38, -0.18);
  barrel.rotation.x = 1.05;
  barrel.name = 'barrel';
  g.add(barrel);
}

function buildSoldier(g, c) {
  const m = mats[c];
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.3, 10), m, -0.08, 0.31, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.3, 10), m, 0.08, 0.31, 0));
  g.add(mesh(lathe([[0, 0], [0.19, 0], [0.2, 0.12], [0.18, 0.3], [0.11, 0.36], [0, 0.37]]), m, 0, 0.44, 0));
  // giáp vảy vàng
  for (let i = 0; i < 3; i++) {
    const band = mesh(new THREE.TorusGeometry(0.19 - i * 0.012, 0.012, 6, 24), mats.gold, 0, 0.52 + i * 0.09, 0);
    band.rotation.x = Math.PI / 2;
    g.add(band);
  }
  g.add(mesh(new THREE.SphereGeometry(0.1, 18, 14), mats.skin[c], 0, 0.9, 0));
  // mũ trụ + chỏm
  g.add(mesh(new THREE.SphereGeometry(0.115, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, 0.92, 0));
  g.add(mesh(new THREE.ConeGeometry(0.025, 0.08, 8), mats.gold, 0, 1.06, 0));
  // giáo
  g.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.0, 8), mats.dark, 0.22, 0.66, 0.04));
  g.add(mesh(new THREE.ConeGeometry(0.035, 0.14, 8), mats.gold, 0.22, 1.22, 0.04));
  g.add(mesh(new THREE.SphereGeometry(0.05, 10, 8), m, 0.2, 0.68, 0.06));
}

const BUILDERS = { K: buildKing, A: buildAdvisor, E: buildElephant, R: buildChariot, H: buildHorse, C: buildCannon, P: buildSoldier };

/** Tạo quân cờ 3D. code = 'rK', 'bH', ... */
export function createPiece(code) {
  const color = code[0], type = code[1];
  const g = new THREE.Group();
  g.name = code;
  g.userData = { code, color, type };

  if (tripo[code]) {
    // Mô hình Tripo: giữ nguyên texture gốc
    const figure = tripo[code].clone(true);
    figure.name = 'figure';
    figure.rotation.y = Math.PI;      // tượng nhìn về phía đối thủ
    g.add(figure);
    const md = medallion(code);       // huy hiệu chữ quay về phía người cầm quân
    md.position.set(0, 0.17, 0.43);
    g.add(md);
    if (color === 'b') g.rotation.y = Math.PI;
    return g;
  }

  if (templates[type]) {
    // Mô hình Blender: tô màu theo phe
    const figure = templates[type].clone(true);
    figure.name = 'figure';
    figure.traverse((m) => {
      if (!m.isMesh) return;
      m.material = glbMat(m.material?.name, color);
      m.castShadow = true;
      m.receiveShadow = true;
    });
    // Tượng quay mặt về phía đối thủ (mô hình gốc nhìn về +Z = phía người cầm quân Đỏ)
    figure.rotation.y = Math.PI;
    g.add(figure);
    g.add(medallion(code)); // huy hiệu quay về phía người cầm quân
    if (color === 'b') g.rotation.y = Math.PI;
    return g;
  }

  g.add(mesh(geo.base, mats[color], 0, 0.08, 0));
  const rim = mesh(geo.rim, mats.gold, 0, 0.15, 0);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  g.add(plaque(code));
  g.add(topSeal(code));

  const figure = new THREE.Group();
  figure.name = 'figure';
  BUILDERS[type](figure, color);
  figure.rotation.y = Math.PI; // nhìn về phía đối thủ
  g.add(figure);

  // quân Đen quay mặt về phía Đỏ
  if (color === 'b') g.rotation.y = Math.PI;
  return g;
}

export default createPiece;
