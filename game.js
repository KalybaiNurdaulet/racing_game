import * as THREE from 'three';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ================= Настройки машины: меняй и смотри, что будет =================
const CAR = {
  engine: 10,       // разгон, м/с²
  brake: 15,        // торможение, м/с²
  topSpeed: 50,     // м/с (50 = 180 км/ч)
  reverse: 8,       // скорость назад, м/с
  maxSteer: 0.55,   // угол колёс на малой скорости, радианы
  gripRoad: 13,     // сцепление на дороге: меньше = больше заносов
  gripSnow: 6,      // сцепление на снегу
  slide: 1.2,       // насколько машина поворачивает сильнее, чем держат шины
  wheelBase: 2.5,
};
const ROAD = 5.5;   // половина ширины дороги, м

// ================= Сцена =================
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfdde6);
scene.fog = new THREE.Fog(0xcfdde6, 50, 230);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

scene.add(new THREE.HemisphereLight(0xe8f3fa, 0x8ea3b2, 2.1));
const sun = new THREE.DirectionalLight(0xfff0d8, 2);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 220 });
scene.add(sun, sun.target);
const mat = (color, extra) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });

const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), mat(0xe9f0f4));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

// ================= Трасса =================
const curve = new THREE.CatmullRomCurve3([
  [0, 0], [0, 90], [25, 160], [95, 185], [150, 150], [150, 90], [200, 45], [265, 40],
  [290, -20], [250, -80], [180, -75], [140, -120], [80, -165], [15, -140], [0, -70],
].map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
const N = 900;
const pts = curve.getSpacedPoints(N).slice(0, N);
const trackLength = curve.getLength();
const dirs = pts.map((p, i) => pts[(i + 1) % N].clone().sub(pts[(i + N - 1) % N]).normalize());
const rights = dirs.map(d => new THREE.Vector3(-d.z, 0, d.x));

// Лента вдоль трассы между смещениями a и b (dash: пунктир)
function ribbon(a, b, y, color, dash = false) {
  const v = [], idx = [];
  for (let i = 0; i < N; i++) for (const o of [a, b]) v.push(pts[i].x + rights[i].x * o, y, pts[i].z + rights[i].z * o);
  for (let i = 0; i < N; i++) {
    if (dash && i % 6 > 2) continue;
    const j = (i + 1) % N;
    idx.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat(color, { side: THREE.DoubleSide, flatShading: false }));
  m.receiveShadow = true; scene.add(m);
}
ribbon(-ROAD, ROAD, 0.03, 0x66788a);
ribbon(-ROAD + 0.3, -ROAD + 0.5, 0.06, 0xf4f8fa);
ribbon(ROAD - 0.5, ROAD - 0.3, 0.06, 0xf4f8fa);
ribbon(-0.09, 0.09, 0.06, 0xf4f8fa, true);

// Линия старта
for (let i = 0; i < 11; i++) for (let j = 0; j < 2; j++) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat((i + j) % 2 ? 0x1d2a33 : 0xffffff));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
  m.position.set(-5 + i, 0.08, j); scene.add(m);
}

function nearest(x, z) {
  let best = 0, d = Infinity;
  for (let i = 0; i < N; i++) {
    const q = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2;
    if (q < d) { d = q; best = i; }
  }
  return { i: best, dist: Math.sqrt(d) };
}

// Одинаковые «случайные» числа у всех игроков, чтобы лес совпадал
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// ================= Лес и вешки =================
const trees = [];
for (let k = 0; k < 6000 && trees.length < 750; k++) {
  const x = -90 + rnd() * 470, z = -255 + rnd() * 530, d = nearest(x, z).dist;
  if (d > ROAD + 5 && d < 75) trees.push({ x, z, s: 0.8 + rnd() * 0.9, r: rnd() * 6 });
}
const tmp = new THREE.Object3D();
function instanced(geo, material, y) {
  const m = new THREE.InstancedMesh(geo, material, trees.length);
  trees.forEach((t, i) => {
    tmp.position.set(t.x, y * t.s, t.z); tmp.rotation.set(0, t.r, 0); tmp.scale.setScalar(t.s); tmp.updateMatrix();
    m.setMatrixAt(i, tmp.matrix);
  });
  m.castShadow = true; m.frustumCulled = false; scene.add(m);
}
instanced(new THREE.CylinderGeometry(0.22, 0.3, 1.6, 6), mat(0x4a3f3a), 0.8);
[[2.3, 3.4, 2.9], [1.8, 3, 4.7], [1.2, 2.6, 6.4]].forEach(([r, h, y], i) =>
  instanced(new THREE.ConeGeometry(r, h, 7), mat([0x2f5a50, 0x386859, 0x437663][i]), y));

const poles = [];
for (let i = 0; i < N; i += 14) for (const s of [-1, 1]) poles.push(pts[i].clone().addScaledVector(rights[i], s * (ROAD + 1)));
for (const [h, y, c] of [[1.1, 0.55, 0xd9503f], [0.22, 0.8, 0xffffff]]) {
  const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(c === 0xffffff ? 0.075 : 0.06, 0.07, h, 6), mat(c), poles.length);
  poles.forEach((p, i) => { tmp.position.set(p.x, y, p.z); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); });
  m.frustumCulled = false; scene.add(m);
}

// ================= Машина =================
const car = new THREE.Group(), body = new THREE.Group(), wheels = [];
car.add(body); scene.add(car);
function part(w, h, d, x, y, z, m) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z); o.castShadow = true; body.add(o); return o;
}
const paint = mat(0xd9482f), glass = mat(0x22313c), dark = mat(0x2a343b);
part(1.75, 0.5, 4, 0, 0.62, 0, paint);
part(1.5, 0.48, 2, 0, 1.1, -0.3, glass);
part(1.42, 0.08, 1.7, 0, 1.38, -0.3, mat(0xf3efe6));
part(1.8, 0.16, 4.1, 0, 0.42, 0, dark);
part(1.6, 0.07, 0.35, 0, 1.12, -1.95, dark);
for (const s of [-1, 1]) {
  part(0.35, 0.16, 0.06, s * 0.62, 0.68, 2.01, mat(0xfff4cf, { emissive: 0xfff0b0, emissiveIntensity: 0.6 }));
}
const tail = mat(0x8c1f1a, { emissive: 0xff2a1a, emissiveIntensity: 0.2 });
for (const s of [-1, 1]) part(0.42, 0.14, 0.06, s * 0.6, 0.7, -2.01, tail);
const tyre = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 12).rotateZ(Math.PI / 2);
for (const [x, z] of [[-0.82, 1.25], [0.82, 1.25], [-0.82, -1.25], [0.82, -1.25]]) {
  const w = new THREE.Mesh(tyre, dark); w.position.set(x, 0.34, z); w.rotation.order = 'YXZ'; w.castShadow = true;
  car.add(w); wheels.push(w);
}

const S = { x: 0, z: 0, h: 0, vx: 0, vz: 0, yaw: 0, steer: 0, vf: 0, vl: 0, off: false, slip: 0, accel: 0 };
function placeAt(i) {
  Object.assign(S, { x: pts[i].x, z: pts[i].z, h: Math.atan2(dirs[i].x, dirs[i].z), vx: 0, vz: 0, yaw: 0, vf: 0, vl: 0 });
}
placeAt(N - 5);

// ================= Управление =================
const keys = {};
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code.startsWith('Arrow')) e.preventDefault();
  if (e.code === 'KeyR') placeAt(nearest(S.x, S.z).i);
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
const phone = { s: 0, g: 0, b: 0, n: 0, at: -1e9 };
const input = { s: 0, g: 0, b: 0 };
function readInput(dt) {
  const L = keys.ArrowLeft || keys.KeyA, R = keys.ArrowRight || keys.KeyD;
  const U = keys.ArrowUp || keys.KeyW, D = keys.ArrowDown || keys.KeyS;
  const usingKeys = L || R || U || D;
  if (!usingKeys && conn) {
    const fresh = performance.now() - phone.at < 500; // телефон замолчал: отпускаем педали
    input.s = phone.s; input.g = fresh ? phone.g : 0; input.b = fresh ? phone.b : 0;
  } else {
    input.s += clamp((R ? 1 : 0) - (L ? 1 : 0) - input.s, -4 * dt, 4 * dt);
    input.g = U ? 1 : 0; input.b = D ? 1 : 0;
  }
}

// ================= Физика =================
let lastBuzz = 0;
function buzz(ms, gap = 250) {
  const t = performance.now();
  if (conn && conn.open && t - lastBuzz > gap) { lastBuzz = t; conn.send({ t: 'buzz', ms }); }
}
function step(dt) {
  const near = nearest(S.x, S.z);
  S.off = near.dist > ROAD + 0.3;
  const grip = S.off ? CAR.gripSnow : CAR.gripRoad;

  const fx = Math.sin(S.h), fz = Math.cos(S.h);      // вперёд
  const rx = -fz, rz = fx;                           // вправо
  let vf = S.vx * fx + S.vz * fz, vl = S.vx * rx + S.vz * rz;

  // Газ, тормоз, задний ход
  const traction = S.off ? 0.55 : 1;
  let a = input.g * CAR.engine * traction * Math.max(0, 1 - vf / CAR.topSpeed);
  a -= vf * (S.off ? 0.25 : 0.03);
  if (Math.abs(vf) < 0.3 && !input.g && !input.b) a = -vf / dt;
  if (input.b > 0) {
    if (vf > 0.5) a -= input.b * CAR.brake * (S.off ? 0.5 : 1);
    else if (!input.g && vf > -CAR.reverse) a -= input.b * 5;
  }
  vf += a * dt;

  // Руль: на скорости колёса поворачиваются меньше
  const maxSteer = CAR.maxSteer / (1 + Math.abs(vf) / 22);
  S.steer = input.s * maxSteer;
  let want = vf / CAR.wheelBase * Math.tan(S.steer);
  const limit = CAR.slide * grip / Math.max(3, Math.abs(vf));
  want = clamp(want, -limit, limit);
  S.slip = Math.abs(vf) > 3 ? Math.atan2(Math.abs(vl), Math.abs(vf)) : 0;
  if (S.slip > 0.45 && Math.sign(want) === Math.sign(vl) * -1 * Math.sign(vf)) want *= 0.35; // не даём закрутиться
  S.yaw += (want - S.yaw) * Math.min(1, 9 * dt);
  S.h -= S.yaw * dt;

  // Шины гасят боковое скольжение, но не бесконечно сильно
  const sideGrip = grip * (1 - 0.15 * input.g);
  vl -= clamp(vl * 8, -sideGrip, sideGrip) * dt;

  S.vx = fx * vf + rx * vl; S.vz = fz * vf + rz * vl;
  S.x += S.vx * dt; S.z += S.vz * dt;
  S.vf = vf; S.vl = vl; S.accel = a;

  // Деревья
  for (const t of trees) {
    const dx = S.x - t.x, dz = S.z - t.z, d = Math.hypot(dx, dz), min = 1.5;
    if (d < min && d > 0) {
      const nx = dx / d, nz = dz / d, vn = S.vx * nx + S.vz * nz;
      S.x = t.x + nx * min; S.z = t.z + nz * min;
      if (vn < 0) {
        S.vx -= 1.3 * vn * nx; S.vz -= 1.3 * vn * nz;
        if (vn < -3) buzz(140);
      }
    }
  }
  if (S.off && Math.abs(vf) > 5) buzz(35, 180);
  else if (S.slip > 0.2 && vf > 8) buzz(20, 160);
  updateLap(near);
}

// ================= Круги =================
const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`;
let lap = 0, running = false, next = 1, best = null;
try { best = +localStorage.getItem('best') || null; } catch {}
const showBest = () => { $('best').textContent = 'Лучший круг: ' + (best ? fmt(best) : 'нет'); };
showBest();
let simTime = 0;
function updateLap({ i, dist }) {
  if (dist > 25) return;
  const sector = Math.floor(i / N * 12);              // 12 участков, пропускать нельзя
  if (!running) { if (sector === 0 && S.vf > 0) { running = true; lap = simTime; next = 1; } return; }
  if (sector === next % 12) {
    if (next === 12) {
      const t = simTime - lap;
      if (!best || t < best) { best = t; try { localStorage.setItem('best', t); } catch {} showBest(); }
      lap = simTime; next = 0;
    }
    next++;
  }
}

// ================= Телефон =================
let conn = null, latency = null;
const gameId = 'zg-' + Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
function showQR() {
  const url = new URL('controller.html', location.href); url.hash = gameId;
  if (location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(location.hostname)) {
    $('joinText').textContent = 'Игра открыта с компьютера, телефон её не увидит. Выложи файлы на GitHub Pages и открой по ссылке https. Клавиатура уже работает.';
    return;
  }
  const qr = qrcode(0, 'M'); qr.addData(url.href); qr.make();
  $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
  $('joinText').textContent = 'Наведи камеру телефона на код и открой ссылку. Лучше быть в одной сети Wi-Fi.';
}
const peer = new Peer(gameId, window.PEER_OPTIONS || {});
peer.on('open', showQR);
peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 2000));
peer.on('error', e => { if (!conn) $('joinText').textContent = 'Нет связи с сервером подключения (' + e.type + '). Проверь интернет и обнови страницу.'; });
peer.on('connection', c => {
  c.on('open', () => {
    if (conn && conn.open) { const old = conn; old.send({ t: 'bye' }); setTimeout(() => old.close(), 300); }
    conn = c; Object.assign(phone, { s: 0, g: 0, b: 0, n: 0, at: performance.now() }); latency = null;
    $('join').style.display = 'none';
  });
  c.on('data', m => {
    if (c !== conn || !m) return;
    if (m.t === 'in' && m.n > phone.n && [m.s, m.g, m.b].every(Number.isFinite)) {
      Object.assign(phone, { s: clamp(m.s, -1, 1), g: clamp(m.g, 0, 1), b: clamp(m.b, 0, 1), n: m.n, at: performance.now() });
    }
    if (m.t === 'pong') {
      const one = (performance.now() - m.at) / 2;
      latency = latency === null ? one : latency * 0.7 + one * 0.3;
    }
  });
  c.on('close', () => { if (c === conn) { conn = null; $('join').style.display = ''; } });
});
setInterval(() => {
  if (conn && conn.open) conn.send({ t: 'ping', at: performance.now() });
  if (conn && performance.now() - phone.at > 5000) { const old = conn; conn = null; old.close(); $('join').style.display = ''; }
  const silent = conn && performance.now() - phone.at > 1000;
  $('net').textContent = !conn ? 'Телефон не подключён' : silent ? 'Телефон не отвечает'
    : latency === null ? 'Телефон подключён' : `Телефон: связь ${Math.max(1, Math.round(latency))} мс`;
}, 400);

// ================= Главный цикл =================
const STEP = 1 / 120;
let last = performance.now(), acc = 0, camH = S.h;
const look = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.1); last = now; acc += dt;
  readInput(dt);
  while (acc >= STEP) { step(STEP); acc -= STEP; simTime += STEP; }

  car.position.set(S.x, 0, S.z); car.rotation.y = S.h;
  body.rotation.z += (clamp(S.yaw * S.vf * 0.005, -0.08, 0.08) - body.rotation.z) * Math.min(1, 8 * dt);
  body.rotation.x += (clamp(-S.accel * 0.004, -0.05, 0.05) - body.rotation.x) * Math.min(1, 8 * dt);
  wheels.forEach((w, i) => { w.rotation.x += S.vf * dt / 0.34; if (i < 2) w.rotation.y = -S.steer; });
  tail.emissiveIntensity = input.b > 0.05 ? 1.6 : 0.2;

  // Камера смотрит туда, куда едет машина, поэтому занос хорошо видно
  const dir = S.vf > 4 ? Math.atan2(S.vx, S.vz) : S.h;
  camH += Math.atan2(Math.sin(dir - camH), Math.cos(dir - camH)) * (1 - Math.exp(-5 * dt));
  const back = 10 + Math.abs(S.vf) * 0.06;
  camera.position.set(S.x - Math.sin(camH) * back, 6.2, S.z - Math.cos(camH) * back);
  look.set(S.x + Math.sin(camH) * 7, 0.6, S.z + Math.cos(camH) * 7); camera.lookAt(look);
  sun.target.position.set(S.x, 0, S.z); sun.position.set(S.x - 60, 75, S.z + 35);

  $('kmh').textContent = Math.round(Math.abs(S.vf) * 3.6);
  $('lap').textContent = fmt(running ? simTime - lap : 0);
  $('iS').style.left = 50 + Math.min(0, input.s) * 50 + '%'; $('iS').style.width = Math.abs(input.s) * 50 + '%';
  $('iG').style.width = input.g * 100 + '%'; $('iB').style.width = input.b * 100 + '%';
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
window.debug = { S, phone, input, pts, N, nearest, trackLength, trees, CAR, get best() { return best; }, step, get simTime() { return simTime; }, advance: () => { simTime += STEP; } };
