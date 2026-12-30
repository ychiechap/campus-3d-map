// 操作、路線、面板
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const tw = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value])); return { d: `${p.year}-${p.month}-${p.day}`, t: `${p.hour}:${p.minute}` }; };
const st = { day: tw().d === EVENT.iso[9] ? 9 : 10, mode: 'out', char: 'blue', path: null, dest: null, sel: null, started: false, flat: 'out' };
try { const c = localStorage.getItem('map-char'); if (CHARS.some(x => x.id === c)) st.char = c; } catch {}

// ---------- 可走範圍與路線 ----------
const boxHit = (x, z, cx, cz, w, d, r) => Math.abs(x - cx) < w / 2 + r && Math.abs(z - cz) < d / 2 + r;
const inGate = (x, y) => x > 850 && x < 866 && y > GATES[0][0] && y < GATES[0][1];
const NAV = {
  out: { x0: wx(325), z0: wz(100), nx: 245, nz: 302, q: 1, free(x, z, r = .6) {
    const X = x / S + OX, Y = z / S + OY;
    if (!inPoly(X, Y, FENCE) && !inPoly(X, Y, LOT) && lineD(X, Y, WALK) > 22 && !inPoly(X, Y, SIDEWALK) && !inGate(X, Y)) return false;
    const g = inGate(X, Y); if (g ? Math.min(Y - GATES[0][0], GATES[0][1] - Y) * S < r + .6 : lineD(X, Y, FENCE) * S < r + .45 || Math.hypot(X - FOUNTAIN.c[0], Y - FOUNTAIN.c[1]) * S < FOUNTAIN.r * S + .9 + r || boxHit(X, Y, ...GUARD, 9.5, 14, r / S) || boxHit(X, Y, ...GATEBOARD, 1.2, 13.4, r / S)) return false;
    return !BUILDINGS.some(b => { const a = -rad(b.rot), c = Math.cos(a), s = Math.sin(a), u = ((X - b.c[0]) * c - (Y - b.c[1]) * s) * S, v = ((X - b.c[0]) * s + (Y - b.c[1]) * c) * S; return b.parts.some(p => boxHit(u, v, p[0] * S, p[1] * S, p[2] * S, p[3] * S, r + .3)); });
  } },
  in: { x0: hx(105), z0: hz(555), nx: 134, nz: 54, q: .5, free(x, z, r = .45) {
    const X = x / HS + HX, Y = z / HS + HY;
    return inPoly(X, Y, HALL) && lineD(X, Y, HALL.concat([HALL[0]])) * HS > r + .3 && !boxHit(x, z, hx(DESK.x), hz(DESK.y), DESK.w * HS, 1.6, r) && !BOOTHS.some(b => boxHit(x, z, hx(b.x), hz(b.y), b.f === 'w' ? 1.9 : 3.3, b.f === 'w' ? 3.3 : 1.9, r));
  } }
};
for (const [m, I] of Object.entries(INDOOR)) NAV[m] = { x0: -I.x, z0: I.z0, nx: Math.round(I.x * 2 / .4) + 1, nz: Math.round((I.z1 - I.z0) / .4) + 1, q: .4, free: (x, z, r = .42) => Math.abs(x) < I.x && z > I.z0 && z < I.z1 && !I.solid.some(b => boxHit(x, z, ...b, r)) };
function grid(n) { if (!n.g) { n.g = new Uint8Array(n.nx * n.nz); const r = n.q > .6 ? .9 : .55; for (let j = 0; j < n.nz; j++) for (let i = 0; i < n.nx; i++) n.g[j * n.nx + i] = n.free(n.x0 + i * n.q, n.z0 + j * n.q, r) ? 1 : 0; } return n.g; }
function snap(n, x, z) { // 最近的可走格
  const g = grid(n), I = Math.round((x - n.x0) / n.q), J = Math.round((z - n.z0) / n.q); let best = -1, bd = 1e9;
  for (let R = 0; R < 60 && (best < 0 || R * R <= bd); R++) for (let j = J - R; j <= J + R; j++) for (let i = I - R; i <= I + R; i++) { if (Math.max(Math.abs(i - I), Math.abs(j - J)) !== R || i < 0 || j < 0 || i >= n.nx || j >= n.nz || !g[j * n.nx + i]) continue; const d = (i - I) ** 2 + (j - J) ** 2; if (d < bd) bd = d, best = j * n.nx + i; }
  return best;
}
function findPath(mode, from, to) {
  const n = NAV[mode], g = grid(n), a = snap(n, ...from), b = snap(n, ...to), W = n.nx; if (a < 0 || b < 0) return null;
  const G = new Float32Array(g.length).fill(1e9), P = new Int32Array(g.length).fill(-1), done = new Uint8Array(g.length), H = [], bx = b % W, bz = b / W | 0;
  const h = i => Math.hypot(i % W - bx, (i / W | 0) - bz);
  const push = (i, f) => { let k = H.length; H.push([f, i]); while (k) { const p = (k - 1) >> 1; if (H[p][0] <= H[k][0]) break; [H[p], H[k]] = [H[k], H[p]]; k = p; } };
  const pop = () => { const t = H[0], e = H.pop(); if (H.length) { H[0] = e; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[k][0] <= H[c][0]) break; [H[k], H[c]] = [H[c], H[k]]; k = c; } } return t[1]; };
  G[a] = 0; push(a, h(a));
  while (H.length) {
    const c = pop(); if (done[c]) continue; done[c] = 1; if (c === b) break; const x = c % W, z = c / W | 0;
    for (let dz = -1; dz < 2; dz++) for (let dx = -1; dx < 2; dx++) { const X = x + dx, Z = z + dz, i = Z * W + X; if (!(dx || dz) || X < 0 || Z < 0 || X >= W || Z >= n.nz || !g[i] || done[i] || (dx && dz && (!g[z * W + X] || !g[Z * W + x]))) continue; const q = G[c] + (dx && dz ? 1.4142 : 1); if (q < G[i]) { G[i] = q; P[i] = c; push(i, q + h(i)); } }
  }
  if (P[b] < 0 && a !== b) return null;
  let L = []; for (let c = b; c >= 0; c = P[c]) L.unshift([n.x0 + (c % W) * n.q, n.z0 + (c / W | 0) * n.q]);
  const see = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.ceil(l / (n.q * .5)); for (let i = 1; i < m; i++) { const I = Math.round((p[0] + (q[0] - p[0]) * i / m - n.x0) / n.q), J = Math.round((p[1] + (q[1] - p[1]) * i / m - n.z0) / n.q); if (!g[J * W + I]) return false; } return true; };
  const O = [L[0]]; let i = 0; while (i < L.length - 1) { let j = L.length - 1; while (j > i + 1 && !see(L[i], L[j])) j--; O.push(L[j]); i = j; }
  return O;
}
const pathLen = (p, L) => { let d = 0, a = p; for (const b of L) d += Math.hypot(b[0] - a[0], b[1] - a[1]), a = b; return d; };

// ---------- 3D ----------
let R3 = null, me2 = null, cam, scenes = {}, me, blob, dots, ring, labels = [];
const pos = { x: 0, z: 0, face: Math.PI }, view = { yaw: 0, pitch: .42, dist: 27, drag: 0 }, keys = {}, joy = { x: 0, y: 0 };
const where = { out: null };
function portraits() {
  const sc = new THREE.Scene(); lights(sc, 0, 0, 8); const c = new THREE.PerspectiveCamera(26, 1, .1, 50); c.position.set(.9, 2.3, 8.2); c.lookAt(.02, 1.62, 0);
  R3.setPixelRatio(1); R3.setSize(260, 260, false); R3.setClearColor(0, 0);
  CHARS.forEach(o => { const m = mascot(o.id); animate(m, .5, 0); sc.add(m.g); R3.render(sc, c); o.img = $('view').toDataURL('image/png'); sc.remove(m.g); });
}
function setChar(id) {
  st.char = id; try { localStorage.setItem('map-char', id); } catch {}
  if (R3) { if (me) me.g.removeFromParent(); me = mascot(id); me.g.traverse(o => { o.castShadow = false; }); scenes[st.mode].add(me.g); }
  document.querySelectorAll('.chars button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === id));
}
const charHTML = () => CHARS.map(c => `<button data-c="${c.id}" aria-pressed="${c.id === st.char}">${c.img ? `<img alt="" src="${c.img}">` : ''}${c.name}</button>`).join('');

function initMarks() {
  const g = new THREE.CircleGeometry(.42, 16); g.rotateX(-Math.PI / 2);
  dots = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#1f6fd0' }), 400); dots.count = 0; dots.frustumCulled = false;
  const t = new THREE.TorusGeometry(1.1, .16, 8, 36); t.rotateX(Math.PI / 2); ring = new THREE.Mesh(t, new THREE.MeshBasicMaterial({ color: '#1f6fd0' })); ring.visible = false;
  me2 = new THREE.Group(); { const a = new THREE.CircleGeometry(1, 48), c = new THREE.RingGeometry(.95, 1.25, 40); a.rotateX(-Math.PI / 2); c.rotateX(-Math.PI / 2); me2.add(new THREE.Mesh(a, new THREE.MeshBasicMaterial({ color: '#1f6fd0', transparent: true, opacity: .16, depthWrite: false })), new THREE.Mesh(c, new THREE.MeshBasicMaterial({ color: '#1f6fd0' }))); me2.visible = false; }
  const b = new THREE.CircleGeometry(.75, 24); b.rotateX(-Math.PI / 2); blob = new THREE.Mesh(b, new THREE.MeshBasicMaterial({ color: '#17301c', transparent: true, opacity: .28, depthWrite: false }));
}
function drawDots() {
  if (!R3) return; dots.count = 0; ring.visible = false; if (!st.path) return;
  const o = new THREE.Object3D(), gap = st.mode !== 'out' ? 1.3 : 2.4; let a = [pos.x, pos.z], n = 0, left = gap;
  for (const b of st.path) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); let d = left; while (d < l && n < 400) { o.position.set(a[0] + (b[0] - a[0]) * d / l, st.mode !== 'out' ? .1 : .3, a[1] + (b[1] - a[1]) * d / l); o.scale.setScalar(st.mode !== 'out' ? .6 : 1); o.updateMatrix(); dots.setMatrixAt(n++, o.matrix); d += gap; } left = d - l; a = b; }
  dots.count = n; dots.instanceMatrix.needsUpdate = true; ring.visible = true; ring.position.set(a[0], .3, a[1]);
}
function setMode(m, x, z, yaw = 0) {
  st.mode = m; const s = scenes[m]; if (s) { s.add(me.g, blob, dots, ring); if (m === 'out') s.add(me2); R3.shadowMap.needsUpdate = true; }
  pos.x = x; pos.z = z; view.yaw = yaw; pos.face = yaw + Math.PI; view.dist = m === 'out' ? 27 : 18; view.pitch = m === 'out' ? .42 : .62; view.turn = null; view.jump = true; stop(true); $('enter').hidden = true;
}
const wipe = () => { const w = $('wipe'); w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); };
const goIn = () => { if (st.day !== 10) setDay(10); where.out = null; wipe(); setMode('in', hx(254), hz(940)); };
const HOME = { in: 'deyu', f3: 'deyu', le: 'leyue' }; // 室內場景屬於哪一棟
const enter = m => { if (m === 'in') return goIn(); if (st.day !== 10) setDay(10); wipe(); m === 'f3' ? setMode('f3', PAD.f3[0] + 3.4, PAD.f3[1]) : setMode('le', 0, 10); };
const downstairs = () => { wipe(); setMode('in', PAD.in[0] - .2, PAD.in[1] - 3.2); };
const onPad = r => PAD[st.mode] && Math.abs(pos.x - PAD[st.mode][0]) < 1.8 + r && Math.abs(pos.z - PAD[st.mode][1]) < 1.3 + r;
// 走進德育樓南側就到 1F 攤位；在 1F 走出入口就回到校園
function walkThrough(vx, vz) {
  const sp = Math.hypot(vx, vz);
  if (st.mode !== 'out') {
    if (onPad(.1) && ((PAD[st.mode][0] - pos.x) * vx + (PAD[st.mode][1] - pos.z) * vz) > 0 && (!(st.walk && st.dest) || st.hop === 'pad')) { closePanel(); return st.chain && st.hop === 'pad' ? arrive() : st.mode === 'in' ? enter('f3') : downstairs(); }
    if (st.mode === 'le' && vz > sp * .5 && pos.z > INDOOR.le.z1 - 1.3 && Math.abs(pos.x) < INDOOR.le.door) { closePanel(); return goOut(); }
  }
  if (st.mode === 'f3' || st.mode === 'le') return;
  if (st.mode === 'in') { if (vz > sp * .5 && pos.z > hz(1035) - 1.3 && pos.x > hx(HALL_DOOR[0]) && pos.x < hx(HALL_DOOR[1])) { closePanel(); goOut(); } return; }
  if (st.day !== 10) return;
  for (const id of ['deyu', 'leyue']) if (!(st.walk && st.dest) || st.hop === id) if (atBuilding(byId(id), vx, vz, sp)) { closePanel(); return st.chain && st.hop === id ? arrive() : enter(id === 'deyu' ? 'in' : 'le'); }
}
function atBuilding(b, vx, vz, sp) {
  const a = -rad(b.rot), c = Math.cos(a), s = Math.sin(a), X = pos.x - wx(b.c[0]), Z = pos.z - wz(b.c[1]), p = b.parts[0], u = X * c - Z * s, v = X * s + Z * c;
  if (b.id === 'leyue') { const gap = u - p[2] * S / 2, into = -(vx * c - vz * s) / sp; return gap > 0 && gap < 2.4 && Math.abs(v - b.door[1] * S) < 3.6 && into > .5; } // 東側門
  const gap = v - p[3] * S / 2, into = -(vx * s + vz * c) / sp, atDoor = Math.abs(u - b.door[0] * S) < 4.5;
  return gap > 0 && gap < (atDoor ? 2.6 : 1.5) && Math.abs(u) < p[2] * S / 2 && into > .5;
}
const goOut = () => { const id = HOME[st.mode] || 'deyu', p = doorOf(byId(id)), e = id === 'leyue'; wipe(); setMode('out', wx(p[0]) + (e ? 2 : 0), wz(p[1]) + (e ? 0 : 2), e ? Math.PI / 2 : 0); pos.face = e ? Math.PI / 2 : 0; };

function makeLabels() {
  const add = (mode, x, y, z, pri, cls, id, html) => { const e = document.createElement('button'); e.className = cls; e.tabIndex = -1; e.innerHTML = html; e.onclick = () => select(id); $('labels').append(e); labels.push({ e, mode, v: new THREE.Vector3(x, y, z), pri, id, w: 0 }); return e; };
  BUILDINGS.forEach(b => { const o = buildings.find(q => q.b === b); add('out', wx(b.c[0]), o.H + 2, wz(b.c[1]), 5, '', b.id, ''); });
  add('out', wx(BALLOON[0]), 35.5, wz(BALLOON[1]), 3, 'on', 'agenda', '活動總表');
  PLACES.forEach(p => add('out', wx((p.at || p.p)[0]), p.id === 'entrance' ? 9 : p.id === 'plaza' ? 7.5 : 5, wz((p.at || p.p)[1]), 3, 'spot', p.id, esc(p.name)));
  BOOTHS.forEach(b => add('in', hx(b.x), 4.2, hz(b.y), 4, 'booth', 'booth-' + b.n, b.n));
  ROOMS.forEach((r, i) => add('f3', roomX(i), 5.3, -7, 5, 'on', 'room-' + r, `教室 ${r.toUpperCase()}`));
  add('f3', -17.6, 3.3, 5.1, 6, 'on', 'f3', signOpen() ? '線上報名' : '課程表'); add('le', 0, 6.8, -12, 5, 'on', 'talk', '專題演講<span>09:00~10:00</span>'); add('in', PAD.in[0], 4.6, PAD.in[1], 6, 'spot', 'up', '上 3F'); add('f3', PAD.f3[0], 4.6, PAD.f3[1], 6, 'spot', 'down', '下 1F');
  dayLabels();
}
function dayLabels() { labels.forEach(l => { const b = BUILDINGS.find(b => b.id === l.id); if (!b) return; const ev = b.ev && b.ev[st.day]; l.e.className = ev ? 'on' : ''; l.pri = ev ? 9 : 5; l.e.innerHTML = esc(b.name) + (ev ? `<span>${esc(b.id !== 'deyu' && ev.length > 1 ? ev[0].title + '等' : ev.some(e => e.booths) ? '1F 攤位、3F 課程' : ev[0].title)}</span>` : ''); l.w = 0; }); }
const V = window.THREE && new THREE.Vector3();
let tick = 0;
function placeLabels() {
  const W = innerWidth, H = innerHeight, used = [[W - 140, 60, W, 116]], draw = [];
  for (const l of labels) {
    let show = l.mode === st.mode; if (show) { V.copy(l.v).project(cam); const d = Math.hypot(l.v.x - pos.x, l.v.z - pos.z); l.d = d; show = V.z < 1 && Math.abs(V.x) < 1.05 && (l.pri > 3 && st.mode === 'out' ? V.y > -1 && V.y < 5 : Math.abs(V.y) < 1.05) && (st.mode !== 'out' || d < 175); l.x = (V.x + 1) / 2 * W; l.y = (1 - V.y) / 2 * H; if (l.pri > 3 && st.mode === 'out') l.y = Math.max(l.y, 146); }
    if (!show) { l.want = 0; continue; }
    if (l.id.startsWith('booth-')) { const n = +l.id.slice(6), near = l.d < 5.2 || st.sel === l.id; if (near !== l.near) { l.near = near; l.w = 0; l.e.textContent = near ? `${n} ${BOOTHS[n - 1].name}` : n; l.e.classList.toggle('near', near); } }
    l.e.classList.toggle('sel', st.sel === l.id); draw.push(l);
  }
  draw.sort((a, b) => (b.id === st.sel) - (a.id === st.sel) || b.pri - a.pri || a.d - b.d);
  for (const l of draw) {
    if (!l.w) { l.e.style.display = ''; l.w = l.e.offsetWidth; l.h = l.e.offsetHeight; }
    const x = Math.max(6, Math.min(W - l.w - 6, l.x - l.w / 2)), r = [x, l.y - l.h, x + l.w, l.y]; l.want = !used.some(u => r[0] < u[2] + 3 && r[2] > u[0] - 3 && r[1] < u[3] + 3 && r[3] > u[1] - 3) && (l.y > 84 || Math.abs(l.x - W / 2) < W / 5);
    if (l.want) { used.push(r); l.e.style.transform = `translate(${x.toFixed(1)}px,${r[1].toFixed(1)}px)`; }
  }
  for (const l of labels) { const d = l.want ? '' : 'none'; if (l.e.style.display !== d) l.e.style.display = d; }
}
function fade(dt) { // 擋住角色的建築變透明
  const c = cam.position; for (const o of buildings) {
    let hit = false; if (st.started) { const a = rad(o.b.rot), cs = Math.cos(a), sn = Math.sin(a), L = (x, z) => { const X = x - o.g.position.x, Z = z - o.g.position.z; return [X * cs + Z * sn, -X * sn + Z * cs]; }, A = L(c.x, c.z), B = L(pos.x, pos.z);
      for (let i = 1; i < 24 && !hit; i++) { const t = i / 24, y = c.y + (1.6 - c.y) * t; if (y > o.H) continue; hit = o.P.some(p => boxHit(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, p[0], p[1], p[2], p[3], 1)); } }
    const want = hit ? .2 : 1; if (o.mat.opacity !== want) { o.mat.opacity += (want - o.mat.opacity) * Math.min(1, dt * 8); if (Math.abs(o.mat.opacity - want) < .02) o.mat.opacity = want; const t = o.mat.opacity < 1; if (o.mat.transparent !== t) { o.mat.transparent = t; o.mat.needsUpdate = true; } }
  }
}
let last = 0, slow = 0, frames = 0, tgt;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000 || .016), real = now - last; last = now; if (!$('panel').hidden && $('panel').className === 'map') return;
  frames++; if (frames > 30 && real > 42 && real < 400) { if (++slow === 60 && R3.getPixelRatio() > 1) { R3.setPixelRatio(1); size(); } }
  const t = now / 1000, n = NAV[st.mode]; let vx = 0, vz = 0;
  if (!st.started) { const f = FOUNTAIN.c, fx = wx(f[0]), fz = wz(f[1]), p = innerWidth / innerHeight; cam.position.set(fx + Math.max(15, 13 / p), 5.4, fz + (calm ? 1 : Math.sin(t * .3) * 2)); const wide = innerWidth >= 760; cam.lookAt(fx, wide ? 4.4 : 1.2, fz); if (view.off !== 'i') { view.off = 'i'; wide ? cam.setViewOffset(innerWidth, innerHeight, 210, 0, innerWidth, innerHeight) : cam.clearViewOffset(); } fade(dt); R3.render(scenes.out, cam); return; }
  let ix = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0) + joy.x, iy = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0) + joy.y; if (keys.q) view.yaw += dt * 1.8; if (keys.e) view.yaw -= dt * 1.8;
  const il = Math.hypot(ix, iy), top = st.mode !== 'out' ? 5.5 : 9;
  if (il > .12) { if (st.walk) { st.walk = false; if (!st.dest) stop(true); } const m = Math.min(1, il) / il * top, c = Math.cos(view.yaw), s = Math.sin(view.yaw); vx = (ix * c + iy * s) * m; vz = (-ix * s + iy * c) * m; if (st.mode === 'out' && now - view.drag > 1400 && iy < .5) view.yaw -= ix / il * dt * .55; }
  else if (st.walk && st.path) { const p = st.path[0], d = Math.hypot(p[0] - pos.x, p[1] - pos.z); if (d < .25) st.path.shift(); else { const m = Math.min(top * 1.1, d / dt); vx = (p[0] - pos.x) / d * m; vz = (p[1] - pos.z) / d * m; } if (st.path && !st.path.length) arrive();
    if (st.path && st.mode === 'out' && now - view.drag > 1400 && (vx || vz)) { let q = Math.atan2(-vx, -vz) - view.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); view.yaw += q * dt * (calm ? .3 : .9); } }
  if (gps.follow && (il > .12 || st.walk || st.mode !== 'out')) { gps.follow = false; gpsBtn(); }
  const ghost = gps.follow && gps.at; if (ghost) { const dx = gps.at[0] - pos.x, dz = gps.at[1] - pos.z, d = Math.hypot(dx, dz); if (d > 45) gpsSnap(true); else if (d > .3) { const m = Math.min(9, Math.max(1.2, d * 1.2), d / dt); vx = dx / d * m; vz = dz / d * m; } }
  if (gps.at && st.mode === 'out') { me2.visible = true; me2.position.set(gps.at[0], .27, gps.at[1]); me2.children[0].scale.setScalar(Math.min(40, Math.max(3, gps.acc))); } else me2.visible = false;
  let sp = Math.hypot(vx, vz);
  if (sp > .01) {
    const free = st.walk || ghost || !n.free(pos.x, pos.z); let ok = false;
    for (const a of [0, .26, -.26, .55, -.55, .9, -.9, 1.25, -1.25]) { const c = Math.cos(a), s = Math.sin(a), x = pos.x + (vx * c - vz * s) * dt * c, z = pos.z + (vx * s + vz * c) * dt * c; if (free ? a === 0 : n.free(x, z)) { pos.x = x; pos.z = z; ok = true; break; } } if (!ok) sp = 0;
    let q = Math.atan2(vx, vz) - pos.face; q = Math.atan2(Math.sin(q), Math.cos(q)); pos.face += q * Math.min(1, dt * 12);
  }
  if ((vx || vz) && st.started && !ghost) walkThrough(vx, vz);
  // 偏離路線時從現在位置重新規劃
  if (st.dest && st.path && !st.walk && sp && ++tick % 25 === 0) replan();
  me.g.position.set(pos.x, st.mode !== 'out' ? .02 : .12, pos.z); me.g.rotation.y = pos.face; me.g.scale.setScalar(st.mode !== 'out' ? .72 : 1); blob.position.set(pos.x, st.mode !== 'out' ? .06 : .24, pos.z); animate(me, calm && !sp ? 0 : t, sp);
  if (ring.visible) ring.scale.setScalar(1 + Math.sin(t * 4) * .1);
  // 進出口
  if (frames % 6 === 0) {
    const at = st.mode === 'out' && ['deyu', 'leyue'].find(id => { const d = doorOf(byId(id)); return Math.hypot(pos.x - wx(d[0]), pos.z - wz(d[1])) < 7; }); const b = $('enter'), tx = at ? (at === 'leyue' ? '進入樂閱館' : st.day === 10 ? '進入 1F 攤位' : '看 1/10 攤位') : st.mode === 'le' ? '離開樂閱館' : '離開德育樓'; st.at = at; $('floors').hidden = HOME[st.mode] !== 'deyu'; for (const f of ['in', 'f3']) $('fl-' + f).setAttribute('aria-pressed', st.mode === f);
    if (b.textContent !== tx) b.textContent = tx; const show = st.mode !== 'out' || !!at; if (b.hidden === show) b.hidden = !show; if (st.path) { drawDots(); tripText(); }
  }
  if (view.turn != null) { let q = view.turn - view.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); view.yaw += q * Math.min(1, dt * 4); if (Math.abs(q) < .02 || il > .12 || now - view.drag < 200) view.turn = null; }
  const h = view.pitch, mob = innerWidth < 760 && !$('panel').hidden; const T = tgt ||= new THREE.Vector3(pos.x, 1.8, pos.z); const k = view.jump ? 1 : Math.min(1, dt * 9); T.x += (pos.x - T.x) * k; T.z += (pos.z - T.z) * k; view.jump = false;
  cam.position.set(T.x + Math.sin(view.yaw) * Math.cos(h) * view.dist, 1.8 + Math.sin(h) * view.dist, T.z + Math.cos(view.yaw) * Math.cos(h) * view.dist); cam.lookAt(T.x, 1.8, T.z);
  const off = mob ? innerHeight * .24 : 0; if (off !== view.off) { view.off = off; off ? cam.setViewOffset(innerWidth, innerHeight, 0, off, innerWidth, innerHeight) : cam.clearViewOffset(); }
  if (st.mode === 'out') { balloon.position.y = 14.5 + (calm ? 0 : Math.sin(t * .8) * .7); balloon.rotation.y = Math.atan2(cam.position.x - balloon.position.x, cam.position.z - balloon.position.z); fade(dt); } R3.render(scenes[st.mode], cam); placeLabels();
}
function size() { R3.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < .8 ? 58 : 46; view.off = -1; cam.updateProjectionMatrix(); }

// ---------- 帶路 ----------
function stop(quiet) { st.path = null; st.walk = false; st.dest = st.goal = null; st.chain = st.hop = null; $('trip').hidden = true; drawDots(); }
function tripText() { if (!st.dest || !st.path) return; const d = pathLen([pos.x, pos.z], st.path); $('tripText').textContent = `前往 ${st.dest}${st.mode === 'out' ? `　約 ${Math.max(5, Math.round(d / 5) * 5)} 公尺` : ''}`; $('tripStop').textContent = st.walk || gps.follow ? '停止' : '繼續走'; }
function route(name, goal) { const L = findPath(st.mode, [pos.x, pos.z], goal); if (!L) return false; st.path = L.slice(1); if (!st.path.length) st.path = [goal]; st.goal = L[L.length - 1]; st.dest = name; st.walk = !(gps.follow && name && st.mode === 'out'); $('trip').hidden = !name; tripText(); drawDots(); return true; }
const boothYaw = b => ({ s: 0, n: Math.PI, w: -Math.PI / 2 })[b.f];
function arrive() { const c = st.chain; const id = st.arriveId; stop(); st.arriveId = null; const T = id && spot(id); if (T) { view.turn = T.yaw; pos.face = T.yaw + Math.PI; } if (c) return c(); if (id && $('panel').hidden) select(id, true); }
// 室內目標：場景、站立點、面向
function spot(id) {
  const m = /^(booth|room)-(\w+)$/.exec(id);
  if (m && m[1] === 'booth') { const b = BOOTHS[m[2] - 1]; return { m: 'in', p: boothSpot(b), yaw: boothYaw(b), name: `${b.n} ${b.name}` }; }
  if (m) { const i = ROOMS.indexOf(m[2]); return { m: 'f3', p: [roomX(i) + 3.75, .5], yaw: 0, name: `教室 ${m[2].toUpperCase()}` }; }
  return { hall: { m: 'in', name: '德育樓 1F' }, f3: { m: 'f3', name: '德育樓 3F' }, talk: { m: 'le', p: [0, -6.6], yaw: 0, name: '專題演講' } }[id];
}
function travel(T, id, jump) {
  if (jump) { if (st.mode !== T.m) enter(T.m); if (T.p) { const n = NAV[T.m], i = snap(n, ...T.p); pos.x = n.x0 + (i % n.nx) * n.q; pos.z = n.z0 + (i / n.nx | 0) * n.q; view.yaw = T.yaw; pos.face = T.yaw + Math.PI; view.jump = true; select(id, true); } return; }
  if (st.mode === T.m) { if (T.p) { st.sel = id; st.arriveId = id; route(T.name, T.p); } return; }
  const same = HOME[st.mode] === HOME[T.m]; if (st.mode !== 'out' && !same) goOut();
  const next = same ? T.m : HOME[T.m] === 'deyu' ? 'in' : 'le', d = doorOf(byId(HOME[T.m]));
  route(T.name, same ? PAD[st.mode] : [wx(d[0]), wz(d[1])]); st.hop = same ? 'pad' : HOME[T.m];
  st.chain = () => { same && next === 'in' ? downstairs() : enter(next); travel(T, id); };
}
// 目標：建築、地點或攤位；jump 為 true 時直接到達
function guide(id, jump) {
  closePanel(); if (!R3) return openMap(flatOf(id)); if (!st.started) begin();
  const T = spot(id); if (T) { if (st.day !== 10) setDay(10); return travel(T, id, jump); }
  const w = id.startsWith('wc-') && toilets()[id.slice(3)], o = w ? null : byId(id), p = w ? w.p : doorOf(o), name = w ? `${w.b.name}廁所` : o.name; if (st.mode !== 'out') goOut();
  st.sel = w ? null : id; if (jump) { gps.follow = false; gpsBtn(); const n = NAV.out, i = snap(n, wx(p[0]), wz(p[1])); setMode('out', n.x0 + (i % n.nx) * n.q, n.z0 + (i / n.nx | 0) * n.q); select(id, true); } else { st.arriveId = w ? null : id; route(name, [wx(p[0]), wz(p[1])]); }
}

// ---------- GPS 定位（位置只在使用者手機上計算，不會傳出去） ----------
const gps = { id: null, follow: false, at: null, raw: null, acc: 0 };
let noteT = 0;
function note(html, ms = 7000) { const n = $('note'); n.innerHTML = html; n.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => { n.hidden = true; }, ms); }
const gpsBtn = () => $('bGps').setAttribute('aria-pressed', gps.follow);
function gpsOff() { if (gps.id != null) navigator.geolocation.clearWatch(gps.id); gps.id = null; gps.follow = false; gps.at = gps.raw = null; gpsBtn(); if (me2) me2.visible = false; }
function gpsStart() {
  if (!navigator.geolocation || !isSecureContext) return note('這個瀏覽器不支援定位，請改用 Safari 或 Chrome 開啟。');
  if (gps.follow) { gpsOff(); return note('已關閉定位', 2500); }
  if (st.mode !== 'out' && R3) goOut();
  stop(); gps.follow = true; gpsBtn(); note('正在定位…', 20000); if (gps.at) { gpsSnap(true); return note('已回到您的位置', 2500); }
  if (gps.id == null) gps.id = navigator.geolocation.watchPosition(gpsGot, gpsErr, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
}
function gpsErr(e) {
  if (e.code !== 1 && gps.at) return; // 訊號短暫中斷，等下一次更新
  const framed = self !== top; gpsOff();
  note(e.code === 1 ? (framed ? '預覽畫面不能使用定位，請用公開網址開啟。' : '沒有定位權限。請在瀏覽器的網站設定允許「位置」，再按一次。<br>若是從 LINE 開啟，請改用 Safari 或 Chrome。') : '目前收不到定位訊號，請到戶外空曠處再試一次。', 10000);
}
function gpsGot(p) {
  const { latitude: la, longitude: lo, accuracy: ac } = p.coords, q = geoToMap(la, lo), near = inPoly(...q, FENCE) || inPoly(...q, LOT) || Math.min(lineD(...q, FENCE), lineD(...q, WALK), lineD(...q, LOT)) * S < 45, first = !gps.raw;
  gps.acc = ac; gps.raw = q;
  if (!near) { const km = Math.hypot(q[0] - 700, q[1] - 330) * S / 1000; gpsOff(); return note(`您目前不在會場附近，距離約 ${km < 1 ? Math.round(km * 100) * 10 + ' 公尺' : km.toFixed(1) + ' 公里'}。<br><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=24.675006,121.7590891">用 Google 地圖導航到會場</a>`, 15000); }
  if (first || !gps.at || Math.hypot(wx(q[0]) - gps.src[0], wz(q[1]) - gps.src[1]) > 2) { gps.src = [wx(q[0]), wz(q[1])]; const n = NAV.out, i = snap(n, ...gps.src); if (i >= 0) gps.at = [n.x0 + (i % n.nx) * n.q, n.z0 + (i / n.nx | 0) * n.q]; }
  if (first) { gpsSnap(true); note(`已定位，誤差約 ${Math.max(3, Math.round(ac))} 公尺。${ac > 40 ? '訊號較弱，' : ''}在室內時位置會不準。`); }
  if ($('panel').className === 'map' && !$('panel').hidden) mapDot();
}
function gpsSnap(jump) { if (!gps.at || !R3) return; if (jump && st.mode === 'out') { pos.x = gps.at[0]; pos.z = gps.at[1]; view.jump = true; if (st.dest) replan(); } }
function replan() { const L = findPath(st.mode, [pos.x, pos.z], st.goal); if (L) { st.path = L.slice(1); if (!st.path.length || pathLen([pos.x, pos.z], st.path) < (gps.follow ? 8 : 2.5)) arrive(); } }
// 平面圖上的定位點：r 為誤差範圍
const gpsMark = () => gps.raw ? `<circle cx="${gps.raw[0]}" cy="${gps.raw[1]}" r="${Math.min(120, gps.acc / S)}" fill="#1f6fd0" opacity=".16"/><circle cx="${gps.raw[0]}" cy="${gps.raw[1]}" r="8" fill="#1f6fd0" stroke="#fff" stroke-width="3"/><text x="${gps.raw[0]}" y="${gps.raw[1] - 17}" font-size="14" fill="#1f6fd0" stroke="#fff" stroke-width="4" paint-order="stroke">我的位置</text>` : '';
const mapDot = () => { const g = $('gpsG'); if (g) g.innerHTML = gpsMark(); };
$('bGps').onclick = gpsStart;

// ---------- 面板 ----------
function panel(html, cls = '') { const p = $('panel'); p.className = cls; $('body').innerHTML = html; p.hidden = false; $('body').scrollTop = 0; p.scrollTop = 0; }
function closePanel() { $('panel').hidden = true; $('panel').className = ''; st.sel = null; if (!R3) openMap(st.flat); }
const flatOf = id => (spot(id) || {}).m === 'f3' ? 'f3' : (spot(id) || {}).m === 'in' ? 'in' : 'out';
const acts = (id, extra = '') => `<div class="acts">${R3 ? `<button class="main" data-go="${id}">${gps.follow && !spot(id) ? '帶路' : '帶我走過去'}</button><button class="alt" data-jump="${id}">直接到這裡</button>` : `<button class="alt" data-map="${flatOf(id)}">回平面地圖</button>`}${extra}</div>`;
const posterOf = t => POSTERS[t] ? `<figure class="poster"><a href="${POSTERS[t]}" target="_blank" rel="noopener"><img src="${POSTERS[t]}" loading="lazy" alt="${esc(t)}海報"></a><figcaption>點海報可放大</figcaption><button class="shut" aria-label="收合海報">✕</button></figure>` : '';
const stage = n => n ? `（${esc(n)}）` : '';
const nowTag = (day, a, b) => { const n = tw(); return n.d !== EVENT.iso[day] ? '' : n.t >= a && n.t < b ? '<span class="now">進行中</span>' : ''; };
const boothRow = b => `<li><button data-sel="booth-${b.n}"><i>${b.n}</i><span>${esc(b.name)}</span></button></li>`;
const slotNow = () => { const n = tw(); if (n.d !== EVENT.iso[10]) return 0; const i = SLOTS.findIndex(s => n.t < s.t[1]); return i < 0 ? 2 : i; };
st.slot = slotNow();
const slotSeg = () => `<div class="seg slots">${SLOTS.map((s, i) => `<button data-slot="${i}" aria-pressed="${i === st.slot}">${s.name}<small>${s.t.join('~')}</small></button>`).join('')}</div>`;
const signOpen = () => Date.now() < Date.parse(SIGNUP_END);
const signup = () => !signOpen() ? '<p class="sub">線上報名已截止</p>' : `<div class="acts"><a class="main" target="_blank" rel="noopener" href="${SIGNUP}">線上報名 3F 課程</a></div><p class="sub">${SIGNUP_NOTE}</p>`;
const faces = (n, i) => `<span class="faces">${photosOf(n, i).map((p, j) => `<img src="${p}" width="76" height="76" loading="lazy" alt="${esc(SLOTS[n].c[i][0].split('、')[j])}">`).join('')}</span>`;
const slotRows = n => ROOMS.map((r, i) => `<li><button data-sel="room-${r}"><i class="p">${r.toUpperCase()}</i><span>${esc(SLOTS[n].c[i][1])}<small>${esc(SLOTS[n].c[i][0])}</small></span>${faces(n, i)}</button></li>`).join('');
// 活動總表
const agendaOf = d => [...BUILDINGS.flatMap(b => ((b.ev || {})[d] || []).flatMap(e => (e.items || []).map(i => ({ d, t: [i[0], i[1]], title: i[2], note: i[3], at: [b.name, e.where].filter(Boolean).join(' '), go: e.talk ? 'talk' : b.id })))), ...AGENDA.filter(a => a.d === d)];
function agendaRow(a) {
  const n = tw(), today = n.d === EVENT.iso[a.d], cls = !a.t ? '' : n.d > EVENT.iso[a.d] || (today && n.t >= a.t[1]) ? 'past' : today && n.t >= a.t[0] ? 'live' : '';
  return `<li class="${cls}">${a.t ? `<time>${a.t[0]}<small>~${a.t[1]}</small></time>` : ''}<span><b>${a.t ? nowTag(a.d, ...a.t) : ''}${esc(a.title)}${stage(a.note)}</b><span class="sub">${esc(a.at)}</span></span><button class="go" data-go="${a.go}" data-day="${a.d}" aria-label="帶我去${esc(a.at)}，${esc(a.title)}">${R3 ? '帶我去' : '看位置'}</button>${a.slot != null ? `<details><summary>展開五間教室的課程</summary>${signup()}<ul class="list">${slotRows(a.slot)}</ul></details>` : ''}${POSTERS[a.title] ? `<details name="poster"><summary><i class="tog"></i></summary>${posterOf(a.title)}</details>` : ''}</li>`;
}
function openAgenda(d = st.day) {
  const L = agendaOf(d), T = L.filter(a => a.t).sort((a, b) => (a.t[0] + a.t[1]).localeCompare(b.t[0] + b.t[1])), W = L.filter(a => !a.t);
  st.sel = null; panel(`<h2>活動總表</h2><div class="seg slots">${[9, 10].map(k => `<button data-ad="${k}" aria-pressed="${k === d}">${EVENT.days[k]}</button>`).join('')}</div><ul class="ag">${T.map(agendaRow).join('')}</ul>${W.length ? `<div class="day"><h3>時間待公布</h3><ul class="ag tba">${W.map(agendaRow).join('')}</ul></div>` : ''}`, 'agenda');
}
function dayHTML(b, d) {
  const E = b.ev[d]; if (!E) return `<section class="day off"><h3>${EVENT.days[d]}</h3><div class="ev">這天沒有安排活動</div></section>`;
  return `<section class="day"><h3>${EVENT.days[d]}</h3>${E.map(e => `<div class="ev">${e.where ? `<em>${e.where}</em>` : ''}<b>${esc(e.title)}</b>${e.items ? `<ul>${e.items.map(i => { const row = `<time>${i[0]}~${i[1]}</time><span>${esc(i[2])}${stage(i[3])}${nowTag(d, i[0], i[1])}</span>`; return POSTERS[i[2]] ? `<li class="has"><details name="poster"><summary>${row}<i class="tog"></i></summary>${posterOf(i[2])}</details></li>` : `<li>${row}</li>`; }).join('')}</ul>` : ''}</div>${e.rooms ? `<div class="acts"><button class="alt" data-sel="f3">看 15 堂課程</button>${signOpen() ? `<a class="alt" target="_blank" rel="noopener" href="${SIGNUP}">線上報名</a>` : ''}</div>` : ''}${e.talk && d === st.day && R3 ? `<div class="acts"><button class="alt" data-sel="talk">看專題演講</button></div>` : ''}${e.booths && d === st.day ? `<ul class="list">${BOOTHS.map(boothRow).join('')}</ul>` : ''}`).join('')}</section>`;
}
function select(id, keep) {
  if (st.started || !R3) st.sel = id;
  const m = /^booth-(\d+)$/.exec(id);
  if (m && BOOTHS[m[1] - 1]) { const b = BOOTHS[m[1] - 1]; return panel(`<h2><span class="num">${b.n}</span>${esc(b.name)}</h2><p class="sub">1/10（日）德育樓 1F 科技創意攤位闖關活動</p>${keep ? '' : acts(id)}`); }
  if (id === 'agenda') return openAgenda();
  if (id === 'hall') id = 'deyu'; if (id === 'up') { closePanel(); return enter('f3'); } if (id === 'down') { closePanel(); return downstairs(); }
  if (id === 'talk') return panel(`<h2>專題演講</h2><p class="sub">1/10（日）${TALK.t.join('~')}，樂閱館${nowTag(10, ...TALK.t)}</p><div class="ev"><b>${esc(TALK.title)}</b><br>${esc(TALK.who)}</div><p class="sub">08:30~09:00 報到與入場。對象為中小學教師。</p>${keep ? '' : acts('talk')}`);
  const rm = /^room-([a-e])$/.exec(id), I = rm && ROOMS.indexOf(rm[1]);
  if (rm) return panel(`<h2><span class="num">${rm[1].toUpperCase()}</span>教室 ${rm[1].toUpperCase()}</h2><p class="sub">1/10（日）德育樓 3F，每個時段一堂課</p>${signup()}${keep ? '' : acts(id)}${SLOTS.map((s, n) => `<div class="ev who">${faces(n, I)}<span><em>${s.t.join('~')}</em>${s.name}${nowTag(10, ...s.t)}<br><b>${esc(s.c[I][1])}</b><br><span class="sub">講師：${esc(s.c[I][0])}</span></span></div>`).join('')}`);
  if (id === 'f3') return panel(`<h2>德育樓 3F 智慧教室課程</h2><p class="sub">1/10（日）中小學教師場次，五間教室同時上課，每個時段選一場</p>${signup()}${slotSeg()}<ul class="list">${slotRows(st.slot)}</ul><p class="sub">12:00~13:00 午餐與交流，13:50~14:00 抽獎</p>${keep ? '' : acts('f3')}`);
  const o = byId(id); if (!o) return;
  const nav = q => `<a class="alt" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}">用 Google 地圖導航</a>`;
  if (!o.c) return panel(`<h2>${esc(o.name)}</h2>${o.sub ? `<p class="sub">${esc(o.sub)}</p>` : ''}${o.note ? `<p>${esc(o.note)}</p>` : ''}${keep && !/^(parking|entrance|gate)$/.test(id) ? '' : acts(id, id === 'parking' ? nav('國立羅東高級商業職業學校') : id === 'entrance' || id === 'gate' ? nav('24.675006,121.7590891') : '')}`);
  const other = st.day === 9 ? 10 : 9;
  panel(`<h2>${esc(o.name)}</h2>${o.wcText ? `<p class="sub">廁所：${esc(o.wcText)}</p>` : ''}${id === 'deyu' && st.day === 10 ? (R3 ? `<div class="acts"><button class="main" data-go="hall">走到 1F 攤位</button><button class="main" data-go="f3">走到 3F 教室</button><button class="alt" data-jump="hall">直接到 1F</button><button class="alt" data-jump="f3">直接到 3F</button></div>` : acts('hall')) : id === 'leyue' && st.day === 10 ? acts('talk') : keep ? '' : acts(id)}${o.ev ? dayHTML(o, st.day) + dayHTML(o, other) : `<p>${esc(o.note || '這棟沒有安排活動。')}</p>`}`);
}
function openFind() {
  panel(`<h2>找攤位、課程、地點</h2><input id="q" type="search" placeholder="攤位、課程、講師或地點" autocomplete="off" aria-label="搜尋"><ul class="list" id="res"></ul>`);
  const items = [...BOOTHS.map(b => ({ id: 'booth-' + b.n, i: b.n, t: b.name, s: '德育樓 1F', k: `${b.n} ${b.name} 德育樓 攤位` })), ...BUILDINGS.map(b => { const ev = Object.entries(b.ev || {}).flatMap(([d, E]) => E.flatMap(e => [e.title, ...(e.items || []).map(i => i[2])])); return { id: b.id, i: '樓', p: 1, t: b.name, s: [...new Set(ev)].join('、'), k: b.name + ev.join(' ') }; }), { id: 'talk', i: '講', p: 1, t: '專題演講：' + TALK.title, s: `${TALK.t.join('~')} ${TALK.who}`, k: TALK.title + TALK.who + '專題演講 講座' }, ...SLOTS.flatMap(s => s.c.map(([w, t], i) => ({ id: 'room-' + ROOMS[i], i: ROOMS[i].toUpperCase(), p: 1, t, s: `3F ${s.t.join('~')} ${w}`, k: `${t} ${w} ${s.name} 教室${ROOMS[i]} 課程 講座 3f` }))), ...PLACES.map(p => ({ id: p.id, i: '點', p: 1, t: p.name, s: p.sub, k: p.name + p.sub + '停車 導航' .slice(0, p.id === 'parking' ? 9 : 0) }))];
  const norm = s => s.toLowerCase().replace(/台/g, '臺').replace(/\s/g, ''), show = () => { const q = norm($('q').value), L = items.filter(x => !q || (/^\d+$/.test(q) ? String(x.i).startsWith(q) : norm(x.k).includes(q))); $('res').innerHTML = L.map(x => `<li><button data-sel="${x.id}"><i class="${x.p ? 'p' : ''}">${x.i}</i><span>${esc(x.t)}${x.s ? `<small>${esc(x.s)}</small>` : ''}</span></button></li>`).join('') || '<li class="sub">找不到，換個關鍵字試試。</li>'; };
  $('q').oninput = show; show(); if (matchMedia('(hover:hover)').matches) $('q').focus();
}
function openWc() {
  const p = st.mode !== 'out' ? doorOf(byId(HOME[st.mode])).map((v, i) => i ? wz(v) : wx(v)) : [pos.x, pos.z];
  const L = toilets().map((t, i) => ({ ...t, i, L: R3 && findPath('out', p, [wx(t.p[0]), wz(t.p[1])]) })).map(t => ({ ...t, d: t.L ? pathLen(p, t.L) : 0 })).sort((a, b) => a.d - b.d);
  const seen = {}; panel(`<h2>廁所</h2><p class="sub">${R3 ? '由近到遠排列，' : ''}依海報標示，都在建築物裡面。</p><ul class="list">${L.map(t => `<li><button data-go="wc-${t.i}"><i class="w">WC</i><span>${esc(t.b.name)}<small>${esc(t.b.wcText)}</small></span>${R3 ? `<small>約 ${Math.max(5, Math.round(t.d / 5) * 5)} 公尺</small>` : ''}</button></li>`).join('')}</ul>`);
}
function openChar() { panel(`<h2>換角色</h2><div class="chars">${charHTML()}</div>`); }

// ---------- 平面地圖 ----------
const P2 = L => L.map(p => p.map(v => v.toFixed(1)).join()).join(' ');
function openMap(k = st.mode) {
  if (k === 'le') k = 'out';
  st.flat = k; const act = id => `role="button" tabindex="0" data-sel="${id}"`;
  let v, svg, W;
  if (k === 'out') {
    v = [318, 62, 600, 780]; W = 620;
    const vt = (b, t) => b.parts[0][3] > b.parts[0][2] * 1.5 ? [...t].map((c, i) => `<tspan x="0" y="${(i - (t.length - 1) / 2) * 16}">${c}</tspan>`).join('') : t;
    svg = `<rect x="0" y="0" width="1200" height="1000" fill="#eef7e6"/><polyline points="${P2(FENCE)}" fill="#fff" stroke="#c8ccc6" stroke-width="5"/>
    ${ROADS.map(r => `<polyline points="${P2(r.pts)}" fill="none" stroke="#f3e6a8" stroke-width="${r.w}"/><text transform="translate(${r.at}) rotate(${r.deg})" font-size="13" fill="#5b5338">${r.name}</text>`).join('')}
    <g ${act('track')}><polygon points="${P2(oval(...TRACK.c, TRACK.rx, TRACK.ry, TRACK.rot))}" fill="#dfe6da"/><polygon points="${P2(oval(...TRACK.c, TRACK.rx - 14, TRACK.ry - 14, TRACK.rot))}" fill="#f4f7f1"/><text x="598" y="450" font-size="15" fill="#5b6b5f">操場</text></g>
    <g ${act('parking')}><polygon points="${P2(LOT)}" fill="#dfe3dc"/><circle cx="398" cy="690" r="15" fill="#ec6a18"/><text x="398" y="691" font-size="18" fill="#fff">P</text><text x="398" y="664" font-size="13" fill="#24352a">羅東高商</text><text x="398" y="719" font-size="14" fill="#b84a08">免費停車區</text></g>
    <polyline points="${P2(WALK)}" fill="none" stroke="#24352a" stroke-width="2.5" stroke-dasharray="7 6"/>
    ${BUILDINGS.map(b => { const on = b.ev && b.ev[st.day], f = on ? '#ec6a18' : '#dcdedb'; return `<g ${act(b.id)} aria-label="${b.name}" transform="translate(${b.c}) rotate(${b.rot})">${b.parts.map(p => `<rect x="${p[0] - p[2] / 2}" y="${p[1] - p[3] / 2}" width="${p[2]}" height="${p[3]}" rx="4" fill="${f}"/>`).join('')}<text font-size="15" fill="${on ? '#fff' : '#24352a'}">${vt(b, b.name)}</text></g>`; }).join('')}
    ${toilets().map(({ b, p }) => { const q = [p[0] + (b.c[0] - p[0]) * .14, p[1] + (b.c[1] - p[1]) * .14]; return `<g transform="translate(${q[0].toFixed(1)} ${q[1].toFixed(1)})"><circle r="7.5" fill="#2f7fba" stroke="#fff"/><text font-size="8" fill="#fff">WC</text></g>`; }).join('')}
    <g ${act('plaza')}><circle cx="${FOUNTAIN.c[0]}" cy="${FOUNTAIN.c[1]}" r="12" fill="#7cc4ea"/><text x="822" y="283" font-size="12" fill="#1b5e35">吉祥物廣場</text></g><g ${act('guard')}><rect x="843" y="210" width="10" height="14" rx="3" fill="#555"/><text x="819" y="221" font-size="12" fill="#24352a">警衛室</text></g>
    ${GATES.map(([a, b], i) => `<path d="M859 ${a}V${b}" stroke="#fff" stroke-width="7"/><path d="M859 ${a}V${b}" stroke="#6b5d4c" stroke-width="${i ? 4 : 0}" stroke-dasharray="3 2"/>`).join('')}<g ${act('gate')}><rect x="867" y="227" width="46" height="26" rx="9" fill="#1b5e35"/><path d="M866 231l-13 9 13 9z" fill="#1b5e35"/><text x="890" y="241" font-size="16" fill="#fff">大門</text></g>
    <g ${act('entrance')}><rect x="462" y="190" width="58" height="26" rx="9" fill="#1b5e35"/><path d="M522 203l14 9-13 9z" fill="#1b5e35"/><text x="491" y="203" font-size="16" fill="#fff">入口</text></g>`;
  } else if (k === 'f3') {
    v = [-29, -10, 58, 18]; W = 700; const px = PAD.f3;
    svg = `<rect x="-60" y="-40" width="120" height="80" fill="#eef7e6"/><rect x="-28" y="-8.4" width="56" height="14.8" rx="1" fill="#fbdcc8" stroke="#ec6a18" stroke-width=".5"/>${ROOMS.map((r, i) => `<g ${act('room-' + r)} aria-label="教室 ${r.toUpperCase()}"><rect x="${roomX(i) - 5.1}" y="-7.7" width="10.2" height="9" rx="1" fill="#1b5e35"/><text x="${roomX(i)}" y="-4.6" font-size="2.1" fill="#fff">教室</text><text x="${roomX(i)}" y="-1.1" font-size="4" fill="#fff">${r.toUpperCase()}</text><rect x="${roomX(i) + 2.6}" y="1" width="2.300" height=".7" fill="#fbdcc8"/></g>`).join('')}<rect x="${px[0] - 1.8}" y="${px[1] - 1.300}" width="3.600" height="2.600" rx=".4" fill="#1f6fd0"/><text x="${px[0]}" y="${px[1] + .1}" font-size="1.3" fill="#fff">樓梯</text>`;
  } else {
    v = [90, 540, 1245, 590]; W = 780;
    svg = `<rect x="0" y="0" width="1500" height="1300" fill="#eef7e6"/><path d="M150 562H990Q1030 562 1030 602V817Q1030 847 1060 847H1272Q1312 847 1312 887V995Q1312 1035 1272 1035H150Q110 1035 110 995V602Q110 562 150 562Z" fill="#fbdcc8" stroke="#ec6a18" stroke-width="11"/><rect x="172" y="1024" width="165" height="20" fill="#f9c6b0"/><rect x="806" y="1024" width="152" height="20" fill="#f9c6b0"/>
    <rect x="340" y="952" width="268" height="72" rx="36" fill="#a5d38a"/><text x="474" y="978" font-size="32" fill="#1b5e35">服務台</text><text x="474" y="1007" font-size="20" fill="#24352a">闖關卡／兌獎</text><path d="M254 1050l17 26h-9v20h-16v-20h-9z" fill="#ec6a18"/><text x="254" y="1112" font-size="26" fill="#b84a08">攤位闖關活動入口</text>
    ${BOOTHS.map(b => `<g ${act('booth-' + b.n)} aria-label="${b.n} ${esc(b.name)}"><rect x="${b.x - 33}" y="${b.y - 38}" width="66" height="76" rx="19" fill="${st.sel === 'booth-' + b.n ? '#1b5e35' : '#ec6a18'}"/><text x="${b.x}" y="${b.y}" font-size="38" fill="#fff">${b.n}</text></g>`).join('')}`;
  }
  if (k === 'out') svg += `<g id="gpsG">${gpsMark()}</g>`;
  if (R3 && st.started && st.mode === k && !(gps.follow && gps.raw)) { const to = q => k === 'out' ? [q[0] / S + OX, q[1] / S + OY] : k === 'f3' ? q : [q[0] / HS + HX, q[1] / HS + HY], p = to([pos.x, pos.z]), r = k === 'out' ? 8 : k === 'f3' ? .75 : 15; if (st.path) svg += `<polyline points="${P2([p, ...st.path.map(to)])}" fill="none" stroke="#1f6fd0" stroke-width="${r / 2}" stroke-dasharray="${r} ${r * .7}"/>`; svg += `<circle id="you" cx="${p[0]}" cy="${p[1]}" r="${r}" fill="#1f6fd0" stroke="#fff" stroke-width="${r / 3}"/><text x="${p[0]}" y="${p[1] - r * 2}" font-size="${r * 1.7}" fill="#1f6fd0" stroke="#fff" stroke-width="${r / 2}" paint-order="stroke">你在這裡</text>`; }
  const w = Math.max(W, innerWidth > 900 ? Math.min(innerWidth, k !== 'out' ? 1300 : 900) : W);
  panel(`<div class="head"><h2>平面地圖</h2><div class="seg"><button data-map="out" aria-pressed="${k === 'out'}">全區</button><button data-map="in" aria-pressed="${k === 'in'}">德育樓 1F</button><button data-map="f3" aria-pressed="${k === 'f3'}">3F</button></div><button class="alt" style="flex:none;min-height:44px" data-sel="agenda">活動總表</button></div><div class="sheet"><svg viewBox="${v}" width="${w}" height="${w * v[3] / v[2]}">${svg}</svg>${k === 'in' ? `<ul class="list" style="padding:12px 16px;position:sticky;left:0;width:min(100%,640px)">${BOOTHS.map(boothRow).join('')}</ul>` : k === 'f3' ? `<div style="padding:12px 16px;position:sticky;left:0;width:min(100%,640px)"><p class="sub" style="margin:0 0 8px">教室與樓梯的排列為示意，請依現場指標。</p>${signup()}${slotSeg()}<ul class="list">${slotRows(st.slot)}</ul></div>` : ''}</div>`, 'map');
  $('close').hidden = !R3; const sh = document.querySelector('.sheet'), y = $('you'); const f = k === 'out' ? (y ? [+y.getAttribute('cx'), +y.getAttribute('cy')] : [700, 260]) : k === 'f3' ? [y ? +y.getAttribute('cx') : -14, 0] : [y ? +y.getAttribute('cx') : 500, 540]; sh.scrollLeft = (f[0] - v[0]) / v[2] * w - innerWidth / 2; sh.scrollTop = k !== 'out' ? 0 : (f[1] - v[1]) / v[2] * w - sh.clientHeight / 2;
}

// ---------- 事件 ----------
function setDay(d) { st.day = d; $('d9').setAttribute('aria-pressed', d === 9); $('d10').setAttribute('aria-pressed', d === 10); dayLabels(); if (d === 9 && st.mode !== 'out' && R3) goOut(); }
$('d9').onclick = () => { setDay(9); refresh(); }; $('d10').onclick = () => { setDay(10); refresh(); };
function refresh() { if ($('panel').hidden) return; if ($('panel').className === 'map') openMap(st.flat); else if ($('panel').className === 'agenda') openAgenda(); else if (st.sel) select(st.sel); }
$('bFind').onclick = openFind; $('bMap').onclick = () => openMap(); $('bWc').onclick = openWc; $('bChar').onclick = openChar;
$('bAgenda').onclick = $('goAgenda').onclick = () => openAgenda(); $('close').onclick = closePanel; $('enter').onclick = () => { closePanel(); st.mode !== 'out' ? goOut() : enter(st.at === 'leyue' ? 'le' : 'in'); };
$('fl-in').onclick = () => { if (st.mode !== 'in') { closePanel(); downstairs(); } }; $('fl-f3').onclick = () => { if (st.mode !== 'f3') { closePanel(); enter('f3'); } };
$('tripStop').onclick = () => { if (st.walk || gps.follow) stop(); else { const g = st.goal, d = st.dest, c = st.chain, h = st.hop; route(d, g); st.chain = c; st.hop = h; } };
document.addEventListener('click', e => {
  if (e.target.closest('.shut')) { const d = e.target.closest('details'); d.open = false; d.querySelector('summary').focus(); return; }
  const b = e.target.closest('[data-go],[data-jump],[data-sel],[data-map],[data-c],[data-slot],[data-ad]'); if (!b) return; const d = b.dataset;
  if (d.ad) openAgenda(+d.ad); else if (d.go) { if (d.day && +d.day !== st.day) setDay(+d.day); guide(d.go); } else if (d.jump) guide(d.jump, true); else if (d.sel) select(d.sel); else if (d.map) openMap(d.map); else if (d.c) setChar(d.c); else if (d.slot) { st.slot = +d.slot; $('panel').className === 'map' ? openMap('f3') : select('f3'); }
});
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return; if (e.key === 'Escape') { const d = document.querySelector('details[name=poster][open]'); if (d) d.open = false; else closePanel(); return; } if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.closest('svg')) { e.preventDefault(); return select(e.target.dataset.sel); }
  if (e.ctrlKey || e.metaKey || e.altKey) return; keys[e.key.toLowerCase()] = true; if (e.key.startsWith('Arrow') && $('panel').hidden) e.preventDefault();
});
document.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; joy.x = joy.y = 0; });
{ // 搖桿
  const s = $('stick'), k = s.firstElementChild; let id = null; const mv = e => { const r = s.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.max(1, Math.hypot(x, y)); joy.x = x / l; joy.y = y / l; k.style.transform = `translate(${joy.x * 38}px,${joy.y * 38}px)`; };
  s.onpointerdown = e => { id = e.pointerId; s.setPointerCapture(id); mv(e); }; s.onpointermove = e => { if (e.pointerId === id) mv(e); }; s.onpointerup = s.onpointercancel = s.onlostpointercapture = () => { id = null; joy.x = joy.y = 0; k.style.transform = ''; };
}
{ // 拖曳視角、縮放、點選
  const c = $('view'), P = new Map(); let moved = 0, pinch = 0; const zoom = f => { view.dist = Math.max(9, Math.min(st.mode !== 'out' ? 40 : 75, view.dist * f)); };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); if (!P.size) moved = 0; P.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; };
  c.onpointermove = e => { const o = P.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; P.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
    if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; moved += 20; } else if (moved > 8) { view.yaw -= dx * .006; view.pitch = Math.max(.2, Math.min(1.35, view.pitch + dy * .005)); view.drag = performance.now(); } };
  c.onpointercancel = e => P.delete(e.pointerId);
  c.onpointerup = e => { P.delete(e.pointerId); if (moved > 8 || !st.started || P.size) return;
    const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam);
    const h = r.intersectObjects(st.mode !== 'out' ? picks[st.mode] : [...agendaPick, ...buildings.filter(o => o.mat.opacity > .9).map(o => o.mesh)], false)[0]; if (h) return select(h.object.userData.sel || h.object.userData.id);
    const t = r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); if (!t) return; if (!$('panel').hidden) closePanel();
    const n = NAV[st.mode]; if (n.free(t.x, t.z, .3)) route('', [t.x, t.z]); };
  c.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .001)); }, { passive: false });
}
function begin() { document.body.classList.remove('intro'); $('start').hidden = true; if (!st.started) { st.started = true; const p = byId('plaza').p; setMode('out', wx(p[0]), wz(p[1]) - 3, Math.PI / 2); } $('view').focus({ preventScroll: true }); }
const target = () => { const h = location.hash.slice(1); return /^booth-([1-9]|1\d|2[0-4])$/.test(h) || /^room-[a-e]$/.test(h) || h === 'f3' || h === 'agenda' || h === 'talk' || byId(h) ? h : null; };
const follow = () => { const t = target(); if (t) select(t); };
$('go').onclick = () => { begin(); follow(); }; $('goFlat').onclick = () => { begin(); openMap('out'); }; addEventListener('hashchange', () => { if (st.started || !R3) follow(); });
function flatOnly(e) { if (e) console.warn(e); R3 = null; document.body.classList.add('no3d'); document.body.classList.remove('intro'); $('start').hidden = true; openMap('out'); follow(); }

setDay(st.day); $('pick').innerHTML = charHTML();
async function boot() {
  try {
    if (!window.THREE) throw Error('3D 元件沒有載入');
    R3 = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, alpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    R3.shadowMap.enabled = true; R3.shadowMap.type = THREE.PCFSoftShadowMap; portraits(); $('pick').innerHTML = charHTML();
    await Promise.race([Promise.all([document.fonts.load('800 40px "Chiron GoRound TC"', BOOTHS.map(b => b.name).join('') + JSON.stringify(SLOTS) + JSON.stringify(TALK) + '服務台闖關卡兌獎會場入口廁所攤位活動教室專題演講往'), new Promise(r => setTimeout(r, 30))]), new Promise(r => setTimeout(r, 3500))]).catch(() => {});
    R3.shadowMap.autoUpdate = false; R3.shadowMap.needsUpdate = true; R3.setPixelRatio(Math.min(devicePixelRatio, 1.75)); cam = new THREE.PerspectiveCamera(46, 1, .5, 700);
    scenes.out = buildCampus(); scenes.in = buildHall(); scenes.f3 = buildF3(); scenes.le = buildTalk(); initMarks(); makeLabels(); setChar(st.char); size(); addEventListener('resize', () => { size(); labels.forEach(l => { l.w = 0; }); });
    $('view').addEventListener('webglcontextlost', () => flatOnly('webgl lost')); requestAnimationFrame(frame); $('go').disabled = false; $('go').textContent = '出發'; setTimeout(() => { grid(NAV.out); grid(NAV.in); }, 300);
  } catch (e) { flatOnly(e); }
}
boot();
if (location.hash === '#agenda') openAgenda();
