import * as THREE from 'three';
import { createSound } from './sound.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ================= Виды машин: меняй и смотри, что будет =================
// engine разгон м/с², brake торможение м/с², topSpeed м/с (50 = 180 км/ч), reverse скорость назад,
// maxSteer угол колёс на малой скорости, gripRoad/gripSnow сцепление на дороге и снегу (меньше = больше заносов),
// slide насколько машина поворачивает сильнее, чем держат шины.
// Внешний вид: color, w ширина, len длина, h высота кузова, cab длина кабины, wheel радиус колеса.
const CARS = [
  { name: 'Седан', color: 0xd9482f, w: 1.75, len: 4.0, h: 0.5, cab: 2.0, wheel: 0.34,
    engine: 10, brake: 15, topSpeed: 50, reverse: 8, maxSteer: 0.55, gripRoad: 15.5, gripSnow: 7, slide: 1.2 },
  { name: 'Спорт', color: 0xf2b84b, w: 1.85, len: 4.3, h: 0.4, cab: 1.6, wheel: 0.33,
    engine: 13, brake: 17, topSpeed: 58, reverse: 8, maxSteer: 0.5, gripRoad: 14.5, gripSnow: 5.5, slide: 1.35 },
  { name: 'Ралли', color: 0x2f7fc1, w: 1.75, len: 3.8, h: 0.5, cab: 1.9, wheel: 0.36,
    engine: 11, brake: 14, topSpeed: 47, reverse: 8, maxSteer: 0.6, gripRoad: 14.5, gripSnow: 11, slide: 1.3 },
  { name: 'Внедорожник', color: 0x4f7a3a, w: 1.95, len: 4.4, h: 0.7, cab: 2.4, wheel: 0.45,
    engine: 8, brake: 12, topSpeed: 42, reverse: 7, maxSteer: 0.5, gripRoad: 17, gripSnow: 12, slide: 1.1 },
];
const CAR = { ...CARS[0], wheelBase: 2.5 }; // текущая машина
const ROAD = 5.5;   // половина ширины дороги, м

const sound = createSound();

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

// ================= Машины =================
const glass = mat(0x22313c), dark = mat(0x2a343b), roof = mat(0xf3efe6);
const lamp = mat(0xfff4cf, { emissive: 0xfff0b0, emissiveIntensity: 0.6 });
// Собирает машину вида c с цветом color. Используется и для своей, и для чужих машин.
function makeCar(c, color) {
  const group = new THREE.Group(), body = new THREE.Group(), wheels = [], wheelPos = [];
  group.add(body);
  const paint = mat(color), tail = mat(0x8c1f1a, { emissive: 0xff2a1a, emissiveIntensity: 0.2 });
  const part = (w, h, d, x, y, z, m) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z); o.castShadow = true; body.add(o);
  };
  const r = c.wheel, y0 = r + 0.08, hl = c.len / 2, top = y0 + c.h - 0.05;
  part(c.w, c.h, c.len, 0, y0 + c.h / 2 - 0.05, 0, paint);
  part(c.w - 0.25, 0.48, c.cab, 0, top + 0.24, -0.3, glass);
  part(c.w - 0.33, 0.08, c.cab - 0.3, 0, top + 0.52, -0.3, roof);
  part(c.w + 0.05, 0.16, c.len + 0.1, 0, y0, 0, dark);
  part(c.w - 0.15, 0.07, 0.35, 0, top + 0.26, -hl + 0.05, dark);
  for (const s of [-1, 1]) {
    part(0.35, 0.16, 0.06, s * (c.w / 2 - 0.25), top - 0.19, hl + 0.01, lamp);
    part(0.42, 0.14, 0.06, s * (c.w / 2 - 0.27), top - 0.17, -hl - 0.01, tail);
  }
  const tyre = new THREE.CylinderGeometry(r, r, 0.26, 12).rotateZ(Math.PI / 2);
  const wx = c.w / 2 - 0.05, wz = Math.min(1.25, hl - r - 0.2);
  for (const [x, z] of [[-wx, wz], [wx, wz], [-wx, -wz], [wx, -wz]]) {
    const w = new THREE.Mesh(tyre, dark); w.position.set(x, r, z); w.rotation.order = 'YXZ'; w.castShadow = true;
    group.add(w); wheels.push(w); wheelPos.push([x, z]);
  }
  scene.add(group);
  return { group, body, wheels, wheelPos, tail, paint, r };
}
function disposeCar(m) {
  m.group.removeFromParent();
  m.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  m.paint.dispose(); m.tail.dispose();
}
// Поставить машину: позиция, направление, угол колёс, скорость (для вращения колёс), тормоз
function poseCar(m, x, z, h, steer, v, brake, dt) {
  m.group.position.set(x, 0, z); m.group.rotation.y = h;
  m.wheels.forEach((w, i) => { w.rotation.x += v * dt / m.r; if (i < 2) w.rotation.y = -steer; });
  m.tail.emissiveIntensity = brake ? 1.6 : 0.2;
}

// Заезд по сети. phase: solo (один), lobby (в комнате, ждём старта), count (обратный отсчёт), race
const LAPS = 3;
const SLOT_COLORS = [0xd9482f, 0x2f7fc1, 0xf2b84b, 0x8e5cc4];
const race = { phase: 'solo', round: 0, goAt: 0, go: 0, laps: 0, fin: null, slot: 0 };

// Своя машина. Выбор: кнопки в углу экрана или клавиша C
let carIdx = 0, my = null, myColor = null;
try { carIdx = clamp(Math.floor(+localStorage.getItem('car')) || 0, 0, CARS.length - 1); } catch {}
function rebuildMine() {
  const color = race.phase === 'solo' ? CAR.color : SLOT_COLORS[race.slot];
  if (my && color === myColor && my.kind === carIdx) return;
  if (my) disposeCar(my);
  my = makeCar(CAR, color); my.kind = carIdx; myColor = color;
}
const statMax = k => Math.max(...CARS.map(c => c[k]));
const STATS = [['Скорость', 'topSpeed'], ['Разгон', 'engine'], ['Дорога', 'gripRoad'], ['Снег', 'gripSnow']];
function selectCar(i) {
  if (race.phase === 'count' || race.phase === 'race') return; // во время заезда машину не меняем
  carIdx = (i + CARS.length) % CARS.length;
  Object.assign(CAR, CARS[carIdx]);
  rebuildMine();
  try { localStorage.setItem('car', carIdx); } catch {}
  $('carBtns').querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === carIdx));
  $('carStats').innerHTML = STATS.map(([t, k]) =>
    `<div class="row"><span>${t}</span><div class="m"><i style="width:${CAR[k] / statMax(k) * 100}%;background:#8fc3e6"></i></div></div>`).join('');
}
CARS.forEach((c, i) => {
  const b = document.createElement('button'); b.textContent = c.name;
  b.onclick = () => { selectCar(i); b.blur(); };
  $('carBtns').append(b);
});
selectCar(carIdx);

// ================= Следы от колёс =================
const MARKS = 4000;
const marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }), MARKS);
marks.frustumCulled = false; marks.renderOrder = 1;
tmp.position.set(0, -10, 0); tmp.rotation.set(0, 0, 0); tmp.scale.set(0, 0, 0); tmp.updateMatrix();
const ROAD_MARK = new THREE.Color(0x22272b), SNOW_MARK = new THREE.Color(0xa9bac6);
for (let i = 0; i < MARKS; i++) { marks.setMatrixAt(i, tmp.matrix); marks.setColorAt(i, ROAD_MARK); }
scene.add(marks);
let markI = 0;
const lastMark = [null, null];
function updateMarks() {
  const sliding = Math.abs(S.vf) > 4 && (S.slip > 0.12 || (input.b > 0.7 && S.vf > 10));
  const onSnow = S.off && Math.abs(S.vf) > 1.5;      // по снегу след остаётся всегда
  if (!sliding && !onSnow) { lastMark[0] = lastMark[1] = null; return; }
  const c = Math.cos(S.h), s = Math.sin(S.h);
  for (let k = 0; k < 2; k++) {
    const [lx, lz] = my.wheelPos[2 + k];                // задние колёса
    const x = S.x + lx * c + lz * s, z = S.z - lx * s + lz * c;
    const p = lastMark[k];
    if (!p) { lastMark[k] = [x, z]; continue; }
    const dx = x - p[0], dz = z - p[1], d = Math.hypot(dx, dz);
    if (d < 0.3) continue;
    if (d < 4) {
      tmp.position.set((x + p[0]) / 2, 0.065, (z + p[1]) / 2);
      tmp.rotation.set(0, Math.atan2(dx, dz), 0); tmp.scale.set(0.26, 1, d + 0.05); tmp.updateMatrix();
      marks.setMatrixAt(markI, tmp.matrix); marks.setColorAt(markI, S.off ? SNOW_MARK : ROAD_MARK);
      markI = (markI + 1) % MARKS;
      marks.instanceMatrix.needsUpdate = true; marks.instanceColor.needsUpdate = true;
    }
    lastMark[k] = [x, z];
  }
}

const S = { x: 0, z: 0, h: 0, vx: 0, vz: 0, yaw: 0, steer: 0, vf: 0, vl: 0, off: false, slip: 0, accel: 0, i: 0 };
function placeAt(i, side = 0) {           // side: сдвиг вбок от центра дороги, м
  lastMark[0] = lastMark[1] = null;
  Object.assign(S, { x: pts[i].x + rights[i].x * side, z: pts[i].z + rights[i].z * side, h: Math.atan2(dirs[i].x, dirs[i].z), vx: 0, vz: 0, yaw: 0, vf: 0, vl: 0 });
}
placeAt(N - 5);

// ================= Управление =================
const keys = {};
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;          // печатаем имя, а не едем
  keys[e.code] = true;
  if (e.code.startsWith('Arrow')) e.preventDefault();
  if (e.code === 'KeyR') placeAt(nearest(S.x, S.z).i);
  if (e.code === 'KeyC') selectCar(carIdx + 1);
  if (e.code === 'Enter') hostStart();
  if (e.code === 'KeyM') showSound(sound.toggle());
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
  if (race.phase === 'count') { input.g = 0; input.b = 0; } // стоим на старте до отсчёта
}

// ================= Физика =================
let lastBuzz = 0, lastHit = -1;
function buzz(ms, gap = 250) {
  const t = performance.now();
  if (conn && conn.open && t - lastBuzz > gap) { lastBuzz = t; conn.send({ t: 'buzz', ms }); }
}
function step(dt) {
  const near = nearest(S.x, S.z);
  S.off = near.dist > ROAD + 0.3; S.i = near.i;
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
        if (vn < -3) { buzz(140); if (simTime - lastHit > 0.15) { lastHit = simTime; sound.hit(-vn / 20); } }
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
  if (!running) { if (sector === 0 && S.vf > 0 && race.phase !== 'count') { running = true; lap = simTime; next = 1; } return; }
  if (sector === next % 12) {
    if (next === 12) {
      const t = simTime - lap;
      if (!best || t < best) { best = t; try { localStorage.setItem('best', t); } catch {} showBest(); }
      lap = simTime; next = 0;
      if (race.phase === 'race' && race.fin === null && ++race.laps >= LAPS) race.fin = simTime - race.go;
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
peer.on('open', () => { showQR(); if (net.roomId) joinRoom(); });
peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 2000));
peer.on('error', e => {
  if (e.type === 'peer-unavailable' && net.role === 'client') { net.msg = 'Комната не найдена: хозяин закрыл игру или ссылка неверная.'; return; }
  if (!conn) $('joinText').textContent = 'Нет связи с сервером подключения (' + e.type + '). Проверь интернет и обнови страницу.'; });
peer.on('connection', c => {
  if (c.metadata && c.metadata.k === 'player') return acceptPlayer(c); // друг, а не телефон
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

// ================= Игра с друзьями =================
// Звезда: хозяин комнаты принимает до 3 друзей и пересылает всем состояния всех машин.
// Каждый считает только свою машину и 20 раз в секунду шлёт позицию. Чужие машины рисуем
// с задержкой DELAY и плавно ведём между полученными точками.
const MAX_PLAYERS = 4, SEND_MS = 50, DELAY = 100;
const net = { role: 'solo', roomId: null, hostConn: null, clients: new Map(), msg: '' };
// role: solo | host (ко мне подключились друзья) | client (я зашёл по ссылке друга)
const hashRoom = location.hash.match(/room=(zg-[0-9a-f]+)/);
if (hashRoom && hashRoom[1] !== gameId) net.roomId = hashRoom[1];
const remotes = new Map();   // id -> чужая машина
let myName = '';
try { myName = localStorage.getItem('name') || ''; } catch {}
$('name').value = myName;
$('name').onkeydown = e => { if (e.key === 'Enter' || e.key === 'Escape') e.target.blur(); };
$('name').oninput = e => { myName = e.target.value.trim().slice(0, 14); try { localStorage.setItem('name', myName); } catch {} };
const nameOf = p => p.name || 'Игрок ' + (p.slot + 1);
const num = (v, d = 0) => Number.isFinite(v) ? v : d;

function setPhase(phase) { race.phase = phase; rebuildMine(); }

// ---- хозяин
function acceptPlayer(c) {
  c.on('open', () => {
    if (net.role === 'client' || net.clients.size >= MAX_PLAYERS - 1) {
      c.send({ t: 'full' }); setTimeout(() => c.close(), 300); return;
    }
    const used = new Set([0, ...[...net.clients.values()].map(p => p.slot)]);
    let slot = 1; while (used.has(slot)) slot++;
    net.clients.set(c.peer, { c, slot, seen: performance.now() });
    if (net.role === 'solo') { net.role = 'host'; race.slot = 0; setPhase('lobby'); }
  });
  c.on('data', m => {
    const cl = net.clients.get(c.peer);
    if (!cl || cl.c !== c || !m || m.t !== 'st') return;
    cl.seen = performance.now();
    gotState(c.peer, { ...m, slot: cl.slot });
  });
  c.on('close', () => {
    const cl = net.clients.get(c.peer);
    if (!cl || cl.c !== c) return;
    net.clients.delete(c.peer); dropRemote(c.peer);
    if (!net.clients.size && net.role === 'host') { net.role = 'solo'; setPhase('solo'); }
  });
}
function hostStart() {
  if (net.role !== 'host') return;
  race.round++;
  startCountdown(performance.now() + 3500);
}

// ---- друг, зашедший по ссылке
function joinRoom() {
  if (net.hostConn) net.hostConn.close();
  for (const id of [...remotes.keys()]) dropRemote(id);
  net.role = 'client'; net.msg = 'Подключаюсь к комнате…'; race.slot = 1; setPhase('lobby');
  const c = peer.connect(net.roomId, { metadata: { k: 'player' }, serialization: 'json', reliable: false });
  net.hostConn = c;
  const fail = setTimeout(() => {
    if (c.open || c !== net.hostConn) return;
    net.msg = 'Не удалось соединиться с комнатой. Проверь интернет у обоих. Если вы в разных сетях, роутер может блокировать прямое соединение: тогда понадобится TURN-сервер.';
    c.close();
  }, 12000);
  c.on('open', () => { clearTimeout(fail); if (c === net.hostConn) net.msg = ''; });
  c.on('data', m => {
    if (c !== net.hostConn || !m) return;
    if (m.t === 'full') net.msg = 'Комната заполнена: в ней уже 4 игрока.';
    if (m.t === 'room') gotRoom(m);
  });
  c.on('close', () => {
    if (c !== net.hostConn) return;
    clearTimeout(fail);
    net.hostConn = null; net.role = 'solo'; setPhase('solo');
    for (const id of [...remotes.keys()]) dropRemote(id);
    if (!net.msg) net.msg = 'Связь с комнатой потеряна.';
  });
}
function gotRoom(m) {
  if (!Array.isArray(m.p)) return;
  const seen = new Set();
  for (const p of m.p) {
    if (!p || typeof p.id !== 'string') continue;
    if (p.id === gameId) { if (p.slot !== race.slot) { race.slot = clamp(Math.floor(num(p.slot)), 0, 3); rebuildMine(); } continue; }
    seen.add(p.id); gotState(p.id, p);
  }
  for (const id of [...remotes.keys()]) if (!seen.has(id)) dropRemote(id);
  if ((m.ph === 'count' || m.ph === 'race') && m.rd !== race.round) { race.round = m.rd; startCountdown(performance.now() + num(m.goIn)); }
  else if (m.ph === 'lobby' && race.phase !== 'lobby') setPhase('lobby');
}

// ---- общее
function startCountdown(goAt) {
  race.goAt = goAt; race.laps = 0; race.fin = null; running = false;
  setPhase('count');
  const k = race.slot;                               // места на старте ёлочкой
  placeAt((N - 6 - 6 * k) % N, k % 2 ? 2.6 : -2.6);
}
function myState(now) {
  const r2 = v => Math.round(v * 100) / 100;
  return { at: now, name: myName, car: carIdx, x: r2(S.x), z: r2(S.z), h: r2(S.h), s: r2(S.steer), v: r2(S.vf),
    b: input.b > 0.05 ? 1 : 0, lap: race.laps, prog: running ? r2(S.i / N) : 0, fin: race.fin };
}
function gotState(id, m) {
  let r = remotes.get(id);
  if (!r) {
    r = { buf: [], off: null, lastAt: -Infinity, mesh: null, key: '', tag: document.createElement('div') };
    r.tag.className = 'tag'; document.body.append(r.tag);
    remotes.set(id, r);
  }
  const car = clamp(Math.floor(num(m.car)), 0, CARS.length - 1), slot = clamp(Math.floor(num(m.slot)), 0, 3);
  Object.assign(r, { name: String(m.name || '').slice(0, 14), slot, car, lap: num(m.lap), prog: num(m.prog),
    fin: Number.isFinite(m.fin) ? m.fin : null });
  r.last = { ...m, id, slot, car };
  const key = car + ':' + slot;
  if (r.key !== key) { if (r.mesh) disposeCar(r.mesh); r.mesh = makeCar(CARS[car], SLOT_COLORS[slot]); r.key = key; }
  r.tag.textContent = nameOf(r); r.tag.style.borderColor = '#' + SLOT_COLORS[slot].toString(16).padStart(6, '0');
  if (Number.isFinite(m.at) && m.at > r.lastAt && [m.x, m.z, m.h].every(Number.isFinite)) {
    r.lastAt = m.at;
    // Сдвиг часов: берём самую быструю доставку, медленно отпуская вверх, если сеть стала медленнее
    const d = performance.now() - m.at;
    r.off = r.off === null ? d : Math.min(d, r.off + 2);
    r.buf.push({ t: m.at, x: m.x, z: m.z, h: m.h, s: num(m.s), v: num(m.v), b: m.b });
    if (r.buf.length > 40) r.buf.shift();
  }
}
function dropRemote(id) {
  const r = remotes.get(id); if (!r) return;
  if (r.mesh) disposeCar(r.mesh);
  r.tag.remove(); remotes.delete(id);
}
const tagPos = new THREE.Vector3();
function drawRemotes(now, dt) {
  for (const r of remotes.values()) {
    if (!r.buf.length || !r.mesh) continue;
    const rt = now - r.off - DELAY;                   // момент на часах отправителя, который рисуем
    let a = r.buf[0], b = a;
    for (let k = r.buf.length - 1; k >= 0; k--) if (r.buf[k].t <= rt) { a = r.buf[k]; b = r.buf[k + 1] || a; break; }
    const u = b.t > a.t ? clamp((rt - a.t) / (b.t - a.t), 0, 1) : 0;
    const x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
    const h = a.h + Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h)) * u;
    poseCar(r.mesh, x, z, h, a.s + (b.s - a.s) * u, a.v + (b.v - a.v) * u, b.b, dt);
    tagPos.set(x, 2.8, z).project(camera);
    const show = tagPos.z < 1 && Math.hypot(x - S.x, z - S.z) < 120;
    r.tag.style.display = show ? '' : 'none';
    if (show) r.tag.style.transform = `translate(${(tagPos.x + 1) / 2 * innerWidth}px, ${(1 - tagPos.y) / 2 * innerHeight}px) translate(-50%, -100%)`;
  }
}

setInterval(() => {
  const now = performance.now();
  if (net.role === 'host') {
    for (const cl of net.clients.values()) if (now - cl.seen > 5000) cl.c.close();
    const p = [{ id: gameId, slot: 0, ...myState(now) }];
    for (const [id, r] of remotes) p.push(r.last);
    const msg = { t: 'room', ph: race.phase, rd: race.round, goIn: race.goAt - now, p };
    for (const cl of net.clients.values()) if (cl.c.open) cl.c.send(msg);
  } else if (net.role === 'client' && net.hostConn && net.hostConn.open) {
    net.hostConn.send({ t: 'st', ...myState(now) });
  }
}, SEND_MS);

// ---- панель комнаты
$('copy').onclick = async () => {
  const url = new URL(location.href); url.hash = 'room=' + gameId;
  try { await navigator.clipboard.writeText(url.href); $('copy').textContent = 'Ссылка скопирована'; }
  catch { prompt('Отправь эту ссылку друзьям:', url.href); }
  setTimeout(() => { $('copy').textContent = 'Скопировать ссылку для друзей'; }, 2000);
  $('copy').blur();
};
$('again').onclick = () => { $('again').blur(); joinRoom(); };
$('startBtn').onclick = () => { $('startBtn').blur(); hostStart(); };
function roomUI() {
  const me = { name: myName, slot: race.slot, lap: race.laps, prog: running ? S.i / N : 0, fin: race.fin, me: true };
  const all = race.phase === 'solo' ? [] : [me, ...remotes.values()];
  const inRace = race.phase === 'count' || race.phase === 'race';
  all.sort((a, b) => (a.fin ?? 1e9) - (b.fin ?? 1e9) || (b.lap + b.prog) - (a.lap + a.prog));
  $('players').innerHTML = '';
  all.forEach((p, i) => {
    const row = document.createElement('div'); row.className = 'pl' + (p.me ? ' me' : '');
    const dot = '#' + SLOT_COLORS[p.slot].toString(16).padStart(6, '0');
    const status = !inRace ? '' : p.fin !== null ? fmt(p.fin) : `круг ${Math.min(LAPS, p.lap + 1)}/${LAPS}`;
    row.innerHTML = `<b>${inRace ? i + 1 : ''}</b><i style="background:${dot}"></i><span></span><em>${status}</em>`;
    row.querySelector('span').textContent = nameOf(p) + (p.me ? ' (ты)' : '');
    $('players').append(row);
  });
  $('invite').style.display = net.role === 'client' ? 'none' : '';
  $('startBtn').style.display = net.role === 'host' ? '' : 'none';
  $('startBtn').textContent = race.phase === 'lobby' ? 'Старт (Enter)' : 'Новый заезд (Enter)';
  $('again').style.display = net.roomId && net.role === 'solo' ? '' : 'none';
  $('roomMsg').textContent = net.msg || (net.role === 'client' && race.phase === 'lobby' ? 'Ждём, когда хозяин нажмёт «Старт».'
    : net.role === 'solo' ? 'Отправь ссылку друзьям. Каждому нужен свой компьютер и свой телефон.'
    : race.phase === 'race' && all.every(p => p.fin !== null) ? 'Заезд окончен!' : '');
}
setInterval(roomUI, 250);

const showSound = on => { $('snd').textContent = on ? 'Звук: вкл (M)' : 'Звук: выкл (M)'; };
showSound(sound.on);
$('snd').onclick = () => { showSound(sound.toggle()); $('snd').blur(); };
let lastBeep = null;

// ================= Главный цикл =================
const STEP = 1 / 120;
let last = performance.now(), acc = 0, camH = S.h, camPull = 0;
const look = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.1); last = now; acc += dt;
  readInput(dt);
  while (acc >= STEP) { step(STEP); acc -= STEP; simTime += STEP; }

  if (race.phase === 'count' && now >= race.goAt) { setPhase('race'); race.go = simTime; }
  poseCar(my, S.x, S.z, S.h, S.steer, S.vf, input.b > 0.05, dt);
  my.body.rotation.z += (clamp(S.yaw * S.vf * 0.005, -0.08, 0.08) - my.body.rotation.z) * Math.min(1, 8 * dt);
  my.body.rotation.x += (clamp(-S.accel * 0.004, -0.05, 0.05) - my.body.rotation.x) * Math.min(1, 8 * dt);
  updateMarks();
  drawRemotes(now, dt);

  // Камера смотрит туда, куда едет машина, поэтому занос хорошо видно
  const dir = S.vf > 4 ? Math.atan2(S.vx, S.vz) : S.h;
  camH += Math.atan2(Math.sin(dir - camH), Math.cos(dir - camH)) * (1 - Math.exp(-5 * dt));
  // При разгоне камера отъезжает назад, при торможении подъезжает: так чувствуется ускорение
  camPull += (clamp(S.accel * 0.2, -1.6, 2) - camPull) * (1 - Math.exp(-3 * dt));
  const back = 10 + Math.abs(S.vf) * 0.06 + camPull;
  camera.position.set(S.x - Math.sin(camH) * back, 6.2 + camPull * 0.15, S.z - Math.cos(camH) * back);
  look.set(S.x + Math.sin(camH) * 7, 0.6, S.z + Math.cos(camH) * 7); camera.lookAt(look);
  sun.target.position.set(S.x, 0, S.z); sun.position.set(S.x - 60, 75, S.z + 35);

  $('kmh').textContent = Math.round(Math.abs(S.vf) * 3.6);
  $('lap').textContent = fmt(running ? simTime - lap : 0);
  const left = (race.goAt - now) / 1000;
  const beepNow = race.phase === 'count' ? Math.ceil(left) : race.phase === 'race' && left > -1 ? 0 : null;
  if (beepNow !== lastBeep && beepNow !== null) sound.beep(beepNow === 0);
  lastBeep = beepNow;
  sound.update({ v: S.vf, top: CAR.topSpeed, gas: input.g, slip: S.slip, off: S.off, brake: input.b });
  $('count').textContent = race.phase === 'count' ? Math.ceil(left) : race.phase === 'race' && left > -1 ? 'Старт!'
    : race.fin !== null && race.phase === 'race' ? 'Финиш! ' + fmt(race.fin) : '';
  $('raceLap').textContent = race.phase === 'race' && race.fin === null ? `Круг ${Math.min(LAPS, race.laps + 1)} из ${LAPS}` : '';
  const prog = running ? S.i / N : 0;               // старт в точке 0, поэтому номер точки = доля круга
  $('progFill').style.width = prog * 100 + '%'; $('progText').textContent = Math.floor(prog * 100) + '%';
  $('iS').style.left = 50 + Math.min(0, input.s) * 50 + '%'; $('iS').style.width = Math.abs(input.s) * 50 + '%';
  $('iG').style.width = input.g * 100 + '%'; $('iB').style.width = input.b * 100 + '%';
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
window.debug = { S, phone, input, pts, N, nearest, trackLength, trees, CAR, CARS, selectCar, marks, net, race, remotes, hostStart, gameId, sound, get markI() { return markI; }, get best() { return best; }, step, get simTime() { return simTime; }, advance: () => { simTime += STEP; } };
