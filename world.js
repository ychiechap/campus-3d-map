// 3D 場景：建築、吉祥物、校園與室內攤位。所有造型都用程式碼組成，沒有外部圖片。
const C = c => new THREE.Color(c);
const lam = o => new THREE.MeshLambertMaterial(Object.assign({ vertexColors: true, side: THREE.DoubleSide }, o));

// Kit：把很多小零件合併成一個模型，手機才跑得動
class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
    const P = g.attributes.position.array, N = g.attributes.normal.array, k = C(color);
    for (let i = 0; i < P.length; i++) { this.p.push(P[i]); this.n.push(N[i]); }
    for (let i = 0; i < P.length / 3; i++) this.c.push(k.r, k.g, k.b);
    return this;
  }
  box(x, y, z, w, h, d, color, ry = 0) { return this.add(Kit.B, color, x, y + h / 2, z, 0, ry, 0, w, h, d); }
  cyl(x, y, z, r1, r2, h, color, seg = 14) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), color, x, y + h / 2, z); }
  ball(x, y, z, r, color, sx = 1, sy = 1, sz = 1) { return this.add(Kit.S, color, x, y, z, 0, 0, 0, r * sx, r * sy, r * sz); }
  // 斜屋頂：屋脊沿長邊
  gable(x, y, z, w, d, h, color) {
    const a = w / 2, b = d / 2, along = w >= d, v = along
      ? [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [-a, h, 0], [a, h, 0]]
      : [[a, 0, -b], [a, 0, b], [-a, 0, b], [-a, 0, -b], [0, h, -b], [0, h, b]];
    const f = [[3, 2, 5], [3, 5, 4], [1, 0, 4], [1, 4, 5], [0, 3, 4], [2, 1, 5]], P = [];
    f.forEach(t => t.forEach(i => P.push(...v[i])));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
    return this.add(g, color, x, y, z);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
  mesh(mat = lam()) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = m.receiveShadow = true; return m; }
}
Kit.B = new THREE.BoxGeometry(1, 1, 1);
Kit.S = new THREE.SphereGeometry(1, 22, 16);

// ---------- 建築 ----------
const PINK = '#eebfa6', BASE = '#cf7f61', BAND = '#8f8a86', GLASS = '#5d8296', WHITE = '#f7f5ef', TILE = '#cdbba4', ROOF = '#5b5f63', SOLAR = '#2f4766', TEAL = '#4f9c8e';
const FH = 3.4;

// 在矩形的一個面上放東西：u 沿牆水平、y 高度
function face(k, [x, y, w, d], side) {
  const along = side === 'n' || side === 's', s = side === 's' || side === 'e' ? 1 : -1;
  const put = (u, yy, ww, h, t, color, off = 0) => {
    const q = s * ((along ? d : w) / 2 + off + t / 2 - .05);
    along ? k.box(x + u, yy, y + q, ww, h, t, color) : k.box(x + q, yy, y + u, t, h, ww, color);
  };
  put.len = along ? w : d;
  return put;
}
function windows(put, floors, o = {}) {
  const bay = o.bay || 3.7, n = Math.max(1, Math.floor((put.len - 1.6) / bay)), st = put.len / n;
  for (let f = o.from || 0; f < floors; f++) for (let i = 0; i < n; i++) {
    const u = -put.len / 2 + st * (i + .5), y = f * FH + 1;
    if (o.skip && o.skip(u, f)) continue;
    put(u, y, 2.3, 1.75, .14, o.frame || WHITE);
    put(u - .56, y + .14, .96, 1.47, .22, GLASS); put(u + .56, y + .14, .96, 1.47, .22, GLASS);
  }
}
function block(k, r, floors, o = {}) {
  const [x, y, w, d] = r, H = floors * FH;
  k.box(x, 0, y, w, FH, d, o.base || BASE); k.box(x, FH, y, w, H - FH, d, o.wall || PINK);
  for (let f = 1; f <= floors; f++) k.box(x, f * FH - .3, y, w + .3, .5, d + .3, o.band || BAND);
  'nsew'.split('').forEach(s => { if (!(o.blank || '').includes(s)) windows(face(k, r, s), floors, o); });
  return H;
}
const eave = (k, [x, y, w, d], H) => { k.box(x, H + .2, y, w + 1.8, .35, d + 1.8, ROOF); return H + .55; };
function solar(k, [x, y, w, d], H, m = 1.6) {
  k.box(x, H, y, w - m, .5, d - m, '#c9ccca');
  const n = Math.max(1, Math.round((w - m) / 5)), q = Math.max(1, Math.round((d - m) / 5)), a = (w - m) / n, b = (d - m) / q;
  for (let i = 0; i < n; i++) for (let j = 0; j < q; j++) k.box(x - (w - m) / 2 + a * (i + .5), H + .5, y - (d - m) / 2 + b * (j + .5), a - .5, .15, b - .5, SOLAR);
}
function arch(k, r, h, z, color, t, seg = 28) { // 弧形
  const s = new THREE.Shape(); s.moveTo(-r, 0); for (let i = 0; i <= seg; i++) { const a = Math.PI * (1 - i / seg); s.lineTo(Math.cos(a) * r, Math.sin(a) * h); }
  k.add(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }), color, 0, 0, 0); return k;
}

const DRAW = {
  deyu(k, P) {
    const [m, e] = P, H = block(k, m, 4, { skip: (u, f) => Math.abs(u) < 7 || (f === 0) });
    // 一樓開放式廊道
    for (const s of ['n', 's']) { const p = face(k, m, s); for (let u = -m[2] / 2 + 2.5; u < m[2] / 2 - 1; u += 4.4) { p(u, .2, 3.3, 2.5, .2, '#6b4a40'); p(u, .2, 3.3, .9, .3, '#e9d6c5'); } }
    k.box(0, H, 0, m[2] - 1, .6, m[3] - 1, '#d9d3c8'); solar(k, [0, 0, m[2] - 24, m[3]], H + .5);
    for (const s of [-1, 1]) k.box(s * 13.5, H + .2, 0, 12, .35, m[3] + 2, '#e8e2d6');
    // 正面白色山牆與圓形校徽，南北兩側都做
    for (const s of ['n', 's']) {
      const p = face(k, m, s);
      p(0, FH, 13, H - FH + 1, 1, WHITE); p(0, H + 1, 10.6, 1, 1, PINK); p(0, H + 2, 7.6, .9, 1, PINK); p(0, H + 2.9, 4.4, .7, 1, PINK);
      p(-3.4, FH * 2 + .9, 3, 1.9, .2, GLASS, 1); p(3.4, FH * 2 + .9, 3, 1.9, .2, GLASS, 1); p(-3.4, FH * 3 + .5, 3, 1.9, .2, GLASS, 1); p(3.4, FH * 3 + .5, 3, 1.9, .2, GLASS, 1);
      p(0, FH + .3, 19, 2.6, 2.6, TILE); for (const u of [-9, -4.5, 0, 4.5, 9]) p(u, 0, .8, FH + .3, 2.4, '#9cc2a8');
      p(0, 0, 24, .3, 4, '#a9c9ab');
      const z = (s === 's' ? 1 : -1) * (m[3] / 2 + 1);
      k.add(new THREE.CylinderGeometry(1.35, 1.35, .3, 28), WHITE, 0, H + 1.2, z, Math.PI / 2); k.add(new THREE.CylinderGeometry(1.1, 1.1, .4, 28), '#5b93c9', 0, H + 1.2, z, Math.PI / 2);
    }
    // 入口雨遮（地圖上的攤位闖關活動入口）
    const dx = -42 * S, dz = m[3] / 2;
    k.box(dx, 0, dz + .1, 6.4, 3.2, .7, '#4b3a35'); k.box(dx, 3.2, dz + 1.3, 8, .4, 3.4, '#ec6a18'); for (const s of [-3.6, 3.6]) k.box(dx + s, 0, dz + 2.6, .4, 3.2, .4, '#ec6a18');
    // 東側圓塔與較低的翼樓
    block(k, e, 2, { blank: 'w' }); k.box(e[0], 2 * FH + .2, e[1], e[2] + 1, .4, e[3] + 1, '#b0633f');
    k.cyl(m[2] / 2 - 2, 0, -2, 5, 5, H + 1.6, PINK, 28); k.cyl(m[2] / 2 - 2, H + 1.6, -2, 6, 5.6, .5, '#e8e2d6', 28);
    k.box(-m[2] / 2 + 3, H, 0, 7, 3, m[3] - 2, PINK); k.box(-m[2] / 2 + 3, H + 3, 0, 7.6, .4, m[3] - 1.4, BAND);
  },
  xinqun(k, P) {
    const RED = '#b9503f', [m, a] = P, H = block(k, m, 3), h2 = block(k, a, 2, { blank: 'n' });
    k.box(0, H, 0, m[2] + 1.6, .3, m[3] + 1.6, ROOF);
    for (let i = -1; i <= 1; i++) k.gable(i * 14.2, H + .3, 0, 13.4, m[3] + 1.4, 4, RED);
    k.box(a[0], h2, a[1], a[2] + 1.4, .3, a[3] + 1.4, ROOF); k.gable(a[0], h2 + .3, a[1], a[2] + 1.2, a[3] + 1.2, 3, RED);
    const p = face(k, m, 's'); p(9, 2, 1.7, 8.4, .4, '#4d5aa8'); for (let i = 0; i < 4; i++) p(9, 2.7 + i * 1.9, 1.05, 1.2, .5, WHITE);
    p(12 * S, 0, 5, 3, .5, '#4b3a35'); p(12 * S, 3, 7, .4, 3, '#ec6a18');
  },
  leyue(k, [m]) { // 被樹擋住，造型自行設計：像一本翻開的書
    const [, , w, d] = m, WOOD = '#c98f56';
    k.box(0, 0, 0, w, .5, d, '#b9ab98'); k.box(0, .5, 0, w - 1.2, 7, d - 1.2, '#f3e6d0');
    for (const s of ['e', 'w']) { const p = face(k, [0, 0, w - 1.2, d - 1.2], s); p(0, 1.2, d - 5, 5.4, .2, GLASS); for (let u = -d / 2 + 2.5; u <= d / 2 - 2; u += 1.75) p(u, .5, .28, 7, .7, WOOD); }
    for (const s of ['n', 's']) { const p = face(k, [0, 0, w - 1.2, d - 1.2], s); const cs = ['#d9313b', '#e8a21c', '#a3bf2b', '#7cc4ea', '#ec6a18', '#4d5aa8', '#4f9c8e']; for (let i = 0; i < 7; i++) p(-5.4 + i * 1.8, .8, 1.5, 4.6 + (i * 5 % 4) * .55, .5, cs[i]); }
    for (const s of [-1, 1]) { k.add(Kit.B, '#fbfaf5', s * w * .29, 9.5, 0, 0, 0, s * .3, w * .64, .5, d + 2.4); k.add(Kit.B, '#d8694c', s * w * .29, 9.05, 0, 0, 0, s * .3, w * .66, .35, d + 3); }
    k.box(0, 7.4, 0, 1.2, 1.4, d + 3, '#b34f35'); k.box(w / 2 + .4, 0, -22 * S, 1.2, 3.2, 4.6, '#4b3a35'); k.box(w / 2 + 1.4, 3.2, -22 * S, 3, .35, 6, '#ec6a18');
  },
  ziqiang(k, [m]) {
    const [, , w, d] = m, GT = '#dfe5e8', LAV = '#bfa3ad', H = 13.5;
    k.box(0, 0, 0, w, H, d, GT); k.box(0, H, 0, w + .6, .5, d + .6, '#aeb6ba'); solar(k, m, H + .5, 3);
    for (let y = 1.5; y < H; y += 1.5) k.box(0, y, 0, w + .08, .07, d + .08, '#c3ccd1');
    for (const s of ['s', 'e', 'w']) { const p = face(k, m, s); for (let u = -p.len / 2 + 4; u < p.len / 2 - 2; u += 5.4) { p(u, 6, 3.4, 4, .15, LAV); p(u, 11, 1.7, 1.1, .2, '#6b86b8'); p(u, 11.45, 1.3, .15, .3, WHITE); p(u, 0, 3, 3, .15, '#c98f86'); } }
    const p = face(k, m, 'n'); // 正面朝北：弧形玻璃帷幕與柱廊
    for (let u = -16; u <= 16; u += 4) p(u, 11.4, 1.7, 1.1, .2, '#6b86b8');
    const A = new Kit(); arch(A, 15, 6.6, 0, WHITE, .7); arch(A, 14.1, 5.9, 0, '#3f6585', .9);
    for (let i = -6; i <= 6; i++) { const x = i * 2, h = 5.9 * Math.sqrt(1 - (x / 14.1) ** 2); A.box(x, 0, .5, .14, h, 1, '#cfe0ea'); } for (const y of [1.6, 3.2]) A.box(0, y, .5, 2 * 14 * Math.sqrt(1 - (y / 5.9) ** 2), .14, 1, '#cfe0ea');
    const T = new THREE.BufferGeometry(); T.setAttribute('position', new THREE.Float32BufferAttribute(A.p, 3)); T.setAttribute('normal', new THREE.Float32BufferAttribute(A.n, 3));
    T.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 4.5, -d / 2)); for (const v of T.attributes.position.array) k.p.push(v); for (const v of T.attributes.normal.array) k.n.push(v); k.c.push(...A.c);
    p(0, 3.4, w - 2, 1.1, 2.6, WHITE); p(0, .2, w - 5, 3.2, .2, '#7a4a44'); for (let u = -17; u <= 17; u += 4.25) p(u, 0, .8, 3.5, 2.4, GT);
    p(0, 0, 26, .25, 5, '#9dc7a6'); p(0, .25, 24, .2, 3.8, '#86b792');
  },
  zhiyu(k, [m]) {
    const [, , w, d] = m, H = block(k, m, 4, { skip: (u, f) => Math.abs(u - 2) < 7 || Math.abs(u - 19) < 3 });
    let y = eave(k, m, H); k.gable(-w / 4 - 2, y, 0, w / 2 - 4, d + 1.4, 3, ROOF); solar(k, [w / 4 - 2, 0, w / 2 - 6, d], y);
    for (const s of ['n', 's']) {
      const p = face(k, m, s);
      p(2, 0, 14, FH * 3, 2.6, TILE); for (let f = 0; f < 3; f++) for (const u of [-3, 2, 7]) p(u, f * FH + .7, 3.6, 2, .2, '#4a4038', 2.6);
      p(19, 0, 5.4, H + 3.6, 1.6, PINK); for (let f = 0; f < 4; f++) p(19, f * FH + .7, 4.4, 2.6, .2, WHITE, 1.6); p(19, H + 3.6, 6.4, .35, 2.4, ROOF);
    }
    p2(k, m);
    function p2(k, m) { const p = face(k, m, 'n'); p(2, FH * 3 + 1.4, 13, .3, .3, '#e9c45b'); }
  },
  zixun(k, [m]) {
    const [, , w, d] = m, H = block(k, m, 3, { base: '#dfe3e2', wall: WHITE, band: '#b8bfc0', frame: '#a9b4b8', blank: 'e' });
    solar(k, [-6, 0, w - 12, d], H); k.box(w / 2 - 5, H, 0, 9.4, 3, d - 1, '#e9ebe8');
    const p = face(k, m, 'e'); p(0, 0, 4, 3, .2, '#4a4038');
    for (const [r, c, t] of [[2.6, '#c9cfcd', .3], [2.1, GLASS, .5]]) k.add(new THREE.CylinderGeometry(r, r, t, 30), c, w / 2, 6.6, 0, 0, 0, Math.PI / 2);
    k.box(w / 2 + .1, 6.5, 0, .7, .2, 4.2, WHITE); k.box(w / 2 + .1, 4.5, 0, .7, 4.2, .2, WHITE);
    for (let i = 0; i < 3; i++) k.add(Kit.B, '#d98a86', w / 2 + .1, H + 1.5, -4 + i * 1.6, Math.PI / 4, 0, 0, .3, .8, .8);
  },
  plain(k, P, b) { P.forEach((r, i) => { const H = block(k, r, i ? b.floors - (b.id === 'tiyu') : b.floors); const y = eave(k, r, H); solar(k, r, y, 1); }); },
  keji(k, [m], b) { const H = block(k, m, 4, { base: '#c9c3b6', wall: '#e6dfd0', band: '#a8a294' }); solar(k, m, H, 2); }
};

const buildings = []; // {b, group, mesh, mat, boxes, H}
function makeBuilding(b) {
  const k = new Kit(), P = b.parts.map(r => r.map(v => v * S));
  (DRAW[b.id] || DRAW.plain)(k, P, b);
  const mat = lam({ transparent: false }), mesh = k.mesh(mat), g = new THREE.Group();
  g.add(mesh); g.position.set(wx(b.c[0]), 0, wz(b.c[1])); g.rotation.y = -rad(b.rot);
  mesh.geometry.computeBoundingBox(); mesh.userData.id = b.id;
  const o = { b, g, mesh, mat, P, H: mesh.geometry.boundingBox.max.y }; buildings.push(o); return g;
}

// ---------- 吉祥物 ----------
const SKIN = '#f7cda6';
function mascot(id) {
  const g = new THREE.Group(), limb = (x, y, z, f) => { const p = new THREE.Group(), k = new Kit(); f(k); const m = k.mesh(); m.receiveShadow = false; p.add(m); p.position.set(x, y, z); g.add(p); return p; };
  const main = { blue: '#79c1ea', yellow: '#e59f16', green: '#a4bd26', red: '#d32c37' }[id], hair = { blue: '#8dcdf0', yellow: '#eaa724', green: '#aac52f', red: '#dc3440' }[id];
  const head = limb(0, 2.05, 0, k => {
    k.ball(0, 0, 0, .72, SKIN, 1.04, .92, .95);
    k.add(new THREE.SphereGeometry(.84, 26, 14, 0, Math.PI * 2, 0, 1.72), hair, 0, .06, -.05, -.62, 0, 0, 1.03, 1, 1);
    const eye = x => { k.ball(x, -.1, .655, .115, '#231f20', .9, 1.25, .45); k.ball(x + .03, -.05, .7, .038, '#ffffff'); };
    const smile = (x, y, r, up) => k.add(new THREE.TorusGeometry(r, .022, 6, 14, Math.PI), '#231f20', x, y, .675, 0, 0, up ? 0 : Math.PI);
    smile(0, -.33, .12);
    for (const x of [-.44, .44]) k.ball(x, -.25, .57, .09, '#f3a98c', 1, .7, .3);
    if (id === 'red') { smile(-.27, -.12, .12, 1); smile(.27, -.12, .12, 1); } else if (id === 'green') { smile(-.27, -.12, .12, 1); eye(.27); } else { eye(-.27); eye(.27); }
    // 頭髮上的白色閃電紋
    const zig = (y, z, t) => { for (let i = 0; i < 6; i++) k.add(Kit.B, '#ffffff', -.27 + i * .108, y, z, t, 0, i % 2 ? .75 : -.75, .06, .2, .05); };
    if (id === 'blue') {
      for (let r = 0; r < 2; r++) for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2 + r * .3, q = r ? .38 : .7; k.add(new THREE.ConeGeometry(.27, .85, 7), r ? '#a5daf5' : hair, Math.sin(a) * q, .82 + r * .16, Math.cos(a) * q - .05, Math.cos(a) * .3, 0, -Math.sin(a) * .3); }
      k.add(new THREE.CylinderGeometry(.8, .82, .17, 26, 1, true), '#6d7479', 0, .36, -.02); zig(.68, .9, -.1);
      k.add(new THREE.CylinderGeometry(.5, .8, .2, 18), WHITE, 0, -.72, 0);
    }
    if (id === 'yellow') {
      k.ball(-.52, -.12, -.1, .42, hair, .62, 1.3, 1); k.ball(.52, -.12, -.1, .42, hair, .62, 1.3, 1); k.ball(0, .42, -.02, .8, hair, 1.06, .72, 1.02);
      k.add(new THREE.ConeGeometry(.26, .62, 12), hair, .1, 1.12, -.05, 0, 0, -.35); zig(.52, .78, -.35);
      for (const x of [-.28, .28]) k.add(new THREE.TorusGeometry(.215, .05, 8, 22), '#d98c0c', x, -.1, .7); k.box(0, -.1, .72, .14, .06, .06, '#d98c0c');
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.ball(Math.sin(a) * .42, -.7, Math.cos(a) * .4, .17, WHITE); }
    }
    if (id === 'green') {
      k.ball(0, .36, -.05, .8, hair, 1.05, .78, 1.03); for (let i = 0; i < 5; i++) k.add(new THREE.ConeGeometry(.15, .4, 5), hair, -.44 + i * .22, .16, .64 - Math.abs(i - 2) * .06, Math.PI - .15);
      for (const x of [-.37, .37]) { k.add(new THREE.CylinderGeometry(.35, .35, .2, 24), '#e58c1c', x, .43, .72, 1.25, 0, x * -.5, 1.1, 1, .9); k.add(new THREE.CylinderGeometry(.27, .27, .26, 24), '#dbe86a', x, .43, .74, 1.25, 0, x * -.5, 1.1, 1, .9); }
      k.box(0, .38, .8, .18, .12, .1, '#3b3735'); zig(.86, .56, -.8); k.add(new THREE.CylinderGeometry(.62, .42, .26, 16, 1, true), hair, 0, -.68, 0);
    }
    if (id === 'red') {
      k.ball(0, .34, -.04, .8, hair, 1.05, .8, 1.03); k.add(new THREE.CylinderGeometry(.27, .33, .16, 16), WHITE, -.12, 1.03, -.28, -.5, 0, .15);
      k.ball(-.16, 1.3, -.45, .36, hair, .9, 1, .9); k.ball(-.24, .75, -.98, .32, hair, .8, 1.9, .8); k.add(new THREE.ConeGeometry(.24, .9, 10), hair, -.26, -.1, -1.05, Math.PI + .1);
      for (const x of [-.6, .6]) k.add(new THREE.ConeGeometry(.2, .8, 8), hair, x, -.3, .12, Math.PI); zig(.6, .76, -.45); k.add(new THREE.CylinderGeometry(.36, .5, .16, 16), WHITE, 0, -.68, 0);
    }
  });
  const fly = id === 'blue', parts = { g, head, fly };
  if (fly) {
    parts.body = limb(0, .75, 0, k => {
      k.ball(0, 0, 0, .74, '#eef2f4', 1, .95, 1.25); k.add(new THREE.TorusGeometry(.4, .09, 10, 28), '#79c1ea', 0, .02, .8); k.add(new THREE.ConeGeometry(.27, .4, 20), '#cfd8dd', 0, .02, 1.05, Math.PI / 2); k.ball(0, .02, 1.2, .09, '#cfd8dd');
      for (const s of [-1, 1]) k.add(new THREE.TorusGeometry(.2, .08, 8, 18), '#79c1ea', s * .8, .05, .15); k.add(new THREE.CylinderGeometry(.3, .42, .35, 18), '#79c1ea', 0, 0, -1, Math.PI / 2);
      k.add(new THREE.ConeGeometry(.26, .6, 14), '#f3a13a', 0, 0, -1.4, -Math.PI / 2);
    });
    parts.arms = [-1, 1].map(s => limb(s * .42, 1.4, .12, k => { k.add(new THREE.CapsuleGeometry(.12, .24, 4, 10), main, s * .06, -.14, .12, -.7, 0, s * .4); k.ball(s * .12, -.28, .3, .14, WHITE); }));
  } else {
    parts.body = limb(0, .62, 0, k => {
      if (id === 'yellow') { k.cyl(0, -.1, 0, .3, .62, .62, main, 20); k.cyl(0, .5, 0, .31, .31, .12, WHITE, 18); k.cyl(0, .6, 0, .3, .32, .28, main, 18); }
      else { k.cyl(0, 0, 0, .33, .38, .9, main, 18); k.cyl(0, .1, 0, .4, .41, .13, WHITE, 18); if (id === 'red') k.cyl(0, -.12, 0, .4, .58, .32, main, 18); else k.box(.02, .5, .35, .05, .22, .04, WHITE).box(.07, .5, .35, .14, .05, .04, WHITE); }
    });
    parts.arms = [-1, 1].map(s => limb(s * .36, 1.36, 0, k => {
      k.add(new THREE.CapsuleGeometry(.115, .34, 4, 10), main, s * .12, -.2, .04, -.15, 0, s * .5); k.ball(s * .24, -.44, .1, .15, WHITE);
      if (id === 'green' && s < 0) { k.ball(-.42, -.12, .34, .37, '#e0573a'); for (const r of [[0, 0], [0, Math.PI / 2], [Math.PI / 2, 0]]) k.add(new THREE.TorusGeometry(.374, .013, 5, 26), '#3a2320', -.42, -.12, .34, r[0], r[1]); }
      if (id === 'yellow' && s < 0) { k.add(Kit.B, '#5a3524', .02, -.3, .42, -.25, .4, 0, .42, .5, .05); k.add(Kit.B, '#5a3524', .38, -.3, .42, -.25, -.4, 0, .42, .5, .05); k.add(Kit.B, WHITE, .2, -.28, .38, -.25, 0, 0, .62, .44, .06); }
      if (id === 'red' && s > 0) { k.add(new THREE.CylinderGeometry(.05, .14, 1.9, 12), '#9a93b8', .1, -.05, .42, 0, 0, .65); k.add(new THREE.CylinderGeometry(.15, .15, .22, 12), '#d8d5e2', .7, -.84, .42, 0, 0, .65); k.add(new THREE.ConeGeometry(.17, .5, 12), '#dc3440', .9, -1.1, .42, 0, 0, .65 + Math.PI); }
    }));
    parts.legs = [-1, 1].map(s => limb(s * .19, .66, 0, k => { k.add(new THREE.CapsuleGeometry(.15, .28, 4, 10), id === 'yellow' ? WHITE : main, 0, -.26, 0); k.ball(0, -.53, .07, .18, WHITE, .95, .75, 1.35); }));
  }
  return parts;
}
function animate(m, t, speed) {
  const w = Math.sin(t * 11) * Math.min(1, speed / 5);
  if (m.fly) { m.g.children.forEach(c => { c.position.y = (c.userData.y ??= c.position.y) + .28 + Math.sin(t * 3) * .1; }); m.arms.forEach((a, i) => a.rotation.x = w * .3 * (i ? 1 : -1)); return; }
  m.legs.forEach((l, i) => l.rotation.x = w * .85 * (i ? 1 : -1)); m.arms.forEach((a, i) => a.rotation.x = -w * .5 * (i ? 1 : -1));
  m.head.position.y = 2.05 + Math.abs(w) * .09 + Math.sin(t * 2) * .015; m.head.rotation.z = w * .05;
}

// ---------- 校園 ----------
function flat(pts, color, y) {
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 40), new THREE.MeshLambertMaterial({ color })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; return m;
}
const M = pts => pts.map(([x, y]) => [wx(x), wz(y)]);
function strip(pts, w) { // 折線 → 路面多邊形
  const L = [], R = [];
  pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l * w / 2, (b[0] - a[0]) / l * w / 2]; L.push([p[0] + n[0], p[1] + n[1]]); R.unshift([p[0] - n[0], p[1] - n[1]]); });
  return L.concat(R);
}
const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const segD = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
const lineD = (x, y, L) => { let d = 1e9; for (let i = 1; i < L.length; i++) d = Math.min(d, segD(x, y, L[i - 1], L[i])); return d; };
const oval = (cx, cy, rx, ry, rot, sx = 1) => { const o = [], s = rx - ry, a = rad(rot); for (let i = 0; i < 64; i++) { const t = i / 64 * Math.PI * 2, x = Math.cos(t) * ry + (Math.cos(t) > 0 ? s : -s), y = Math.sin(t) * ry; o.push([cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]); } return o; };
const LOT = (() => { const [x, y] = [398, 698], a = rad(-10); return [[-42, -58], [42, -58], [42, 58], [-42, 58]].map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]); })();
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function instanced(kit, list, cast = true) { // list: [x,z,scale,rot]
  const m = new THREE.InstancedMesh(kit.geometry(), lam(), list.length), o = new THREE.Object3D();
  list.forEach(([x, z, s = 1, r = 0], i) => { o.position.set(x, 0, z); o.scale.setScalar(s); o.rotation.y = r; o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.castShadow = cast; m.receiveShadow = false; m.frustumCulled = false; return m;
}
function sign(text, w, h, o = {}) { // 文字看板
  const c = document.createElement('canvas'), q = 64; c.width = w * q; c.height = h * q; const g = c.getContext('2d');
  g.fillStyle = o.bg || '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = o.fg || '#1b5e35'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = [].concat(text), lh = c.height / lines.length; lines.forEach((t, i) => { let f = Math.min(lh * .72, o.max || 999); do { g.font = `800 ${f}px "Chiron GoRound TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif`; f -= 2; } while (g.measureText(t).width > c.width * .92 && f > 8); g.fillText(t, c.width / 2, lh * (i + .54)); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t })); if (!o.two) return m;
  const both = new THREE.Group(), b = m.clone(); b.rotation.y = Math.PI; m.position.z = .03; b.position.z = -.03; both.add(m, b); return both; // 兩面都能讀
}
function lights(sc, x, z, r) {
  sc.add(new THREE.HemisphereLight('#ffffff', '#b9d6a2', 2.1));
  const d = new THREE.DirectionalLight('#fff3dc', 2.3); d.position.set(x - r * .55, r * 1.1, z + r * .5); d.target.position.set(x, 0, z); d.castShadow = true; d.shadow.mapSize.set(2048, 2048);
  Object.assign(d.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 3 }); d.shadow.bias = -.0006; d.shadow.normalBias = .35; sc.add(d, d.target);
}

function buildCampus() {
  const sc = new THREE.Scene(); sc.background = C('#cdebf7'); sc.fog = new THREE.Fog('#d9f0ee', 130, 330); lights(sc, wx(640), wz(420), 172);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshLambertMaterial({ color: '#a8d48b' })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; sc.add(ground);
  sc.add(flat(M(FENCE), '#d8e7bd', .04), flat(M([[688, 190], [690, 278], [800, 296], [812, 420], [854, 424], [856, 196], [800, 190]]), '#c7cdca', .08), flat(M([[518, 236], [534, 212], [690, 236], [690, 262], [620, 262], [560, 250]]), '#cdd2cc', .08));
  ROADS.forEach((r, i) => { sc.add(flat(M(strip(r.pts, r.w + 6)), '#dcdcd2', .05 + i * .012), flat(M(strip(r.pts, r.w)), '#f3e6a8', .1 + i * .012)); });
  sc.add(flat(M(LOT), '#c4cac7', .06), flat(M(strip(WALK, 9)), '#efe7cf', .09));
  // 操場
  const T = TRACK; sc.add(flat(M(oval(...T.c, T.rx, T.ry, T.rot)), '#8d6a8c', .1), flat(M(oval(...T.c, T.rx - 15, T.ry - 15, T.rot)), '#d6b98c', .14));
  const k = new Kit(), f = (x, y, w, d, c, h) => { const [X, Y] = toMap({ c: T.c, rot: T.rot }, [x, y]); k.box(wx(X), 0, wz(Y), w * S, h, d * S, c, -rad(T.rot)); };
  f(0, 0, 118, 84, '#5fae5a', .2); for (const [x, y, w, d] of [[0, 0, 1, 84], [-58, 0, 1, 84], [58, 0, 1, 84], [0, -41, 116, 1], [0, 41, 116, 1]]) f(x, y, w, d, '#ffffff', .23);
  for (let i = 0; i < 4; i++) { const P = M(oval(...T.c, T.rx - 3 - i * 3.4, T.ry - 3 - i * 3.4, T.rot)); P.forEach((p, j) => { const q = P[(j + 1) % 64], l = Math.hypot(q[0] - p[0], q[1] - p[1]); k.box((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, l, .16, .14, '#e9dbe8', -Math.atan2(q[1] - p[1], q[0] - p[0])); }); }
  for (const s of [-1, 1]) { const [X, Y] = toMap({ c: T.c, rot: T.rot }, [s * 58, 0]); k.box(wx(X), 0, wz(Y), .25, 2.6, 6, '#ffffff', -rad(T.rot)); }
  // 球場
  const bc = { c: [580, 562], rot: -14 }; for (const [x, y, w, d, c, h] of [[0, 0, 74, 40, '#6f86c6', .15], [-24, 0, 14, 16, '#e8845a', .2], [24, 0, 14, 16, '#e8845a', .2], [0, 0, 1, 40, '#fff', .22]]) { const [X, Y] = toMap(bc, [x, y]); k.box(wx(X), 0, wz(Y), w * S, h, d * S, c, -rad(bc.rot)); }
  // 圍牆
  const walls = []; for (let i = 1; i < FENCE.length; i++) { if (i !== 4) { walls.push([FENCE[i - 1], FENCE[i]]); continue; } const [p, q] = [FENCE[3], FENCE[4]], at = y => [p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]), y]; let y = p[1]; for (const [m, n] of [...GATES, NAMEWALL].sort((a, b) => a[0] - b[0])) { if (m > y + 1) walls.push([at(y), at(m)]); y = n; } walls.push([at(y), q]); }
  // 大門：門柱與伸縮鐵門
  GATES.forEach(([m, n], gi) => { const X = wx(859), a = wz(m), b = wz(n), sl = gi ? 0 : b - a, xx = gi ? X : X - .75; /* 大門鐵門往校名牆側滑開 */ for (const z of [a, b]) k.box(X, 0, z, 1.1, 2.7, 1.1, '#5a5a58').box(X, 2.7, z, 1.4, .25, 1.4, '#8a8883'); for (const y of [.25, 1.65]) k.box(xx, y, (a + b) / 2 + sl, .14, .14, b - a - 1, '#8d8172'); for (let z = a + .8; z < b - .6; z += .42) k.box(xx, .15, z + sl, .12, 1.75, .16, '#a59a89'); sc.add(flat(M([[848, m + 1], [869, m + 1], [869, n - 1], [848, n - 1]]), '#c7cdca', .14)); });
  sc.add(flat(M(SIDEWALK.map(([x, y]) => [x + (x < 865 ? 2.5 : -2.5), y])), '#d9d3c4', .125));
  { // 校名牆
    const X = wx(859), a = wz(NAMEWALL[0]), b = wz(NAMEWALL[1]); k.box(X, 0, (a + b) / 2, .8, 2.6, b - a, '#4a4b4b').box(X, 2.6, (a + b) / 2, 1.1, .2, b - a + .3, '#77756f').box(X + 1.2, 0, (a + b) / 2, 1.2, .75, b - a, '#7cb35c'); const t = sign('宜蘭縣北成國民小學', 17, 1.6, { bg: '#4a4b4b', fg: '#e2bd58' }); t.position.set(X + .43, 1.65, (a + b) / 2); t.rotation.y = Math.PI / 2; sc.add(t); }
  for (const seg of walls) { const [a, b] = M(seg), l = Math.hypot(b[0] - a[0], b[1] - a[1]), r = -Math.atan2(b[1] - a[1], b[0] - a[0]), X = (a[0] + b[0]) / 2, Z = (a[1] + b[1]) / 2; k.box(X, 0, Z, l, .8, .5, '#b5694f', r); k.box(X, .8, Z, l, .2, .7, '#e5d9c4', r); k.box(X, 1, Z, l, .9, .7, '#7cb35c', r); }
  // 警衛室、噴水池、遊戲區
  const G = M([GUARD])[0]; k.box(G[0], 0, G[1], 4, 3, 6, '#f1e3cf').box(G[0], 1.1, G[1], 4.2, 1.2, 4.6, GLASS).box(G[0], 3, G[1], 5.4, .4, 7.4, '#5b5f63');
  const [fx, fz] = M([FOUNTAIN.c])[0], fr = FOUNTAIN.r * S; k.cyl(fx, 0, fz, fr + .7, fr + .9, .45, '#a7a59f', 40).cyl(fx, .45, fz, fr, fr, .7, '#3f86c4', 40).cyl(fx, 1.15, fz, fr + .15, fr + .15, .2, '#8f8d88', 40).cyl(fx, 1.3, fz, fr - .3, fr - .3, .12, '#7fbb55', 40);
  const [sx, sz] = M([[606, 288]])[0]; k.cyl(sx, 0, sz, 5.5, 5.5, .14, '#e6d3a3', 30).box(sx, 0, sz - 1, 2.4, 2.2, 2.4, '#7cc4ea').gable(sx, 3.6, sz - 1, 3, 3, 1.4, '#d9313b').add(Kit.B, '#e8a21c', sx, 1.2, sz + 2, .55, 0, 0, 1.4, .15, 4.4); for (const a of [-1.1, 1.1]) for (const b of [-1.1, 1.1]) k.box(sx + a, 0, sz - 1 + b, .18, 3.7, .18, '#ffffff');
  // 步行路線箭頭
  for (let i = 1; i < WALK.length; i++) { const [a, b] = M([WALK[i - 1], WALK[i]]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), r = -Math.atan2(b[1] - a[1], b[0] - a[0]); for (let d = 2; d < l - 1; d += 4) k.add(new THREE.CircleGeometry(.85, 3), '#ec6a18', a[0] + (b[0] - a[0]) * d / l, .2, a[1] + (b[1] - a[1]) * d / l, -Math.PI / 2, 0, r); }
  // 停車格
  const cars = [], lot = { c: [398, 698], rot: -10 }; for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const [X, Y] = toMap(lot, [s * 24, -50 + i * 12]); k.box(wx(X), 0, wz(Y), 5.6, .1, .16, '#ffffff', -rad(-10)); if (i < 8 && rnd() < .72) { const q = toMap(lot, [s * 24, -44 + i * 12]); cars.push([wx(q[0]), wz(q[1]), 1, -rad(-10) + Math.PI / 2]); } }
  for (let i = 0; i < 8; i++) { const x = wx(704 + i * 11), z = wz(222 + i * 1.5); k.box(x, 0, z, .16, .11, 5, '#ffffff'); }
  sc.add(k.mesh());
  const car = c => new Kit().box(0, .45, 0, 1.9, .75, 4.2, c).box(0, 1.2, -.2, 1.65, .65, 2.3, '#4b5b66').box(0, 1.8, -.2, 1.6, .1, 2.1, c).add(new THREE.CylinderGeometry(.36, .36, 2, 12), '#2c2c2c', 0, .38, 1.3, 0, 0, Math.PI / 2).add(new THREE.CylinderGeometry(.36, .36, 2, 12), '#2c2c2c', 0, .38, -1.3, 0, 0, Math.PI / 2);
  ['#f5f5f2', '#5f93c4', '#c9594c'].forEach((c, i) => { const L = cars.filter((_, j) => j % 3 === i); if (L.length) sc.add(instanced(car(c), L)); });
  // 入口拱門
  const gate = new THREE.Group(), gk = new Kit().box(-6, 0, 0, 1, 6, 1, '#ec6a18').box(6, 0, 0, 1, 6, 1, '#ec6a18').box(0, 5, 0, 13, 2.4, .8, '#ffffff'); gate.add(gk.mesh());
  for (const s of [0, 1]) { const t = sign('西側入口', 9, 1.8); t.position.set(0, 6.2, s ? -.42 : .42); t.rotation.y = s * Math.PI; gate.add(t); } const [gx, gz] = M([[524, 224]])[0]; gate.position.set(gx, 0, gz); gate.rotation.y = Math.PI / 2 - .5; sc.add(gate);
  BUILDINGS.forEach(b => sc.add(makeBuilding(b)));
  { const b = byId('deyu'), p = toMap(b, [b.door[0], b.parts[0][3] / 2 + 7.3]), t = sign('1F 攤位入口', 8, 1.5, { bg: '#ec6a18', fg: '#fff' }); t.position.set(wx(p[0]), 4.3, wz(p[1])); t.rotation.y = -rad(b.rot); sc.add(t); }
  // 吉祥物雕像
  [['blue', -3.6, .9, 1.15], ['yellow', -1.25, 2.2, 1.05], ['green', 1.35, 2.2, 1.15], ['red', 3.7, .9, 1.15]].forEach(([id, x, z, s]) => { const m = mascot(id); m.g.position.set(fx + z, 1.42, fz - x); m.g.scale.setScalar(s); m.g.rotation.y = Math.PI / 2 + x * .1; /* 面向大門 */ sc.add(m.g); });
  // 樹
  const palm = new Kit().cyl(0, 0, 0, .22, .36, 9.5, '#b7ab97', 8); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, c = i % 2 ? '#4f9a3f' : '#69b14b'; for (const [r, y, t, l] of [[.9, 10, .5, 2], [2.3, 9.9, -.35, 1.6]]) palm.add(Kit.B, c, Math.cos(a) * r, y, Math.sin(a) * r, 0, -a, t, l, .1, .75); }
  const tree = new Kit().cyl(0, 0, 0, .28, .4, 2.6, '#8a6a4c', 7), I = new THREE.IcosahedronGeometry(1, 1); [[0, 4.2, 0, 2.2, '#5da747'], [1.2, 3.5, .6, 1.5, '#72b956'], [-1.1, 3.6, -.5, 1.6, '#4f9840'], [.1, 5.5, -.2, 1.4, '#7fc560']].forEach(([x, y, z, r, c]) => tree.add(I, c, x, y, z, 0, 0, 0, r, r * .85, r));
  const pl = [], tl = []; for (let i = 0; i < 5; i++) pl.push([wx(710 + i * 21), wz(207 + i * 3)], [wx(710 + i * 21), wz(240 + i * 3)]); for (const [x, y] of [[804, 250], [804, 268], [804, 286], [848, 294], [848, 312], [848, 330]]) pl.push([wx(x), wz(y), .95]);
  const clear = (x, y, r) => !BUILDINGS.some(b => { const a = -rad(b.rot), u = (x - b.c[0]) * Math.cos(a) - (y - b.c[1]) * Math.sin(a), v = (x - b.c[0]) * Math.sin(a) + (y - b.c[1]) * Math.cos(a); return b.parts.some(p => Math.abs(u - p[0]) < p[2] / 2 + r && Math.abs(v - p[1]) < p[3] / 2 + r); }) && lineD(x, y, WALK) > r + 5 && !ROADS.some(q => lineD(x, y, q.pts) < q.w / 2 + r) && !inPoly(x, y, LOT);
  for (const [x, y] of [[684, 222], [682, 238], [686, 254], [850, 186], [848, 346], [846, 362], [848, 384], [846, 404], [600, 262], [588, 268], [624, 262], [590, 312], [622, 318], [600, 326], [576, 300], [700, 346], [724, 347], [748, 350], [772, 354], [670, 402], [694, 406], [718, 410], [722, 430], [720, 456], [718, 482], [724, 506], [490, 400], [488, 430], [492, 470], [496, 505], [530, 382], [560, 380], [640, 545], [660, 560], [690, 548], [630, 575], [720, 535], [760, 522]]) tl.push([wx(x), wz(y), .8 + rnd() * .45, rnd() * 6]);
  const houses = []; for (let x = 240; x < 1100; x += 19) for (let y = -20; y < 960; y += 19) { const X = x + rnd() * 6, Y = y + rnd() * 6; if (inPoly(X, Y, FENCE) || lineD(X, Y, FENCE.concat([FENCE[0]])) < 13 || !clear(X, Y, 9)) continue; const park = (X < 500 && Y < 560) || (X < 690 && Y < 170 && Y > 60) || X < 360; if (park) { if (rnd() < .3) tl.push([wx(X), wz(Y), .9 + rnd() * .7, rnd() * 6]); } else if (lineD(X, Y, WALK) > 24 && !(X > 880 && X < 960 && Y > 170 && Y < 350) && rnd() < .86) houses.push([X, Y]); }
  sc.add(instanced(palm, pl), instanced(tree, tl));
  const hk = new Kit(), hc = ['#eef0ea', '#e7e2d6', '#dfe6e4', '#efe4d8', '#e4e4e4'], hr = ['#cfd3cf', '#c9b8a8', '#b9c6c8', '#d3a893']; houses.forEach(([x, y]) => { const w = 5 + rnd() * 2.2, d = 5 + rnd() * 2.2, h = 4 + rnd() * 4.5, r = -rad(y > 600 ? -15 : 6); hk.box(wx(x), 0, wz(y), w, h, d, hc[rnd() * 5 | 0], r); hk.box(wx(x), h, wz(y), w + .5, .4, d + .5, hr[rnd() * 4 | 0], r); }); const hm = hk.mesh(); hm.castShadow = false; sc.add(hm);
  sc.add(makeBalloon());
  { // 大門口的活動總表看板
    const [x, z] = M([GATEBOARD])[0], m = new Kit().box(x, 0, z - 2.5, .22, 4.5, .22, '#8a5a3c').box(x, 0, z + 2.5, .22, 4.5, .22, '#8a5a3c').box(x, 1.2, z, .16, 3, 5, '#1b5e35').box(x, 4.2, z, .9, .22, 6, '#ec6a18').mesh(), t = sign(['1/9・1/10', '活動總表', '點這裡看'], 4.7, 2.7, { bg: '#1b5e35', fg: '#fff', two: 1 });
    t.position.set(x, 2.7, z); t.rotation.y = Math.PI / 2; for (const c of t.children) c.position.z *= 4; sc.add(m, t);
    for (const o of [m, ...t.children]) { o.userData.sel = 'agenda'; agendaPick.push(o); }
  }
  // 廁所指示牌
  toilets().forEach(({ p }) => { const q = new THREE.Group(); q.add(new Kit().box(0, 0, 0, .2, 2.6, .2, '#8b9aa5').mesh()); const t = sign('廁所', 2.2, 1.1, { bg: '#4b9ad4', fg: '#fff', two: 1 }); t.position.set(0, 3, 0); q.add(t); q.position.set(wx(p[0]), 0, wz(p[1])); sc.add(q); });
  return sc;
}

// 熱氣球：點了會開活動總表
let balloon = null; const agendaPick = [];
function makeBalloon() {
  const g = balloon = new THREE.Group(), k = new Kit(), col = ['#ec6a18', '#ffffff', '#5fae5a', '#ffffff'];
  const pts = [[1.5, 0], [2.6, 1.4], [5, 4.4], [7.6, 8], [8.8, 11.2], [8.6, 14.4], [7, 17.2], [4.2, 19.2], [0.01, 20]].map(p => new THREE.Vector2(...p));
  const curve = new THREE.SplineCurve(pts).getPoints(26); for (let i = 0; i < 16; i++) k.add(new THREE.LatheGeometry(curve, 3, i * Math.PI / 8, Math.PI / 8), col[i % 4], 0, 6, 0);
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(new THREE.CylinderGeometry(.05, .05, 4.2, 5), '#7a5a3c', a * 1.15, 4.2, b * 1.15);
  k.box(0, 0, 0, 2.8, 2.1, 2.8, '#b9824d').box(0, 2.1, 0, 3.1, .25, 3.1, '#8a5a3c').box(0, .7, 0, 2.9, .2, 2.9, '#8a5a3c').cyl(0, -14.5, 0, .05, .05, 14.5, '#7a5a3c', 5);
  k.box(0, -.35, 0, 11.4, .2, .2, '#8a5a3c');
  const m = k.mesh(), t = sign('活動總表', 11, 3, { bg: '#1b5e35', fg: '#fff', two: 1 }); t.position.y = -2; g.add(m, t);
  for (const o of [m, ...t.children]) { o.userData.sel = 'agenda'; agendaPick.push(o); }
  g.position.set(wx(BALLOON[0]), 14.5, wz(BALLOON[1])); return g;
}

// ---------- 德育樓 1F ----------
const boothMeshes = [], picks = { in: boothMeshes, f3: [], le: [] };
function buildHall() {
  const sc = new THREE.Scene(); sc.background = C('#a5d38a'); lights(sc, 0, 0, 44);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: '#a5d38a' })); g.rotation.x = -Math.PI / 2; g.position.y = -.2; g.receiveShadow = true; sc.add(g);
  const H = HALL.map(([x, y]) => [hx(x), hz(y)]); sc.add(flat(H, '#fbe3d3', 0));
  const k = new Kit();
  for (let x = 150; x < 1312; x += 58) { const top = x < 1030 ? 562 : 847; k.box(hx(x), 0, (hz(top) + hz(1035)) / 2, .06, .02, hz(1035) - hz(top), '#f3cdb6'); }
  for (let y = 600; y < 1035; y += 58) { const r = y > 847 ? 1312 : 1030; k.box((hx(110) + hx(r)) / 2, 0, hz(y), hx(r) - hx(110), .02, .06, '#f3cdb6'); }
  const wall = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), r = -Math.atan2(b[1] - a[1], b[0] - a[0]); k.box((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, l + .5, 1.7, .5, '#fff6ec', r); k.box((a[0] + b[0]) / 2, 1.7, (a[1] + b[1]) / 2, l + .7, .28, .7, '#ec6a18', r); };
  for (let i = 0; i < 4; i++) wall(H[i], H[i + 1]); wall(H[5], H[0]);
  const z = hz(1035); [[110, HALL_DOOR[0]], [HALL_DOOR[1], HALL_GAP[0]], [HALL_GAP[1], 1312]].forEach(([a, b]) => wall([hx(a), z], [hx(b), z]));
  k.box(hx(254), .01, z, hx(337) - hx(172), .05, 1.6, '#f5b69a').box(hx(882), .01, z, hx(958) - hx(806), .05, 1.6, '#f5cdbb');
  k.add(new THREE.CircleGeometry(1.5, 3), '#ec6a18', hx(254), .08, z + 2.6, -Math.PI / 2, 0, Math.PI / 2);
  // 服務台
  const dx = hx(DESK.x), dz = hz(DESK.y); k.box(dx, 0, dz, DESK.w * HS, 1.1, 1.3, '#8cc56f').box(dx, 1.1, dz, DESK.w * HS + .4, .16, 1.7, '#ffffff');
  sc.add(k.mesh()); const ds = sign('服務台　闖關卡／兌獎', 9, 1.2, { bg: '#1b5e35', fg: '#fff', two: 1 }); ds.position.set(dx, 3, dz + .5); sc.add(ds);
  const dk = new Kit(); for (const s of [-1, 1]) dk.box(dx + s * 4.3, 0, dz + .5, .14, 3.6, .14, '#ffffff'); sc.add(dk.mesh());
  const es = sign('攤位闖關活動入口', 9, 1.3, { bg: '#ec6a18', fg: '#fff' }); es.rotation.x = -Math.PI / 2; es.position.set(hx(254), .05, z + 5); sc.add(es); const ek = new Kit(); for (const s of [-1, 1]) ek.box(hx(254) + s * 4.2, 0, z, .5, 2.8, .5, '#ec6a18'); sc.add(ek.mesh());
  stairs(sc, PAD.in, '往 3F 教室', 1);
  const roof = ['#ec6a18', '#ffffff', '#f08d72', '#8cc56f'];
  BOOTHS.forEach((b, i) => {
    const q = new THREE.Group(), kk = new Kit(), w = 3.3, d = 1.9, c = roof[(b.n * 3) % 4 === 1 ? 0 : b.n % 4];
    kk.box(0, 0, .35, w - .5, .95, .8, '#ffffff').box(0, .95, .35, w - .3, .08, 1, '#e9d2b8').box(0, 0, -.85, w - .1, 2.5, .08, '#fff2e6'); for (const s of [-1, 1]) for (const t of [-.88, .88]) kk.box(s * (w / 2 - .08), 0, t, .09, 2.7, .09, '#d9d9d6');
    kk.add(new THREE.ConeGeometry(.7071, 1, 4, 1, false, Math.PI / 4), c, 0, 3.35, 0, 0, 0, 0, w + .1, .95, d + .3).box(0, 2.6, 0, w + .1, .3, d + .3, c === '#ffffff' ? '#ec6a18' : '#ffffff');
    const m = kk.mesh(); m.userData.sel = 'booth-' + b.n; q.add(m);
    const s1 = sign(b.name.includes(' ') && b.n !== 11 ? b.name.split(' ') : b.name, 3, .9, { fg: '#1b5e35', max: 40 }); s1.position.set(0, 1.95, -.79); q.add(s1);
    const s2 = sign(String(b.n), 2.6, .8, { bg: '#ec6a18', fg: '#fff' }); s2.position.set(0, .5, .77); q.add(s2);
    const s3 = s1.clone(); s3.rotation.y = Math.PI; s3.position.set(0, 1.7, -.91); q.add(s3);
    q.rotation.y = { s: 0, n: Math.PI, w: -Math.PI / 2 }[b.f]; q.position.set(hx(b.x), 0, hz(b.y)); sc.add(q); boothMeshes.push(m);
  });
  const pot = new Kit().cyl(0, 0, 0, .5, .36, .7, '#f08d72', 12).ball(0, 1.3, 0, .75, '#6fb556'); sc.add(instanced(pot, [[140, 600], [1000, 600], [140, 1005], [655, 1010], [1290, 1015]].map(([x, y]) => [hx(x), hz(y)])));
  return sc;
}
// 攤位前方的站立點
const boothSpot = b => { const o = { s: [0, 1.9], n: [0, -1.9], w: [-1.9, 0] }[b.f]; return [hx(b.x) + o[0], hz(b.y) + o[1]]; };

// 樓梯：走上去就換樓層（海報沒有標示樓梯，位置為示意）
function stairs(sc, [x, z], text, up) {
  const k = new Kit().box(x, 0, z, 3.6, .08, 2.6, '#1f6fd0'); for (let i = 0; i < 5; i++) up ? k.box(x - 1.2 + i * .6, .08, z, .6, .22 * (i + 1), 1.9, '#e9f1fa') : k.box(x - 1.2 + i * .6, .08, z, .6, .22 * (5 - i), 1.9, '#e9f1fa');
  sc.add(k.mesh()); const t = sign(text, 4.4, .95, { bg: '#1f6fd0', fg: '#fff', two: 1 }); t.position.set(x, 3.1, z); sc.add(t); const p = new Kit(); for (const s of [-1, 1]) p.box(x + s * 2.1, 0, z, .12, 3.5, .12, '#ffffff'); sc.add(p.mesh());
}
function shell(I, floor, doorAtSouth) { // 地板與外牆
  const sc = new THREE.Scene(); sc.background = C('#a5d38a'); lights(sc, 0, (I.z0 + I.z1) / 2, 36);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: '#a5d38a' })); g.rotation.x = -Math.PI / 2; g.position.y = -.2; g.receiveShadow = true;
  sc.add(g, flat([[-I.x, I.z0], [I.x, I.z0], [I.x, I.z1], [-I.x, I.z1]], floor, 0));
  const k = new Kit(), wall = (x, z, w, d) => { k.box(x, 0, z, w, 1.7, d, '#fff6ec').box(x, 1.7, z, w + .2, .26, d + .2, '#ec6a18'); I.solid.push([x, z, w, d]); }, zm = (I.z0 + I.z1) / 2, L = I.z1 - I.z0;
  wall(0, I.z0, I.x * 2, .5); wall(-I.x, zm, .5, L); wall(I.x, zm, .5, L);
  if (doorAtSouth) for (const s of [-1, 1]) wall(s * (I.x + I.door) / 2, I.z1, I.x - I.door, .5); else wall(0, I.z1, I.x * 2, .5);
  return { sc, k, wall };
}
// 教室螢幕：三個時段的時間、講師與照片
function roomScreen(r, i) {
  const c = document.createElement('canvas'); c.width = 896; c.height = 448; const g = c.getContext('2d'), F = '"Chiron GoRound TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 896, 448); g.fillStyle = '#1b5e35'; g.fillRect(0, 0, 896, 76); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `800 48px ${F}`; g.fillText(`教室 ${r.toUpperCase()}`, 448, 41);
  SLOTS.forEach((s, n) => {
    const x = 150 + n * 298, P = photosOf(n, i), R = P.length > 1 ? 62 : 84; g.fillStyle = '#b84a08'; g.font = `800 40px ${F}`; g.fillText(s.t[0], x, 116); g.fillStyle = '#1b5e35'; const w = s.c[i][0]; g.font = `800 ${w.length > 4 ? 34 : 46}px ${F}`; g.fillText(w, x, 402, 280);
    P.forEach((src, j) => { const im = new Image(), cx = x + (P.length > 1 ? (j ? 66 : -66) : 0); im.onload = () => { g.save(); g.beginPath(); g.arc(cx, 254, R, 0, 7); g.clip(); g.drawImage(im, cx - R, 254 - R, R * 2, R * 2); g.restore(); t.needsUpdate = true; }; im.src = src; });
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(7, 3.5), new THREE.MeshBasicMaterial({ map: t }));
}
function buildF3() {
  const I = INDOOR.f3, { sc, k } = shell(I, '#fbe3d3'), tint = ['#dff0fa', '#fdf0cf', '#eaf4cf', '#fbdcd8', '#e6e2f5'], S1 = I.solid;
  k.box(0, .01, 4, I.x * 2 - .5, .03, .12, '#f3cdb6');
  const low = (x, z, w, d) => { k.box(x, 0, z, w, 1.5, d, '#ffffff').box(x, 1.5, z, w + .1, .16, d + .1, '#8cc56f'); S1.push([x, z, w, d]); };
  for (let i = 0; i < 6; i++) low(-27.5 + i * 11, -3.4, .3, 9.8);
  ROOMS.forEach((r, i) => {
    const x = roomX(i), z = 1.5, q = new Kit(); sc.add(flat([[x - 5.4, -8.2], [x + 5.4, -8.2], [x + 5.4, z], [x - 5.4, z]], tint[i], .03));
    low(x - 1.45, z, 8.1, .3); low(x + 5.2, z, .6, .3); k.box(x + 3.75, .04, z, 2.3, .03, 1, '#f5b69a');
    q.box(x, .9, -8.05, 7.4, 3.9, .2, '#5b5f63').box(x - 3.6, 0, -7.1, 1.7, 1, .8, '#c98f56').box(x - 3.6, 1, -7.1, .7, .45, .06, '#4b5b66'); S1.push([x, -8, 8, .6], [x - 3.6, -7.1, 1.7, .8]);
    for (const dx of [-3.3, -.4, 2.5]) for (const dz of [-4.6, -2.8, -1]) { q.box(x + dx, .72, dz, 1.6, .08, .62, '#e0b98a').box(x + dx - .7, 0, dz, .07, .72, .5, '#9aa3a8').box(x + dx + .7, 0, dz, .07, .72, .5, '#9aa3a8').box(x + dx, .8, dz, .5, .03, .34, '#4b5b66'); for (const s of [-.4, .4]) q.cyl(x + dx + s, 0, dz + .55, .2, .2, .45, '#ec6a18', 10); S1.push([x + dx, dz, 1.6, .62]); }
    const m = q.mesh(); m.userData.sel = 'room-' + r; sc.add(m); picks.f3.push(m);
    const t = roomScreen(r, i); t.position.set(x, 2.85, -7.92); sc.add(t);
    const d = sign(`教室 ${r.toUpperCase()}`, 2.6, .8, { bg: '#1b5e35', fg: '#fff', two: 1 }); d.position.set(x - 1.4, 2.3, z); sc.add(d); const dp = new Kit().box(x - 2.5, 1.5, z, .08, 1.1, .08, '#ffffff').box(x - .3, 1.5, z, .08, 1.1, .08, '#ffffff'); sc.add(dp.mesh());
  });
  { // 報名看板，點了會開課程表與報名按鈕
    const x = -17.6, z = 5.1, m = new Kit().box(x - 1.5, 0, z, .12, 2.7, .12, '#ffffff').box(x + 1.5, 0, z, .12, 2.7, .12, '#ffffff').box(x, 1.3, z, 3.2, 1.4, .12, '#ec6a18').mesh(); m.userData.sel = 'f3'; sc.add(m); picks.f3.push(m);
    const t = sign(['3F 課程', Date.now() < Date.parse(SIGNUP_END) ? '線上報名' : '課程表'], 3, 1.25, { bg: '#ec6a18', fg: '#fff' }), b = t.clone(); t.position.set(x, 2, z + .08); b.position.set(x, 2, z - .08); b.rotation.y = Math.PI; sc.add(t, b); I.solid.push([x, z, 3.2, .3]);
  }
  sc.add(k.mesh()); stairs(sc, PAD.f3, '往 1F 攤位'); return sc;
}
function buildTalk() {
  const I = INDOOR.le, { sc, k } = shell(I, '#f0dcbf', true), q = new Kit();
  k.box(0, .02, 2, 2.6, .03, 21, '#d8694c').box(0, .01, I.z1, I.door * 2, .05, 1.6, '#f5b69a');
  q.box(0, 0, -10.3, 13, .5, 4.4, '#c98f56').box(0, .9, -12.6, 12.4, 5.2, .25, '#5b5f63').box(-4.6, .5, -9.6, 1.1, 1.2, .7, '#8a5a3c').box(-4.6, 1.7, -9.6, .5, .3, .06, '#4b5b66'); I.solid.push([0, -10.4, 13, 4.7]);
  for (const s of [-1, 1]) { I.solid.push([s * 4.9, .2, 6.4, 10.6]); for (let r = 0; r < 7; r++) for (let c = 0; c < 6; c++) { const x = s * (2.3 + c * 1.05), z = -4.6 + r * 1.6; q.box(x, .42, z, .72, .1, .7, '#4f9c8e').box(x, .5, z + .33, .72, .75, .1, '#4f9c8e').box(x, 0, z, .5, .42, .5, '#8b9aa5'); } }
  // 兩側書牆
  const bc = ['#d9313b', '#e8a21c', '#a3bf2b', '#7cc4ea', '#ec6a18', '#4d5aa8']; for (const s of [-1, 1]) for (let i = 0; i < 22; i++) q.box(s * 9.05, 1.95, -9 + i * .92, .5, .9 + (i * 7 % 5) * .13, .7, bc[(i * 5 + (s > 0 ? 2 : 0)) % 6]);
  const m = q.mesh(); m.userData.sel = 'talk'; sc.add(k.mesh(), m); picks.le.push(m);
  const t = sign(['專題演講', TALK.title, TALK.who, TALK.t.join('~')], 11.8, 4.8, { fg: '#1b5e35', max: 74 }); t.position.set(0, 3.5, -12.45); sc.add(t);
  return sc;
}
