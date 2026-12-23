import * as THREE from 'three';
import { Sky } from './addons/objects/Sky.js';
import { EffectComposer } from './addons/postprocessing/EffectComposer.js';
import { RenderPass } from './addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from './addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from './addons/loaders/GLTFLoader.js';
import { createSound } from './sound.js?v=12';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ================= Виды машин: меняй и смотри, что будет =================
// engine разгон м/с², brake торможение м/с², topSpeed м/с (50 = 180 км/ч), reverse скорость назад,
// maxSteer угол колёс на малой скорости, gripRoad/gripSnow сцепление на дороге и снегу (меньше = больше заносов),
// slide насколько машина поворачивает сильнее, чем держат шины.
// Внешний вид (упрощённый, без логотипов): color, w ширина, len длина, wheel радиус колеса,
// shape силуэт сбоку: высоты nose/belt/tail/roof (м от земли) и расстояния от переднего бампера:
// ws начало лобового стекла, roofF/roofR начало и конец крыши, rw конец заднего стекла.
// wing антикрыло (0 губа, 0.5 утиный хвост, 1 большое на стойках), exhaust число выхлопных труб с каждой стороны ×2.
// model (необязательно): GLB-модель вместо процедурной, например { url: 'models/car.glb', rotY: 0 }.
//   Только модели с лицензией! rotY поворот в градусах, если модель смотрит не вперёд. См. applyModel.
// Характеристики подобраны так, чтобы машины были примерно равны: у каждой своя сильная сторона.
const CARS = [
  { name: 'Nissan Skyline R34 GT-R', redline: 8000, about: 'Полный привод: лучше всех на снегу', color: 0x1b3a9a,
    w: 1.79, len: 4.6, wheel: 0.34, wing: 1, exhaust: 2,
    model: { url: 'models/nissan-r34.glb', rotY: 0 },
    shape: { nose: 0.66, belt: 0.92, tail: 0.95, roof: 1.36, ws: 1.35, roofF: 2.05, roofR: 3.0, rw: 3.55 },
    engine: 12.6, brake: 17.5, topSpeed: 58, reverse: 8, maxSteer: 0.58, gripRoad: 22, gripSnow: 11.2, slide: 1.15 },
  { name: 'Ford Mustang GT', redline: 7000, about: 'Самый мощный и быстрый, но скользкий', color: 0xd9480f,
    w: 1.92, len: 4.8, wheel: 0.36, wing: 0, exhaust: 4,
    shape: { nose: 0.72, belt: 0.96, tail: 0.93, roof: 1.38, ws: 1.8, roofF: 2.45, roofR: 3.15, rw: 4.15 },
    engine: 13.2, brake: 17, topSpeed: 59, reverse: 8, maxSteer: 0.56, gripRoad: 20.5, gripSnow: 8.5, slide: 1.3 },
  { name: 'Porsche 911 GTS', redline: 7800, about: 'Лучшие тормоза и повороты', color: 0xd5d8db,
    w: 1.85, len: 4.5, wheel: 0.35, wing: 0.5, exhaust: 2,
    shape: { nose: 0.6, belt: 0.88, tail: 0.96, roof: 1.3, ws: 1.25, roofF: 1.95, roofR: 2.6, rw: 4.05 },
    engine: 12.8, brake: 19, topSpeed: 58, reverse: 8, maxSteer: 0.59, gripRoad: 22.6, gripSnow: 9.5, slide: 1.2 },
  { name: 'BMW M5 F10', redline: 7200, about: 'Тяжёлый, мощный и очень устойчивый', color: 0x0b5fd6,
    w: 1.9, len: 4.9, wheel: 0.36, wing: 1, exhaust: 4,
    shape: { nose: 0.7, belt: 0.98, tail: 1.0, roof: 1.45, ws: 1.45, roofF: 2.15, roofR: 3.4, rw: 4.0 },
    engine: 12.9, brake: 18, topSpeed: 58.5, reverse: 8, maxSteer: 0.57, gripRoad: 22, gripSnow: 10, slide: 1.1 },
  { name: 'Mitsubishi Lancer Evolution IX', redline: 7800, about: 'Полный привод, цепкий и резкий', color: 0xc8202a,
    model: { url: 'models/lancer-evo-ix.glb', rotY: 0 },
    w: 1.81, len: 4.49, wheel: 0.33, wing: 1, exhaust: 2,
    shape: { nose: 0.68, belt: 0.95, tail: 1.0, roof: 1.43, ws: 1.35, roofF: 2.0, roofR: 3.1, rw: 3.6 },
    engine: 12.7, brake: 17.8, topSpeed: 58, reverse: 8, maxSteer: 0.59, gripRoad: 22.4, gripSnow: 11, slide: 1.12 },
  { name: 'Ford Mustang Boss 302', redline: 7300, about: 'Классический мускул: мощный, но хвост играет', color: 0xf2b84b,
    model: { url: 'models/mustang-boss302.glb', rotY: 0 },
    w: 1.88, len: 4.7, wheel: 0.35, wing: 0.5, exhaust: 2,
    shape: { nose: 0.7, belt: 0.95, tail: 0.95, roof: 1.3, ws: 1.8, roofF: 2.4, roofR: 3.1, rw: 3.9 },
    engine: 13.1, brake: 16.8, topSpeed: 59, reverse: 8, maxSteer: 0.56, gripRoad: 20.6, gripSnow: 8.5, slide: 1.3 },
  { name: 'Porsche 718 Cayman GTS', redline: 7500, about: 'Среднемоторный: лучшие повороты', color: 0xd5d8db,
    model: { url: 'models/porsche-718-gts.glb', rotY: 0 },
    w: 1.8, len: 4.4, wheel: 0.34, wing: 0, exhaust: 2,
    shape: { nose: 0.6, belt: 0.85, tail: 0.95, roof: 1.28, ws: 1.2, roofF: 1.9, roofR: 2.7, rw: 3.5 },
    engine: 12.7, brake: 18.8, topSpeed: 57.5, reverse: 8, maxSteer: 0.59, gripRoad: 22.7, gripSnow: 9.5, slide: 1.2 },
  { name: 'BMW M5 E39', redline: 7000, about: 'Лёгкий старый M5: ровный во всём', color: 0x1b2a4a,
    model: { url: 'models/bmw-m5-e39.glb', rotY: 0 },
    w: 1.8, len: 4.78, wheel: 0.34, wing: 0, exhaust: 4,
    shape: { nose: 0.7, belt: 0.97, tail: 0.98, roof: 1.4, ws: 1.5, roofF: 2.2, roofR: 3.3, rw: 4.0 },
    engine: 12.7, brake: 17.8, topSpeed: 58, reverse: 8, maxSteer: 0.58, gripRoad: 22, gripSnow: 10.5, slide: 1.12 },
  { name: 'BMW M5 E60', redline: 8300, about: 'Мощный V10, тяжёлый на скользком', color: 0x6c6f73,
    model: { url: 'models/bmw-m5-e60.glb', rotY: 0 },
    w: 1.85, len: 4.85, wheel: 0.35, wing: 0, exhaust: 4,
    shape: { nose: 0.7, belt: 0.98, tail: 1.0, roof: 1.42, ws: 1.5, roofF: 2.2, roofR: 3.4, rw: 4.0 },
    engine: 13.1, brake: 17.2, topSpeed: 59, reverse: 8, maxSteer: 0.56, gripRoad: 21, gripSnow: 9, slide: 1.2 },
  { name: 'Corvette C6.R', redline: 6800, about: 'Гоночная: быстрая и с лучшими тормозами', color: 0xf5c400,
    model: { url: 'models/corvette-c6r.glb', rotY: 0 },
    w: 1.95, len: 4.5, wheel: 0.36, wing: 1, exhaust: 2,
    shape: { nose: 0.55, belt: 0.8, tail: 0.95, roof: 1.2, ws: 1.5, roofF: 2.1, roofR: 3.0, rw: 3.6 },
    engine: 13, brake: 19, topSpeed: 59, reverse: 8, maxSteer: 0.57, gripRoad: 22.3, gripSnow: 8, slide: 1.25 },
  // Лучшая во всём: самая быстрая, лучший разгон и тормоза, цепкая и на дороге, и на снегу.
  { name: 'Mercedes-Benz E50 AMG (W210)', 
    redline: 8500, 
    about: 'Лучшая во всём: разгон, скорость, тормоза, повороты, снег', 
    color: 0xc9ced4,
    model: { url: 'models/mercedes-e50.glb', rotY: 0, paint: 'MI_1241010001', fixed: true },
    engineSound: { low: 'sounds/w210_low.wav', high: 'sounds/w210_high.wav' },   // свой звук мотора (см. sound.js, setEngine)
    w: 1.8, len: 4.8, wheel: 0.34, wing: 0, exhaust: 4,
    shape: { nose: 0.7, belt: 0.97, tail: 0.98, roof: 1.43, ws: 1.5, roofF: 2.2, roofR: 3.3, rw: 4.0 },
    engine: 16.5, brake: 30, topSpeed: 90, reverse: 9, maxSteer: 0.75, gripRoad: 60.2, gripSnow: 60.5, slide: 1.80 },
];
let CAR = { ...CARS[0], wheelBase: 2.5 }; // текущая машина (при нескольких игроках подменяется на машину того, кого сейчас считаем)
const ROAD = 9;     // половина ширины дороги, м

const sound = createSound();
const TEST = { road: false, cam: null };  // для автотестов: везде дорога; своя камера

// ================= Трассы и оформление =================
// Все трассы начинаются в точке (0, 0) и едут вперёд по +z (линия старта и арка стоят там).
// Выбор трассы хранится в localStorage; ссылка для друзей содержит &track=N, чтобы у всех была одна.
const TRACKS = [
  // forks: развилки. from/to: где съезд и где слияние (берётся ближайшая точка основной трассы), via: точки объездной дороги.
  // boosts: доли круга, где лежат ускорители; gates: доли круга, где стоят ёлочные ворота.
  { name: 'Зимняя классика', about: 'Серпантин, шпильки и объезд по прямой, 2,2 км. День', theme: 'day', seed: 7,
    boosts: [0.06, 0.3, 0.58, 0.86], gates: [0.1, 0.2, 0.38, 0.5, 0.66, 0.8, 0.93],
    forks: [{ from: [415, 295], to: [435, -150], via: [[440, 250], [420, 130], [440, 10], [400, -70]] }],
    pts: [[0, 0], [0, 110], [0, 200], [30, 270], [90, 300], [160, 290], [220, 335], [290, 345], [350, 305], [415, 295], [478, 330], [525, 280], [525, 205],
      [485, 145], [505, 85], [545, 25], [525, -45], [465, -85], [435, -150], [475, -215], [425, -275], [345, -275], [275, -225], [205, -255],
      [135, -305], [65, -275], [20, -205], [0, -110]] },
  { name: 'Ёлочный городок', about: 'Техничная: петли, шиканы и два объезда, 2,1 км. Закат', theme: 'dusk', seed: 11,
    boosts: [0.08, 0.35, 0.62, 0.9], gates: [0.12, 0.22, 0.45, 0.55, 0.72, 0.84],
    forks: [{ from: [320, 310], to: [200, 125], via: [[250, 255]] }, { from: [-20, 160], to: [40, 280], via: [[10, 220]] }],
    pts: [[0, 0], [0, 90], [-20, 160], [-80, 190], [-120, 250], [-80, 310], [-10, 320], [40, 280], [90, 250], [150, 270], [190, 330], [260, 350], [320, 310],
      [330, 240], [290, 190], [230, 180], [200, 125], [230, 70], [300, 55], [345, 0], [330, -70], [270, -105], [200, -90], [150, -130], [160, -200],
      [110, -250], [40, -240], [0, -180], [10, -100]] },
  { name: 'Новогодняя ночь', about: 'Быстрые дуги, шпилька и два объезда, 2 км. Ночь и фейерверки', theme: 'night', seed: 23,
    boosts: [0.05, 0.28, 0.5, 0.82], gates: [0.1, 0.18, 0.4, 0.6, 0.7, 0.9],
    forks: [{ from: [-60, 340], to: [-250, 165], via: [[-150, 290]] }, { from: [-350, -170], to: [-100, -250], via: [[-260, -230], [-180, -225]] }],
    pts: [[0, 0], [0, 140], [-10, 260], [-60, 340], [-150, 375], [-250, 365], [-320, 320], [-350, 250], [-320, 190], [-250, 165], [-215, 110], [-250, 50],
      [-330, 20], [-400, -30], [-410, -110], [-350, -170], [-270, -190], [-200, -160], [-150, -200], [-100, -250], [-30, -240], [10, -170], [0, -90]] },
  // Город: улицы по прямоугольникам, углы скругляются (cut = на каком расстоянии от угла начинается поворот).
  // Вдоль дороги отбойники: из города не вылетишь, только скользишь вдоль стены.
  { name: 'Новогодний город', about: 'Улицы, дома, ускорители и отбойники, 2,4 км. Ночь', theme: 'night', seed: 31, city: true, walls: true, cut: 50,
    boosts: [0.07, 0.3, 0.55, 0.8], gates: [0.12, 0.25, 0.42, 0.62, 0.75, 0.9],
    poly: [[0, -340], [0, 300], [-200, 300], [-200, 160], [-80, 160], [-80, 20], [-260, 20], [-260, -120], [-400, -120], [-400, -340], [-250, -340], [-250, -170], [-130, -170], [-130, -340]] },
];
let TRACK_ID = 0;
{
  const m = location.hash.match(/track=(\d+)/);
  let v = m ? +m[1] : NaN;
  if (!(v >= 0 && v < TRACKS.length)) { try { const t = localStorage.getItem('track'); v = t === null ? NaN : +t; } catch {} }
  TRACK_ID = v >= 0 && v < TRACKS.length ? Math.floor(v) : 0;
}
const TRACK = TRACKS[TRACK_ID];
// skyDir: [высота солнца°, азимут°]; moon: свет луны ночью; bulbs: яркость гирлянд
const THEMES = {
  day: { skyDir: [14, 215], turb: 6, ray: 1.6, mie: 0.004, mieG: 0.85, fog: 0xc4d2df, fogNear: 30, fogFar: 650, expo: 0.85,
    hemi: [0xdde8f5, 0x9aa8b5, 0.6], sun: [0xffe2c0, 2.6], env: 0.7, night: false, bulbs: 0.8 },
  dusk: { skyDir: [3, 235], turb: 9, ray: 2.4, mie: 0.012, mieG: 0.92, fog: 0xe3b399, fogNear: 25, fogFar: 560, expo: 0.8,
    hemi: [0xffcfb0, 0x6f7391, 0.55], sun: [0xff9a5a, 2.3], env: 0.45, night: false, bulbs: 1.1 },
  night: { skyDir: [-14, 215], moon: [38, 150], turb: 2, ray: 0.3, mie: 0.002, mieG: 0.8, fog: 0x0b1432, fogNear: 12, fogFar: 430, expo: 1.0,
    hemi: [0x7189d0, 0x1d2848, 0.7], sun: [0x9db8ff, 1.15], env: 0.3, night: true, bulbs: 1.5 },
};
const THEME = THEMES[TRACK.theme];
const dirFrom = (elev, az) => new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elev), THREE.MathUtils.degToRad(az));

// ================= Сцена =================
// Качество: low (слабый ноутбук), mid, high. Влияет только на картинку, не на физику.
let QUALITY = 'high';
try { QUALITY = localStorage.getItem('quality') || 'high'; } catch {}
const Q = { low: { ratio: 1, shadow: 1024, bloom: false, flakes: 1500 },
  mid: { ratio: 1.5, shadow: 2048, bloom: true, flakes: 4000 },
  high: { ratio: 2, shadow: 4096, bloom: true, flakes: 8000 } }[QUALITY] || { ratio: 2, shadow: 4096, bloom: true, flakes: 8000 };

const renderer = new THREE.WebGLRenderer({ antialias: !Q.bloom, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.ratio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = THEME.expo;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(THEME.fog, THEME.fogNear, THEME.fogFar);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 3000);

// Небо с низким зимним солнцем; из него же строится отражение для блестящих поверхностей
const sky = new Sky(); sky.scale.setScalar(2500);
const skyDir = dirFrom(...THEME.skyDir);
const sunDir = THEME.moon ? dirFrom(...THEME.moon) : skyDir;   // свет и тени: солнце или луна
Object.assign(sky.material.uniforms, {});
sky.material.uniforms.turbidity.value = THEME.turb;
sky.material.uniforms.rayleigh.value = THEME.ray;
sky.material.uniforms.mieCoefficient.value = THEME.mie;
sky.material.uniforms.mieDirectionalG.value = THEME.mieG;
sky.material.uniforms.sunPosition.value.copy(skyDir);
const skyRoot = new THREE.Group(); skyRoot.add(sky); scene.add(skyRoot);   // небо едет за игроком: трассы большие
{
  const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene();
  envScene.add(sky.clone());
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = THEME.env;
}

scene.add(new THREE.HemisphereLight(...THEME.hemi));
const sun = new THREE.DirectionalLight(...THEME.sun);
sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow);
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 300 });
scene.add(sun, sun.target);

// Постобработка: лёгкое свечение фар и бликов
let composer = null;
if (Q.bloom) {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.25, 0.5, 0.92));
  composer.addPass(new OutputPass());
}
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); }
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
const texLoader = new THREE.TextureLoader();
function tex(name, repeat, color = false) {
  const t = texLoader.load('tex/' + name);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ================= Трасса =================
function trackControl(t) {
  if (!t.poly) { const k = t.scale || 1; return t.pts.map(([x, z]) => [x * k, z * k]); }
  const P = t.poly, n = P.length, out = [[0, 0]];            // (0, 0) лежит на первой улице, едем вперёд по +z
  const dir = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return [dx / l, dz / l]; };
  for (let i = 1; i <= n; i++) {
    const V = P[i % n], di = dir(P[i - 1], V), dout = dir(V, P[(i + 1) % n]);
    out.push([V[0] - di[0] * t.cut, V[1] - di[1] * t.cut], [V[0] + dout[0] * t.cut, V[1] + dout[1] * t.cut]);
  }
  return out;
}
const curve = new THREE.CatmullRomCurve3(trackControl(TRACK).map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
const N = clamp(Math.round(curve.getLength() / 1.25), 1500, 3600);   // точка примерно каждые 1,25 м
const pts = curve.getSpacedPoints(N).slice(0, N);
const trackLength = curve.getLength();
const dirs = pts.map((p, i) => pts[(i + 1) % N].clone().sub(pts[(i + N - 1) % N]).normalize());
const rights = dirs.map(d => new THREE.Vector3(-d.z, 0, d.x));
// Развилки: объездные дороги. Их точки дописаны в pts/dirs/rights после основных N точек, MAPI[i] = номер соответствующей
// точки основной трассы (для прогресса круга и мини-карты), forkSegs = где лежит каждая объездная дорога.
const MAPI = Array.from({ length: N }, (_, i) => i);
const forkSegs = [];
for (const f of TRACK.forks || []) {
  const near = ([x, z]) => { let b = 0, d = 1e18; for (let i = 0; i < N; i++) { const q = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2; if (q < d) { d = q; b = i; } } return b; };
  const i0 = near(f.from), i1 = near(f.to), K = 24;
  if (!(i0 > K && i1 > i0 + 40 && i1 < N - K)) continue;
  const c = [pts[i0 - K], pts[i0], ...f.via.map(([x, z]) => new THREE.Vector3(x, 0, z)), pts[i1], pts[i1 + K]];
  const cur = new THREE.CatmullRomCurve3(c, false, 'centripetal'), nc = c.length - 1, raw = [];
  for (let k = 0; k <= 800; k++) raw.push(cur.getPoint((1 + (nc - 2) * k / 800) / nc));      // только участок между съездом и слиянием
  const out = [raw[0]]; let acc = 0;
  for (let k = 1; k < raw.length; k++) { acc += raw[k].distanceTo(raw[k - 1]); if (acc >= 1.25) { out.push(raw[k]); acc = 0; } }
  const st = pts.length, n = out.length;
  out.forEach((p, k) => {
    pts.push(p);
    const d = out[Math.min(n - 1, k + 1)].clone().sub(out[Math.max(0, k - 1)]).normalize();
    dirs.push(d); rights.push(new THREE.Vector3(-d.z, 0, d.x));
    MAPI.push(Math.round(i0 + (i1 - i0) * k / (n - 1)));
  });
  forkSegs.push({ s: st, n, i0, i1 });
}

// Лента вдоль трассы между смещениями a и b (dash: пунктир)
function ribbon(a, b, y, material, dash = false, seg = null, trim = 0) {
  const v = [], uv = [], idx = [], s0 = seg ? seg.s : 0, n = seg ? seg.n : N;   // seg: объездная дорога (не замкнута)
  let along = 0;
  for (let i = 0; i < n; i++) {
    const q = s0 + i;
    if (i) along += pts[q].distanceTo(pts[q - 1]);
    for (const [k, o] of [[0, a], [1, b]]) { v.push(pts[q].x + rights[q].x * o, y, pts[q].z + rights[q].z * o); uv.push(k * (b - a) / 6, along / 6); }
  }
  for (let i = 0; i < (seg ? n - 1 : n); i++) {
    if (dash && i % 6 > 2) continue;
    if (seg && (i < trim || i >= n - 1 - trim)) continue;
    const j = (i + 1) % n;
    idx.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  material.side = THREE.DoubleSide;
  const m = new THREE.Mesh(g, material);
  m.receiveShadow = true; scene.add(m);
}
const asphalt = mat(0xd4dae0, {
  map: tex('asphalt_02_diff_1k.jpg', 1, true), normalMap: tex('asphalt_02_nor_gl_1k.jpg', 1),
  roughnessMap: tex('asphalt_02_arm_1k.jpg', 1), aoMap: tex('asphalt_02_arm_1k.jpg', 1), roughness: 1,
  polygonOffset: true, polygonOffsetFactor: -1,
});
const paintLine = mat(0xf4f6f8, { roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2 });
ribbon(-ROAD, ROAD, 0.03, asphalt);
ribbon(-ROAD - 1.2, -ROAD, 0.025, mat(0xdfe6ec, { roughness: 0.9 })); // укатанный снег по краям
ribbon(ROAD, ROAD + 1.2, 0.025, mat(0xdfe6ec, { roughness: 0.9 }));
ribbon(-ROAD + 0.3, -ROAD + 0.5, 0.05, paintLine);
ribbon(ROAD - 0.5, ROAD - 0.3, 0.05, paintLine);
ribbon(-0.09, 0.09, 0.05, paintLine, true);
ribbon(-ROAD / 2 - 0.08, -ROAD / 2 + 0.08, 0.05, paintLine, true); // полосы движения
ribbon(ROAD / 2 - 0.08, ROAD / 2 + 0.08, 0.05, paintLine, true);
for (const sg of forkSegs) {                    // объездные дороги: асфальт чуть выше основной, чтобы закрыть её разметку у съезда
  ribbon(-ROAD, ROAD, 0.056, asphalt, false, sg);
  ribbon(-ROAD - 1.2, -ROAD, 0.052, mat(0xdfe6ec, { roughness: 0.9 }), false, sg);
  ribbon(ROAD, ROAD + 1.2, 0.052, mat(0xdfe6ec, { roughness: 0.9 }), false, sg);
  ribbon(-ROAD + 0.3, -ROAD + 0.5, 0.07, paintLine, false, sg, 16);
  ribbon(ROAD - 0.5, ROAD - 0.3, 0.07, paintLine, false, sg, 16);
  ribbon(-0.09, 0.09, 0.07, paintLine, true, sg, 8);
}

// Линия старта
for (let i = 0; i < 2 * ROAD; i++) for (let j = 0; j < 2; j++) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat((i + j) % 2 ? 0x1d2a33 : 0xffffff));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
  m.position.set(-ROAD + 0.5 + i, 0.07, j); scene.add(m);
}

// Поиск ближайшей точки трассы. Точки лежат в сетке 40 м: рядом с дорогой ищем только в соседних клетках,
// далеко от неё (редко) перебираем все. nearestNear для рельефа и леса: дальше ~120 м возвращает i = -1.
const GC = 40, grid = new Map();
const gkey = (cx, cz) => cx * 4099 + cz;
pts.forEach((q, i) => { const k = gkey(Math.floor(q.x / GC), Math.floor(q.z / GC)); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
function nearestNear(x, z) {
  const cx = Math.floor(x / GC), cz = Math.floor(z / GC);
  let best = -1, d = Infinity;
  for (let r = 0; r <= 3; r++) {
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const list = grid.get(gkey(cx + dx, cz + dz)); if (!list) continue;
      for (const i of list) { const q = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2; if (q < d) { d = q; best = i; } }
    }
    if (best >= 0 && Math.sqrt(d) <= r * GC) return { i: best, dist: Math.sqrt(d) };   // точно ближайшая
  }
  return { i: -1, dist: 1e9 };
}
function nearest(x, z) {
  const r = nearestNear(x, z);
  if (r.i >= 0) return r;
  let best = 0, d = Infinity;
  for (let i = 0; i < N; i++) {
    const q = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2;
    if (q < d) { d = q; best = i; }
  }
  return { i: best, dist: Math.sqrt(d) };
}

// ================= Рельеф =================
// У трассы ровно, дальше холмы, ещё дальше горы. Физика остаётся плоской: машина только поднимается по высоте.
const BOX = (() => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const q of pts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
  return { x0, x1, z0, z1 }; })();
const CENTER = { x: (BOX.x0 + BOX.x1) / 2, z: (BOX.z0 + BOX.z1) / 2 };
function hills(x, z) {
  return Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017 + 0.4) * 1.0
    + Math.sin(x * 0.047 - z * 0.033 + 2.1) * 0.5
    + Math.sin(x * 0.009 + z * 0.012 + 4.0) * 1.6
    + Math.sin(x * 0.11 + z * 0.07) * 0.12;
}
const FAR_R = Math.max(420, Math.max(...pts.map(q => Math.hypot(q.x - CENTER.x, q.z - CENTER.z))) + 170);   // холмы и горы начинаются за трассой
function groundH(x, z, dist) {
  if (TRACK.city) return 0;                          // в городе земля ровная
  const flat = clamp((dist - ROAD - 6) / 30, 0, 1);  // плавно от края дороги
  const far = Math.max(0, Math.hypot(x - CENTER.x, z - CENTER.z) - FAR_R);
  return flat * flat * (hills(x, z) * (2.2 + far * 0.1) + far * far * 0.0009);
}
function heightAt(x, z) { return groundH(x, z, nearestNear(x, z).dist); }

{
  const SIZE = Math.max(2400, 2 * FAR_R + 1500), SEG = Math.min(400, Math.round(SIZE / 10));
  const g = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + CENTER.x, z = p.getZ(i) + CENTER.z;
    p.setXYZ(i, x, groundH(x, z, nearestNear(x, z).dist) - 0.02, z);
  }
  g.computeVertexNormals();
  const snowMat = mat(0xf4f7fb, {
    roughness: 1, normalMap: tex('snow_02_nor_gl_1k.jpg', SIZE / 9), normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: tex('snow_02_arm_1k.jpg', SIZE / 9),
  });
  const ground = new THREE.Mesh(g, snowMat);
  ground.receiveShadow = true; scene.add(ground);
}

// Одинаковые «случайные» числа у всех игроков, чтобы лес совпадал
let seed = TRACK.seed;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// ================= Лес и вешки =================
// Ближний лес (до 75 м) как раньше, дальний — на холмах. Всё из seed, поэтому у всех игроков одинаково.
const trees = [];
const NEAR_TREES = Math.round(clamp(750 * curve.getLength() / 2100, 750, 1500));
for (let k = 0; !TRACK.city && k < 20000 && trees.length < NEAR_TREES; k++) {
  const x = BOX.x0 - 80 + rnd() * (BOX.x1 - BOX.x0 + 160), z = BOX.z0 - 80 + rnd() * (BOX.z1 - BOX.z0 + 160), d = nearestNear(x, z).dist;
  if (d > ROAD + 5 && d < 75) trees.push({ x, z, s: 0.8 + rnd() * 0.9, r: rnd() * 6, d });
}
for (let k = 0; !TRACK.city && k < 14000 && trees.length < NEAR_TREES + 2450; k++) {
  const x = CENTER.x - FAR_R + rnd() * 2 * FAR_R, z = CENTER.z - FAR_R + rnd() * 2 * FAR_R, d = nearestNear(x, z).dist;
  if (d >= 75 && Math.hypot(x - CENTER.x, z - CENTER.z) < FAR_R + 10) trees.push({ x, z, s: 0.9 + rnd() * 1.1, r: rnd() * 6, d });
}
for (const t of trees) t.y = groundH(t.x, t.z, t.d);

const ptAt = (i, off, y = 0) => { const k = ((i % N) + N) % N; return new THREE.Vector3(pts[k].x + rights[k].x * off, y, pts[k].z + rights[k].z * off); };
const rndPick = arr => arr[Math.floor(rnd() * arr.length)];
// Ёлки-великаны у дороги (позиции считаются до посадки леса, чтобы рядом не росли обычные)
const giants = [];
for (const [frac, side] of TRACK.city ? [] : [[0.07, -1], [0.45, 1], [0.78, -1]]) {
  const i = Math.floor(frac * N), q = ptAt(i, side * (ROAD + 17));
  for (let k = trees.length - 1; k >= 0; k--) if (Math.hypot(trees[k].x - q.x, trees[k].z - q.z) < 10) trees.splice(k, 1);
  giants.push({ x: q.x, z: q.z, s: 2.4, r: rnd() * 6, d: ROAD + 17, y: groundH(q.x, q.z, ROAD + 17), cr: 3 });
}

// Ель: ствол и ярусы веток, сверху на ветках снег. Три варианта формы.
function pine(variant) {
  let s = 99 + variant * 31;
  const rr = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const parts = [];
  const color = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c(i, a); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); };
  const trunk = new THREE.CylinderGeometry(0.16, 0.28, 2.2, 7).toNonIndexed().translate(0, 1.1, 0);
  color(trunk, (i, a) => a.set([0.24, 0.17, 0.13], i * 3));
  parts.push(trunk);
  const layers = 5 + variant, green = new THREE.Color(), snow = new THREE.Color(0.93, 0.96, 1.0);
  for (let k = 0; k < layers; k++) {
    const f = k / layers, r = 2.5 * (1 - f * 0.82) * (0.9 + rr() * 0.2), h = 2.3 - f * 0.6, y = 1.4 + k * (6.5 / layers);
    const g0 = new THREE.ConeGeometry(r, h, 9, 2);
    const p0 = g0.attributes.position, seedK = rr() * 100;
    // Неровные края веток. Сдвиг зависит только от координат точки, поэтому щелей не появляется
    const hash = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233 + seedK) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < p0.count; i++) {
      const px = p0.getX(i), py = p0.getY(i), pz = p0.getZ(i);
      if (py < h / 2 - 0.01) { const ang = Math.atan2(pz, px), j = 1 + (hash(Math.round(ang * 100), py) - 0.5) * 0.3; p0.setXYZ(i, px * j, py - hash(py, Math.round(ang * 100)) * 0.3, pz * j); }
    }
    const g = g0.toNonIndexed(); g0.dispose();
    const p = g.attributes.position;
    g.translate(0, y + h / 2, 0);
    green.setHSL(0.37 + rr() * 0.05, 0.45, 0.075 + rr() * 0.035);
    const tint = green.clone().multiplyScalar(0.7);
    const n3 = p.count, ca = new Float32Array(n3 * 3);
    for (let t = 0; t < n3; t += 3) {                  // цвет на целый треугольник
      const top = ((p.getY(t) + p.getY(t + 1) + p.getY(t + 2)) / 3 - y) / h; // 0 низ яруса, 1 верх
      const c = top > 0.42 + rr() * 0.25 ? snow : rr() < 0.5 ? green : tint;
      for (let q = 0; q < 3; q++) ca.set([c.r, c.g, c.b], (t + q) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    parts.push(g);
  }
  // Склеиваем части в одну геометрию
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; g.dispose(); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}
const tmp = new THREE.Object3D();
const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
for (let v = 0; v < 3; v++) {
  const mine = trees.filter((t, i) => i % 3 === v);
  const m = new THREE.InstancedMesh(pine(v), treeMat, mine.length);
  mine.forEach((t, i) => {
    tmp.position.set(t.x, t.y - 0.1, t.z); tmp.rotation.set(0, t.r, 0); tmp.scale.setScalar(t.s); tmp.updateMatrix();
    m.setMatrixAt(i, tmp.matrix);
  });
  m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
}

const poles = [];
for (let i = 0; i < N; i += 14) for (const s of [-1, 1]) poles.push(pts[i].clone().addScaledVector(rights[i], s * (ROAD + 1)));
for (const [h, y, c] of [[1.1, 0.55, 0xd9503f], [0.22, 0.8, 0xffffff]]) {
  const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(c === 0xffffff ? 0.075 : 0.06, 0.07, h, 6), mat(c, { roughness: 0.5 }), poles.length);
  poles.forEach((p, i) => { tmp.position.set(p.x, y, p.z); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); });
  m.castShadow = true; m.frustumCulled = false; scene.add(m);
}

// ================= Новогоднее оформление =================
// Всё из seed трассы, поэтому у всех игроков одинаковое: гирлянды вдоль дороги, арка на старте, наряженные ёлки,
// снеговики и подарки (с ними можно столкнуться, как с деревьями), ночью ещё звёзды, луна и фейерверки.
function mergeGeo(list) {                                // [{ g, color }] -> одна геометрия с цветами вершин
  const gs = list.map(({ g, color }) => ({ g: g.index ? g.toNonIndexed() : g, c: new THREE.Color(color) }));
  let n = 0; for (const { g } of gs) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const { g, c } of gs) {
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    for (let i = 0; i < g.attributes.position.count; i++) col.set([c.r, c.g, c.b], (o + i) * 3);
    o += g.attributes.position.count; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
const BULB_COLORS = [0xff3b3b, 0xffd24a, 0x4ac8ff, 0x57e07a];
const bulbMats = BULB_COLORS.map(c => new THREE.MeshBasicMaterial({ color: c }));
const bulbBase = BULB_COLORS.map(c => new THREE.Color(c));

// Гирлянды: тонкие стойки каждые ~30 м по обе стороны, между ними провисают провод с лампочками
{
  const M = Math.floor(N / 28), post = [], bulbs = [[], [], [], []], wire = [];
  for (const side of [-1, 1]) {
    const off = side * (ROAD + 2.2);
    for (let j = 0; j < M; j++) {
      const a = Math.round(j * N / M), b = Math.round((j + 1) * N / M), len = b - a;
      post.push(ptAt(a, off));
      for (let k = a; k < b; k += 2) {
        const t0 = (k - a) / len, t1 = Math.min(1, (k + 2 - a) / len), p0 = ptAt(k, off), p1 = ptAt(Math.min(k + 2, b), off);
        const y0 = 3.1 - 0.8 * Math.sin(Math.PI * t0), y1 = 3.1 - 0.8 * Math.sin(Math.PI * t1);
        bulbs[(j + (k - a) / 2) % 4].push([p0.x, y0 - 0.14, p0.z]);
        wire.push(p0.x, y0, p0.z, p1.x, y1, p1.z);
      }
    }
  }
  const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.1, 3.1, 6).translate(0, 1.55, 0), mat(0x3a4650, { roughness: 0.6 }), post.length);
  post.forEach((q, i) => { tmp.position.copy(q); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); pm.setMatrixAt(i, tmp.matrix); });
  pm.castShadow = true; pm.frustumCulled = false; scene.add(pm);
  const bg = new THREE.IcosahedronGeometry(0.17, 1);
  bulbs.forEach((list, c) => {
    const m = new THREE.InstancedMesh(bg, bulbMats[c], list.length);
    list.forEach((q, i) => { tmp.position.set(...q); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); });
    m.frustumCulled = false; scene.add(m);
  });
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  const wl = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x1b242b })); wl.frustumCulled = false; scene.add(wl);
}

// Арка над стартом с надписью (с обеих сторон читается правильно)
{
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 192;
  const c = cv.getContext('2d'), gr = c.createLinearGradient(0, 0, 1024, 0);
  gr.addColorStop(0, '#9c1f2b'); gr.addColorStop(0.5, '#c8323f'); gr.addColorStop(1, '#9c1f2b');
  c.fillStyle = gr; c.fillRect(0, 0, 1024, 192);
  c.strokeStyle = '#f5d36b'; c.lineWidth = 8; c.strokeRect(10, 10, 1004, 172);
  c.fillStyle = '#fff6d9'; c.font = 'bold 92px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('С НОВЫМ ' + (new Date().getFullYear() + (new Date().getMonth() > 5 ? 1 : 0)) + '!', 512, 100);
  const banner = new THREE.CanvasTexture(cv); banner.colorSpace = THREE.SRGBColorSpace; banner.anisotropy = 4;
  const bm = new THREE.MeshBasicMaterial({ map: banner, side: THREE.FrontSide });
  const W = 2 * (ROAD + 2.4), arch = mat(0xe8edf1, { roughness: 0.5 });
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 8, 10), arch); post.position.set(sx * (ROAD + 2.4), 4, 16.4); post.castShadow = true; scene.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(W + 1.2, 1.1, 1.1), arch); beam.position.set(0, 8.1, 16.4); beam.castShadow = true; scene.add(beam);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(W - 1, 3), bm); front.position.set(0, 6.2, 15.8); front.rotation.y = Math.PI; scene.add(front);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W - 1, 3), bm); back.position.set(0, 6.2, 17.0); scene.add(back);
  const am = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 1), bulbMats[1], 36);
  for (let i = 0; i < 36; i++) { tmp.position.set(-W / 2 + 0.3 + (W - 0.6) * i / 35, 8.8, 16.4); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); am.setMatrixAt(i, tmp.matrix); }
  am.frustumCulled = false; scene.add(am);
}

// Наряженные ёлки: шары на ближних деревьях, ёлки-великаны со звездой у дороги
const ORN = [0xff3b3b, 0xffd24a, 0x4ac8ff, 0xb46bff, 0xffffff, 0xff8fd0];
{
  const near = trees.filter(t => t.d < 45 && !t.deco && rnd() < 0.45);
  const items = [];
  for (const t of near) for (let k = 0; k < 7; k++) {
    const y = 1.9 + rnd() * 4.6, r = 2.3 * (1 - (y - 1.4) / 6.8) * t.s * 0.82, a = rnd() * 6.283;
    items.push([t.x + Math.cos(a) * r, t.y + y * t.s, t.z + Math.sin(a) * r, 0.13 * t.s]);
  }
  for (const g of giants) for (let k = 0; k < 90; k++) {
    const y = 1.9 + rnd() * 4.8, r = 2.3 * (1 - (y - 1.4) / 6.8) * g.s * 0.84, a = rnd() * 6.283;
    items.push([g.x + Math.cos(a) * r, g.y + y * g.s, g.z + Math.sin(a) * r, 0.2 * g.s]);
  }
  const om = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial(), items.length);
  items.forEach(([x, y, z, r], i) => { tmp.position.set(x, y, z); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(r); tmp.updateMatrix(); om.setMatrixAt(i, tmp.matrix); om.setColorAt(i, new THREE.Color(rndPick(ORN))); });
  om.frustumCulled = false; scene.add(om);
  const star = new THREE.OctahedronGeometry(0.55, 0).scale(1, 1.6, 1);
  for (const g of giants) { const m = new THREE.Mesh(star, new THREE.MeshBasicMaterial({ color: 0xffe27a })); m.position.set(g.x, g.y + 7.9 * g.s * 0.97, g.z); m.scale.setScalar(g.s * 0.8); scene.add(m); }
}
// Деревья-великаны рисуются так же, как обычные
for (const g of giants) trees.push(g);
for (let v = 0; v < 1; v++) {
  const m = new THREE.InstancedMesh(pine(2), treeMat, giants.length);
  giants.forEach((t, i) => { tmp.position.set(t.x, t.y - 0.1, t.z); tmp.rotation.set(0, t.r, 0); tmp.scale.setScalar(t.s); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); });
  m.castShadow = true; m.frustumCulled = false; scene.add(m);
}
// Снеговики и подарки вдоль дороги
{
  const sm = mergeGeo([
    { g: new THREE.SphereGeometry(0.62, 10, 8).translate(0, 0.6, 0), color: 0xf4f8fc },
    { g: new THREE.SphereGeometry(0.45, 10, 8).translate(0, 1.45, 0), color: 0xf4f8fc },
    { g: new THREE.SphereGeometry(0.32, 10, 8).translate(0, 2.05, 0), color: 0xf4f8fc },
    { g: new THREE.ConeGeometry(0.07, 0.4, 6).rotateX(Math.PI / 2).translate(0, 2.05, 0.38), color: 0xff8a1f },
    { g: new THREE.TorusGeometry(0.34, 0.08, 6, 12).rotateX(Math.PI / 2).translate(0, 1.78, 0), color: 0xd9303b },
    { g: new THREE.SphereGeometry(0.04, 5, 4).translate(-0.12, 2.12, 0.28), color: 0x111111 },
    { g: new THREE.SphereGeometry(0.04, 5, 4).translate(0.12, 2.12, 0.28), color: 0x111111 },
  ]);
  const spots = [];
  const LEN = curve.getLength(), spread = TRACK.city ? 1.5 : 5;     // в городе предметы только на тротуаре
  for (let k = 0; k < Math.round(26 * LEN / 2100); k++) {
    const i = Math.floor(rnd() * N), side = rnd() < 0.5 ? -1 : 1, q = ptAt(i, side * (ROAD + 3.8 + rnd() * spread)), d = nearest(q.x, q.z).dist;
    if (d > ROAD + 3) spots.push({ x: q.x, z: q.z, y: groundH(q.x, q.z, d), r: Math.atan2(rights[i % N].x * -side, rights[i % N].z * -side) + (rnd() - 0.5) * 0.8 });
  }
  const snow = new THREE.InstancedMesh(sm, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), spots.length);
  spots.forEach((t, i) => { tmp.position.set(t.x, t.y, t.z); tmp.rotation.set(0, t.r, 0); tmp.scale.setScalar(1.15); tmp.updateMatrix(); snow.setMatrixAt(i, tmp.matrix); trees.push({ x: t.x, z: t.z, s: 1, r: 0, d: 0, y: t.y, cr: 0.95, deco: true }); });
  snow.castShadow = true; snow.frustumCulled = false; scene.add(snow);

  const gifts = [];
  for (let k = 0; k < Math.round(34 * LEN / 2100); k++) {
    const i = Math.floor(rnd() * N), side = rnd() < 0.5 ? -1 : 1, q = ptAt(i, side * (ROAD + 3.5 + rnd() * spread)), d = nearest(q.x, q.z).dist;
    if (d > ROAD + 2.5) gifts.push({ x: q.x, z: q.z, y: groundH(q.x, q.z, d), r: rnd() * 6, s: 0.8 + rnd() * 0.9, c: rndPick(ORN.slice(0, 4).concat([0xb46bff])) });
  }
  const box = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.5 }), gifts.length);
  const ribbon = new THREE.InstancedMesh(mergeGeo([
    { g: new THREE.BoxGeometry(1.04, 1.04, 0.16).translate(0, 0.5, 0), color: 0xf5d36b }, { g: new THREE.BoxGeometry(0.16, 1.04, 1.04).translate(0, 0.5, 0), color: 0xf5d36b },
  ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), gifts.length);
  gifts.forEach((t, i) => {
    tmp.position.set(t.x, t.y, t.z); tmp.rotation.set(0, t.r, 0); tmp.scale.setScalar(t.s); tmp.updateMatrix();
    box.setMatrixAt(i, tmp.matrix); ribbon.setMatrixAt(i, tmp.matrix); box.setColorAt(i, new THREE.Color(t.c));
    trees.push({ x: t.x, z: t.z, s: 1, r: 0, d: 0, y: t.y, cr: 0.5 + t.s * 0.45, deco: true });
  });
  for (const m of [box, ribbon]) { m.castShadow = true; m.frustumCulled = false; scene.add(m); }
}

// ================= Ускорители и ёлочные ворота =================
// Ускоритель: полоса со стрелками, наехал - рывок вперёд на секунду. Ворота: гирлянда над дорогой, только для красоты.
const pads = [];
{
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(8,40,70,.85)'; g.fillRect(0, 0, 128, 256);
  g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(5, 5, 118, 246);
  g.fillStyle = '#35e0ff';
  for (let k = 0; k < 3; k++) { const y = 200 - k * 66; g.beginPath(); g.moveTo(14, y); g.lineTo(64, y - 46); g.lineTo(114, y); g.lineTo(114, y + 22); g.lineTo(64, y - 24); g.lineTo(14, y + 22); g.fill(); }
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  const padMat = new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 });
  const geo = new THREE.PlaneGeometry(6.4, 12.8);
  (TRACK.boosts || []).forEach((fr, k) => {
    const i = Math.floor(fr * N) % N, off = [-3.2, 3.2, 0, -3.2][k % 4];
    if (forkSegs.some(f => Math.abs(i - f.i0) < 40 || Math.abs(i - f.i1) < 40)) return;
    const x = pts[i].x + rights[i].x * off, z = pts[i].z + rights[i].z * off;
    const m = new THREE.Mesh(geo, padMat); m.rotation.set(Math.PI / 2, Math.atan2(dirs[i].x, dirs[i].z), 0, 'YXZ');
    m.position.set(x, 0.1, z); m.renderOrder = 2; scene.add(m);
    pads.push({ x, z, dx: dirs[i].x, dz: dirs[i].z });
  });
  const gl = (TRACK.gates || []).map(fr => Math.floor(fr * N) % N)
    .filter(i => !forkSegs.some(f => Math.abs(i - f.i0) < 40 || Math.abs(i - f.i1) < 40));
  if (gl.length) {
    const W = ROAD + 3.4, NB = 15, cols = [0xff4455, 0xffd24a, 0x55e08a, 0x5ab8ff, 0xffffff];
    const post = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 7, 0.7), mat(0x7a2b2b, { roughness: 0.7 }), gl.length * 2);
    const beam = new THREE.InstancedMesh(new THREE.BoxGeometry(2 * W, 0.7, 0.7), mat(0x7a2b2b, { roughness: 0.7 }), gl.length);
    const bulb = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), gl.length * NB);
    gl.forEach((i, k) => {
      const ry = Math.atan2(-rights[i].z, rights[i].x);
      for (const [j, sg] of [[0, -1], [1, 1]]) {
        tmp.position.set(pts[i].x + rights[i].x * W * sg, 3.5, pts[i].z + rights[i].z * W * sg); tmp.rotation.set(0, ry, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); post.setMatrixAt(k * 2 + j, tmp.matrix);
      }
      tmp.position.set(pts[i].x, 7.1, pts[i].z); tmp.rotation.set(0, ry, 0); tmp.updateMatrix(); beam.setMatrixAt(k, tmp.matrix);
      for (let b = 0; b < NB; b++) {
        const o = -W + 0.8 + (2 * W - 1.6) * b / (NB - 1);
        tmp.position.set(pts[i].x + rights[i].x * o, 6.55, pts[i].z + rights[i].z * o); tmp.rotation.set(0, 0, 0); tmp.updateMatrix();
        bulb.setMatrixAt(k * NB + b, tmp.matrix); bulb.setColorAt(k * NB + b, new THREE.Color(cols[(b + k) % cols.length]));
      }
    });
    for (const m of [post, beam, bulb]) { m.castShadow = m !== bulb; m.frustumCulled = false; scene.add(m); }
  }
}

// ================= Отбойники и город =================
const WALL_IN = ROAD + 1.0, WALL_LIM = WALL_IN - 1.0;   // внутренняя грань отбойника; центр машины не заходит дальше WALL_LIM
if (TRACK.walls) {
  const v = [], col = [], idx = [], red = new THREE.Color(0xd9303b), white = new THREE.Color(0xf1f4f7);
  for (const side of [-1, 1]) {
    const base = v.length / 3;
    for (let i = 0; i < N; i++) {
      const c = Math.floor(i / 4) % 2 ? red : white;
      for (const [o, y] of [[WALL_IN, 0], [WALL_IN, 1.05], [WALL_IN + 0.7, 1.05], [WALL_IN + 0.7, 0]]) {
        v.push(pts[i].x + rights[i].x * o * side, y, pts[i].z + rights[i].z * o * side); col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      for (let k = 0; k < 3; k++) { const a = base + i * 4 + k, b = base + j * 4 + k; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const wall = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));
  wall.castShadow = wall.receiveShadow = true; wall.frustumCulled = false; scene.add(wall);
}
if (TRACK.city) {
  // Тротуары вдоль дороги
  const walk = mat(0xc4ccd3, { roughness: 0.95 });
  ribbon(WALL_IN + 0.7, ROAD + 6, 0.03, walk); ribbon(-ROAD - 6, -WALL_IN - 0.7, 0.03, walk);
  // Окна: одна плитка 16×14 м (4×4 окна), часть горит. Отдельная карта свечения, чтобы светились только окна.
  const mk = lit => { const c = document.createElement('canvas'); c.width = c.height = 256; return c; };
  const tex = mk(), glow = mk(), tc = tex.getContext('2d'), gc = glow.getContext('2d');
  tc.fillStyle = '#586470'; tc.fillRect(0, 0, 256, 256); gc.fillStyle = '#000'; gc.fillRect(0, 0, 256, 256);
  for (let ix = 0; ix < 4; ix++) for (let iy = 0; iy < 4; iy++) {
    const lit = rnd() < 0.5, c = rndPick(['#ffd88a', '#ffe9b8', '#fff3d6', '#9fd0ff']);
    tc.fillStyle = lit ? c : '#1b2430'; tc.fillRect(ix * 64 + 12, iy * 64 + 14, 40, 36);
    if (lit) { gc.fillStyle = c; gc.fillRect(ix * 64 + 12, iy * 64 + 14, 40, 36); }
  }
  const mkTex = c => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const facade = new THREE.MeshStandardMaterial({ map: mkTex(tex), emissiveMap: mkTex(glow), emissive: 0xffffff, emissiveIntensity: THEME.night ? 1.3 : 0.1, vertexColors: true, roughness: 0.85 });
  const P = [], N3 = [], UV = [], C = [], RP = [], RN = [];
  const lots = [];
  const M = 520;
  for (let x = BOX.x0 - M; x < BOX.x1 + M; x += 44) for (let z = BOX.z0 - M; z < BOX.z1 + M; z += 44) {
    if (rnd() < 0.1) continue;
    const w = 24 + rnd() * 16, d = 24 + rnd() * 16, cx = x + (rnd() - 0.5) * 8, cz = z + (rnd() - 0.5) * 8;
    let ok = true;
    for (const [ax, az] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]])
      if (nearestNear(cx + ax * w / 2, cz + az * d / 2).dist < ROAD + 8) { ok = false; break; }
    if (!ok) continue;
    const toC = Math.hypot(cx - CENTER.x, cz - CENTER.z), h = (14 + rnd() * rnd() * 70) * (1 + 0.8 * Math.exp(-toC * toC / 350000));
    lots.push({ cx, cz, w, d, h, tint: 0.65 + rnd() * 0.35, hue: rnd() });
  }
  for (const b of lots) {
    const c = new THREE.Color().setHSL(0.58 + b.hue * 0.12, 0.12, b.tint * 0.9);
    const quad = (p0, p1, nx, nz, uw) => {                // стена от p0 к p1 снизу вверх
      const [x0, z0] = p0, [x1, z1] = p1, u = uw / 16, vv = b.h / 14;
      const A = [x0, 0, z0, 0, 0], B = [x1, 0, z1, u, 0], C2 = [x1, b.h, z1, u, vv], D = [x0, b.h, z0, 0, vv];
      const vs = [A, C2, B, A, D, C2];
      for (const [x, y, z, uu, v2] of vs) { P.push(x, y, z); N3.push(nx, 0, nz); UV.push(uu, v2); C.push(c.r, c.g, c.b); }
    };
    const x0 = b.cx - b.w / 2, x1 = b.cx + b.w / 2, z0 = b.cz - b.d / 2, z1 = b.cz + b.d / 2;
    quad([x0, z0], [x1, z0], 0, -1, b.w); quad([x1, z0], [x1, z1], 1, 0, b.d); quad([x1, z1], [x0, z1], 0, 1, b.w); quad([x0, z1], [x0, z0], -1, 0, b.d);
    for (const [x, z] of [[x0, z0], [x1, z1], [x1, z0], [x0, z0], [x0, z1], [x1, z1]]) { RP.push(x, b.h + 0.01, z); RN.push(0, 1, 0); }
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(N3, 3));
  bg.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); bg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const bm = new THREE.Mesh(bg, facade); bm.castShadow = bm.receiveShadow = true; bm.frustumCulled = false; scene.add(bm);
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(RP, 3)); rg.setAttribute('normal', new THREE.Float32BufferAttribute(RN, 3));
  const rm = new THREE.Mesh(rg, mat(0xeef3f8, { roughness: 1 })); rm.receiveShadow = true; rm.frustumCulled = false; scene.add(rm);
}

// Ночное небо: звёзды, луна и фейерверки
const fireworks = (() => {
  if (!THEME.night) return { update() {} };
  const stars = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) { const a = rnd() * 6.283, e = Math.asin(0.04 + rnd() * 0.96), r = 2300; stars.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(stars, 3));
  const st = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, depthWrite: false }));
  st.frustumCulled = false; skyRoot.add(st);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(70, 24, 16), new THREE.MeshBasicMaterial({ color: 0xeef3ff, fog: false }));
  moon.position.copy(sunDir).multiplyScalar(2200); skyRoot.add(moon);

  const B = 9, P = 80, pos = new Float32Array(B * P * 3), col = new Float32Array(B * P * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pm = new THREE.Points(g, new THREE.PointsMaterial({ size: 4.5, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  pm.frustumCulled = false; scene.add(pm);
  const bursts = Array.from({ length: B }, () => ({ t0: -99, c: [0, 0, 0], v: new Float32Array(P * 3), rgb: [1, 1, 1] }));
  let nextAt = 0;
  return {
    update(now, cx, cz) {
      const t = now / 1000;
      if (t > nextAt) {                               // запускаем новый залп вместо угасшего
        nextAt = t + 0.5 + Math.random() * 0.8;
        const b = bursts.find(b => t - b.t0 > 3.4);
        if (b) {
          const a = Math.random() * 6.283, d = 130 + Math.random() * 160, sp = 26 + Math.random() * 20;
          b.t0 = t; b.c = [cx + Math.cos(a) * d, 70 + Math.random() * 70, cz + Math.sin(a) * d];
          b.rgb = rndPick([[1, 0.3, 0.3], [1, 0.85, 0.3], [0.4, 0.8, 1], [0.5, 1, 0.5], [0.8, 0.5, 1], [1, 1, 1]]);
          for (let k = 0; k < P; k++) {
            const u = Math.random() * 2 - 1, th = Math.random() * 6.283, w = Math.sqrt(1 - u * u), r = sp * (0.55 + Math.random() * 0.45);
            b.v.set([w * Math.cos(th) * r, u * r, w * Math.sin(th) * r], k * 3);
          }
        }
      }
      bursts.forEach((b, bi) => {
        const age = t - b.t0, live = age >= 0 && age < 3.4, f = live ? Math.pow(1 - age / 3.4, 1.4) : 0;
        for (let k = 0; k < P; k++) {
          const o = (bi * P + k) * 3;
          if (!live) { pos[o + 1] = -1e4; continue; }
          pos[o] = b.c[0] + b.v[k * 3] * age * (1 - age * 0.12); pos[o + 1] = b.c[1] + b.v[k * 3 + 1] * age * (1 - age * 0.12) - 4 * age * age; pos[o + 2] = b.c[2] + b.v[k * 3 + 2] * age * (1 - age * 0.12);
          col[o] = b.rgb[0] * f * 1.6; col[o + 1] = b.rgb[1] * f * 1.6; col[o + 2] = b.rgb[2] * f * 1.6;
        }
      });
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    },
  };
})();
// Мигание гирлянд; вызывается каждый кадр
function decorUpdate(now, cx, cz) {
  const t = now / 1000;
  skyRoot.position.set(cx, 0, cz);
  bulbMats.forEach((m, k) => m.color.copy(bulbBase[k]).multiplyScalar(THEME.bulbs * (0.5 + 0.5 * Math.sin(t * 2.6 + k * 1.7)) + 0.25));
  fireworks.update(now, cx, cz);
}

// ================= Падающий снег =================
// Снежинки живут в кубе вокруг камеры; движение считает видеокарта, процессор не тратится
const FLAKE_BOX = 70;
const flakes = (() => {
  const n = Q.flakes, p = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) p[i] = Math.random() * FLAKE_BOX;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, center: { value: new THREE.Vector3() }, box: { value: FLAKE_BOX }, scale: { value: innerHeight } },
    vertexShader: `uniform float time, box, scale; uniform vec3 center; varying float fade;
      void main() {
        vec3 p = position + vec3(sin(time * 0.5 + position.y) * 1.5 + time * 1.2, -time * 2.2, cos(time * 0.4 + position.x) * 1.5);
        p = mod(p - center + box * 0.5, box) + center - box * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = scale * 0.045 / -mv.z;
        fade = smoothstep(box * 0.5, box * 0.2, length(p - center));
      }`,
    fragmentShader: `varying float fade;
      void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(1.0, 1.0, 1.0, (1.0 - d * 2.0) * 0.85 * fade); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
  return m;
})();

// ================= Машины =================
const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b1118, metalness: 0.3, roughness: 0.04, clearcoat: 1, envMapIntensity: 1.6 });
const dark = mat(0x15181b, { roughness: 0.55, metalness: 0.2 });
const rubber = mat(0x141516, { roughness: 0.95 });
const rim = mat(0x2a2d31, { roughness: 0.3, metalness: 0.85 });
const chrome = mat(0xd8dde2, { roughness: 0.12, metalness: 1 });
const plateMat = mat(0xc9cbc4, { roughness: 0.7 });
const lamp = mat(0xffffff, { emissive: 0xf4f8ff, emissiveIntensity: 3.5 });

// Силуэт сбоку: x вдоль машины (+ перёд), y высота. Снизу вырезаны колёсные арки.
function sideShape(c, wz) {
  const L = c.len, s = c.shape, r = c.wheel, R = r + 0.07, f = d => L / 2 - d, y0 = 0.2;
  const p = [[L / 2 - 0.05, 0.3], [L / 2 + 0.02, 0.48], [L / 2 - 0.04, s.nose],
    [f(s.ws * 0.55), s.nose + (s.belt - s.nose) * 0.75], [f(s.ws), s.belt],
    [f(s.rw), s.belt + 0.02], [-L / 2 + 0.14, s.tail], [-L / 2, s.tail - 0.1], [-L / 2 - 0.02, 0.45], [-L / 2 + 0.06, 0.3]];
  for (const xc of [-wz, wz]) {                       // днище и арки сзади наперёд
    p.push([xc - R, y0], [xc - R, r]);
    for (let a = Math.PI - 0.2; a > 0.15; a -= 0.25) p.push([xc + Math.cos(a) * R, r + Math.sin(a) * R]);
    p.push([xc + R, r], [xc + R, y0]);
  }
  return new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
}
// Выдавливаем силуэт на ширину машины со скруглёнными краями
function extrudeSide(shape, width, bevel, taperFrom = null, taperTo = 0, taper = 0) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel,
    bevelSize: bevel, bevelSegments: 4, curveSegments: 12 });
  g.translate(0, 0, -(width - 2 * bevel) / 2).rotateY(-Math.PI / 2);
  if (taperFrom !== null) {                          // стёкла сужаются кверху, как у настоящей машины
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = clamp((p.getY(i) - taperFrom) / (taperTo - taperFrom), 0, 1);
      p.setX(i, p.getX(i) * (1 - taper * t));
    }
  }
  g.computeVertexNormals();
  return g;
}

// Собирает машину вида c с цветом color. Используется и для своей, и для чужих машин.
function makeCar(c, color, real = false) {
  const group = new THREE.Group(), body = new THREE.Group(), wheels = [], wheelPos = [];
  group.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.4, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.55 });
  const tail = mat(0x7a120e, { emissive: 0xff2414, emissiveIntensity: 0.9 });
  const add = (geo, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; body.add(o); return o;
  };
  const box = (w, h, d, x, y, z, m, round = 0.015) => add(new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 2, h / 2, d / 2)), m, x, y, z);
  const L = c.len, hl = L / 2, s = c.shape, r = c.wheel, W = c.w, f = d => hl - d;
  const wz = Math.min(1.45, hl - r - 0.45);
  const E = 0.12, fz = hl + E, rz = -hl - E;          // скругление расширяет кузов на E: фары и фонари на его поверхности

  add(extrudeSide(sideShape(c, wz), W, 0.12), paint);                    // кузов
  // Стёкла: силуэт от лобового до заднего, чуть уже кузова
  const g = [[f(s.ws) + 0.05, s.belt - 0.06], [f(s.roofF), s.roof], [f(s.roofR), s.roof], [f(s.rw) - 0.02, s.belt - 0.04]];
  add(extrudeSide(new THREE.Shape(g.map(([x, y]) => new THREE.Vector2(x, y))), W - 0.14, 0.06, s.belt, s.roof, 0.2), glass);
  box((W - 0.14) * 0.8, 0.06, s.roofR - s.roofF, 0, s.roof + 0.06, hl - (s.roofF + s.roofR) / 2, paint, 0.03); // крыша
  for (const k of [-1, 1]) {
    // фары, фонари во всю угловую часть, зеркала, выхлоп
    box(0.46, 0.09, 0.14, k * (W / 2 - 0.32), s.nose - 0.02, fz - 0.07, lamp, 0.03).rotation.x = -0.35;
    box(0.7, 0.13, 0.06, k * (W / 2 - 0.4), s.tail - 0.08, rz - 0.01, tail, 0.03);
    box(0.06, 0.12, 0.35, k * (W / 2 + E - 0.02), s.tail - 0.08, rz + 0.17, tail, 0.03); // фонарь заходит на бок
    box(0.1, 0.09, 0.2, k * (W / 2 + 0.03), s.belt + E + 0.08, f(s.ws) - 0.2, paint, 0.03);
    const pipes = c.exhaust === 4 ? [-0.07, 0.07] : [0];
    for (const dx of pipes) {
      const pipe = add(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 14).rotateX(Math.PI / 2), chrome, k * (W / 2 - 0.38) + dx, 0.3, rz - 0.02);
      pipe.castShadow = false;
    }
  }
  box(0.5, 0.12, 0.03, 0, 0.58, rz - 0.02, plateMat, 0.01);                  // номер без надписей
  box(W - 0.5, 0.12, 0.05, 0, 0.42, fz, dark, 0.02);                     // решётка внизу бампера
  if (c.wing >= 1) {                                                              // большое антикрыло на стойках
    for (const k of [-1, 1]) box(0.05, 0.3, 0.14, k * (W / 2 - 0.45), s.tail + E + 0.13, -hl + 0.35, dark, 0.01);
    box(W - 0.05, 0.04, 0.32, 0, s.tail + E + 0.29, -hl + 0.33, dark, 0.02);
    for (const k of [-1, 1]) box(0.03, 0.16, 0.36, k * (W / 2 - 0.04), s.tail + E + 0.27, -hl + 0.33, dark, 0.01);
  } else if (c.wing > 0) box(W - 0.35, 0.04, 0.26, 0, s.tail + E + 0.03, -hl + 0.2, dark, 0.02); // утиный хвост
  else box(W - 0.45, 0.03, 0.08, 0, s.tail + E + 0.01, -hl + 0.1, paint, 0.015);    // губа на багажнике

  const tyre = new THREE.CylinderGeometry(r, r, 0.27, 24).rotateZ(Math.PI / 2);
  const disc = new THREE.CylinderGeometry(r * 0.68, r * 0.68, 0.28, 18).rotateZ(Math.PI / 2);
  const spoke = new THREE.BoxGeometry(0.29, r * 1.2, 0.05);
  const wx = W / 2 - 0.1;
  for (const [x, z] of [[-wx, wz], [wx, wz], [-wx, -wz], [wx, -wz]]) {
    const w = new THREE.Mesh(tyre, rubber); w.position.set(x, r, z); w.rotation.order = 'YXZ'; w.castShadow = true;
    w.add(new THREE.Mesh(disc, rim));
    for (let k = 0; k < 5; k++) { const sp = new THREE.Mesh(spoke, chrome); sp.rotation.x = k * Math.PI * 2 / 5; sp.scale.set(1.01, 1, 1); w.add(sp); }
    group.add(w); wheels.push(w); wheelPos.push([x, z]);
  }
  scene.add(group);
  const m = { group, body, wheels, wheelPos, tail, paint, r };
  attachLights(m, c, real);
  const spec = c.model && { ...c.model, len: c.len, carColor: c.color };  // c может быть CAR, который потом поменяется
  if (spec) loadModel(spec.url).then(src => { if (!m.dead) applyModel(m, spec, src, color); })
    .catch(e => console.warn('Модель не загрузилась, остаётся процедурная:', spec.url, e));
  return m;
}
function disposeCar(m) {
  m.dead = true;
  m.group.removeFromParent();
  m.group.traverse(o => {
    if (o.geometry && !o.userData.shared) o.geometry.dispose();
    if (o.userData.ownMat) o.material.dispose();
  });
  m.paint.dispose(); m.tail.dispose();
}

// GLB-модели машин. Каждый файл грузится один раз, машины получают копии (геометрия и текстуры общие).
const gltfLoader = new GLTFLoader(), modelCache = new Map();
function loadModel(url) {
  if (!modelCache.has(url)) modelCache.set(url, gltfLoader.loadAsync(url).then(g => g.scene));
  return modelCache.get(url);
}
// Ставит модель вместо процедурного кузова: длина по c.len, колёса на земле, перёд к +z.
// Колёса ищутся по именам узлов (wheel, tire, tyre, rim) и раскладываются по четырём углам;
// если нашлись все четыре, они крутятся и поворачиваются. Иначе колёса модели стоят на месте.
// Цвет игрока ставится на материалы с именем paint, body или carpaint.
function applyModel(m, spec, src, color) {
  const fit = src.clone(true), holder = new THREE.Group();
  fit.rotation.y = THREE.MathUtils.degToRad(spec.rotY || 0);
  holder.add(fit); holder.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(fit);
  const size = box.getSize(new THREE.Vector3());
  fit.scale.multiplyScalar(spec.len / Math.max(size.z, 1e-3));
  holder.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(fit);
  const ctr = box.getCenter(new THREE.Vector3());
  fit.position.sub(new THREE.Vector3(ctr.x, box.min.y, ctr.z));
  holder.updateMatrixWorld(true);
  const H = box.max.y - box.min.y;

  fit.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true; o.userData.shared = true;
    const mn = o.material?.name || '';
    if (/paint|body|carpaint/i.test(mn) || (spec.paint && mn.includes(spec.paint))) {   // model.paint: имя материала кузова; model.fixed: цвет не меняется по игроку
      o.material = o.material.clone(); o.material.color.setHex(spec.fixed ? spec.carColor : color); o.userData.ownMat = true;
      if (spec.fixed) { o.material.metalness = 0.85; o.material.roughness = 0.28; }
    }
  });

  // Колёса: верхние узлы с подходящим именем, низко над землёй, не руль в салоне
  const found = [];
  fit.traverse(o => {
    if (o === fit || !/wheel|tire|tyre|rim/i.test(o.name) || /steer/i.test(o.name)) return;
    for (let p = o.parent; p && p !== fit; p = p.parent) if (found.includes(p)) return;
    found.push(o);
  });
  const quad = [[], [], [], []];                     // порядок как у процедурных: перёд-лево, перёд-право, зад-лево, зад-право
  for (const o of found) {
    const b = new THREE.Box3().setFromObject(o), p = b.getCenter(new THREE.Vector3());
    if (b.isEmpty() || p.y > H * 0.4) continue;
    quad[(p.z > 0 ? 0 : 2) + (p.x < 0 ? 0 : 1)].push(o);
  }
  const wheels = [], wheelPos = [];
  let r = m.r;
  if (quad.every(q => q.length)) {
    quad.forEach(q => {
      const b = new THREE.Box3(); q.forEach(o => b.expandByObject(o));
      const p = b.getCenter(new THREE.Vector3()), pivot = new THREE.Group();
      pivot.position.copy(p); pivot.rotation.order = 'YXZ';
      holder.add(pivot); pivot.updateMatrixWorld(true);
      q.forEach(o => pivot.attach(o));
      wheels.push(pivot); wheelPos.push([p.x, p.z]);
      r = (b.max.y - b.min.y) / 2;
    });
  }

  m.body.children.forEach(o => { o.visible = false; });
  m.wheels.forEach(w => w.removeFromParent());
  m.body.add(fit);
  wheels.forEach(w => m.group.add(w));
  m.wheels = wheels; m.r = r;
  if (wheels.length) m.wheelPos = wheelPos;
  applyLamps(m, fit);
}
// Настоящие фары и фонари модели: по именам деталей находим стёкла, ставим свечение туда, а не по общим размерам
const HEAD_RE = /head.?(light|lamp)|light_f(\b|_)/i, TAIL_RE = /tail.?(light|lamp)|[LR]TL|rear.?(light|lamp)|light_b(\b|_)|brake.?light/i;
const LAMP_OK = /glass|lens|red|amber|reflector|MI_Light|textured|lights$/i, LAMP_BAD = /black|plastic|chrome|frame|bucket|caliper|badge|clear.*(tail|TL)/i;
function applyLamps(m, fit) {
  const L = m.lt; if (!L) return;
  m.group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(m.group.matrixWorld).invert(), mm = new THREE.Matrix4(), v = new THREE.Vector3();
  const scan = (re, isTail) => {
    const side = [0, 1].map(() => ({ b: new THREE.Box3(), sx: 0, sy: 0, n: 0 })), emit = [];
    fit.traverse(o => {
      if (!o.isMesh || !o.geometry.attributes.position) return;
      const nm = o.name + ' ' + (o.material?.name || '');
      if (!re.test(nm)) return;
      mm.multiplyMatrices(inv, o.matrixWorld);
      const pa = o.geometry.attributes.position, step = Math.max(1, (pa.count / 500) | 0);
      for (let i = 0; i < pa.count; i += step) { v.fromBufferAttribute(pa, i).applyMatrix4(mm); const sd = side[v.x < 0 ? 0 : 1]; sd.b.expandByPoint(v); sd.sx += v.x; sd.sy += v.y; sd.n++; }
      if (LAMP_OK.test(nm) && !LAMP_BAD.test(nm) && !(isTail && /clear/i.test(nm))) emit.push(o);
    });
    return { side, emit };
  };
  for (const [re, sprites, list, isTail] of [[HEAD_RE, L.heads, L.emit.head, false], [TAIL_RE, L.tails, L.emit.tail, true]]) {
    const { side, emit } = scan(re, isTail);
    if (side.every(sd => sd.n > 4)) {
      side.forEach((sd, i) => {
        const w = sd.b.max.x - sd.b.min.x;
        sprites[i].position.set(sd.sx / sd.n, sd.sy / sd.n, isTail ? sd.b.min.z - 0.03 : sd.b.max.z + 0.03);
        sprites[i].userData.size = clamp(w * 1.0, 0.22, 0.45);
      });
    }
    for (const o of emit) {
      const mt = o.material.clone(); o.material = mt; o.userData.ownMat = true;
      mt.emissive = new THREE.Color(isTail ? 0xff2418 : 0xffffff); if (mt.map) mt.emissiveMap = mt.map; mt.emissiveIntensity = 0; list.push(mt);
    }
  }
}
// ================= Свет, подсветка днища, дым из выхлопа =================
// Фары, фонари, подсветка и дым подогнаны под размеры и силуэт каждой машины (w, len, shape); для точной подгонки у машины
// можно задать lights: { hx, hy, hz (фары), tx, ty, tz (фонари), ex, ey, ez (выхлоп) }.
// Настройки (клавиши F, G, H или панель «Свет») хранятся в localStorage.
const LT = { head: 1, hcol: 0, under: 0, smoke: 1, music: 1, track: 0, vol: 0.3 };
try { Object.assign(LT, JSON.parse(localStorage.getItem('lights') || '{}')); } catch {}
const HCOL = [0xffffff, 0xffdfa6, 0xa9d0ff];
const UCOL = [0, 0x2f7fff, 0xff2a2a, 0x2aff6a, 0xb04bff, -1];   // -1 радуга
const radialTex = (stops) => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  stops.forEach(([p, a]) => gr.addColorStop(p, `rgba(255,255,255,${a})`));
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
};
const glowTex = radialTex([[0, 1], [0.25, 0.55], [0.6, 0.12], [1, 0]]);
const underTex = radialTex([[0, 0.85], [0.55, 0.5], [1, 0]]);
const tmpCol = new THREE.Color();
function attachLights(m, c, real) {
  const s = c.shape, W = c.w, hl = c.len / 2;
  const lp = { hx: W / 2 - 0.32, hy: s.nose - 0.02, hz: hl + 0.14, tx: W / 2 - 0.4, ty: s.tail - 0.08, tz: -hl - 0.14, ex: W / 2 - 0.38, ey: 0.3, ez: -hl - 0.12, ...c.lights };
  lp.pipes = c.exhaust === 4 ? [-lp.ex - 0.07, -lp.ex + 0.07, lp.ex - 0.07, lp.ex + 0.07] : [-lp.ex, lp.ex];
  const g = new THREE.Group(); m.group.add(g);
  const sprite = (x, y, z, color) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    sp.position.set(x, y, z); sp.userData.shared = true; sp.userData.ownMat = true; g.add(sp); return sp;
  };
  const heads = [-1, 1].map(k => sprite(k * lp.hx, lp.hy, lp.hz, 0xffffff));
  const tails = [-1, 1].map(k => sprite(k * lp.tx, lp.ty, lp.tz, 0xff2a1a));
  heads.forEach(h => { h.userData.size = 0.55; }); tails.forEach(t => { t.userData.size = 0.4; });
  const under = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.6, c.len * 1.25),
    new THREE.MeshBasicMaterial({ map: underTex, color: 0x2f7fff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  under.rotation.x = -Math.PI / 2; under.position.y = 0.07; under.visible = false; under.userData.ownMat = true; g.add(under);
  const lt = m.lt = { g, heads, tails, under, lp, spots: null, ulight: null, emit: { head: [], tail: [] } };
  if (real) {                                       // настоящий свет только у своей машины (дорогие для видеокарты)
    lt.spots = [-1, 1].map(k => {
      const sl = new THREE.SpotLight(0xffffff, 0, 60, 0.55, 0.6, 1.2); sl.position.set(k * lp.hx, lp.hy, lp.hz);
      sl.target.position.set(k * lp.hx * 0.5, -1, lp.hz + 30); g.add(sl, sl.target); return sl;
    });
    lt.ulight = new THREE.PointLight(0x2f7fff, 0, 9, 2); lt.ulight.position.set(0, 0.35, 0); g.add(lt.ulight);
  }
}
// head: 0 выкл, 1 ближний, 2 дальний; hcol: цвет; under: подсветка днища
function updLights(m, brake) {
  const L = m.lt; if (!L) return;
  const head = m.local ? LT.head : (TRACK.theme === 'day' ? 0 : 1), hi = head === 2;
  const hc = m.local ? LT.hcol : 0, un = m.local ? LT.under : 0;
  for (const h of L.heads) { h.visible = head > 0; h.material.color.setHex(HCOL[hc]); const k = h.userData.size * (hi ? 1.9 : 1.2); h.scale.set(k, k, 1); }
  const tOn = head > 0 || brake;
  for (const t of L.tails) { t.visible = tOn; const ts = t.userData.size * (brake ? 1.5 : 1); t.scale.set(ts, ts, 1); }
  for (const mt of L.emit.head) { mt.emissive.setHex(HCOL[hc]); mt.emissiveIntensity = head === 0 ? 0 : hi ? 2.6 : 1.7; }   // свои стёкла фар и фонарей из модели
  for (const mt of L.emit.tail) mt.emissiveIntensity = brake ? 3.2 : head > 0 ? 1.1 : 0.1;
  L.under.visible = un > 0;
  if (un > 0) { if (UCOL[un] < 0) tmpCol.setHSL((performance.now() / 4000) % 1, 1, 0.55); else tmpCol.setHex(UCOL[un]); L.under.material.color.copy(tmpCol); }
  if (L.spots) {
    for (const sp of L.spots) {
      sp.intensity = head === 0 ? 0 : hi ? 260 : 110; sp.angle = hi ? 0.38 : 0.55; sp.distance = hi ? 120 : 60;
      sp.color.setHex(HCOL[hc]); sp.target.position.y = hi ? 0.5 : -1.2; sp.target.position.z = L.lp.hz + (hi ? 45 : 28);
    }
    L.ulight.intensity = un > 0 ? 6 : 0; L.ulight.color.copy(tmpCol);
  }
}
// Дым из выхлопа: все частицы в одном Points, считает процессор (до 240 штук), рисует шейдер
const SMK = (() => {
  const n = 240, pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), sz = new Float32Array(n), al = new Float32Array(n);
  const age = new Float32Array(n).fill(9), life = new Float32Array(n).fill(1), a0 = new Float32Array(n), smax = new Float32Array(n);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('sz', new THREE.BufferAttribute(sz, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('al', new THREE.BufferAttribute(al, 1).setUsage(THREE.DynamicDrawUsage));
  const mat2 = new THREE.ShaderMaterial({
    uniforms: { scale: { value: innerHeight }, color: { value: new THREE.Color(THEME.fog).lerp(new THREE.Color(0xffffff), 0.3) } },
    vertexShader: `attribute float sz, al; uniform float scale; varying float vA;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = al; gl_PointSize = sz * scale * 0.5 / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = vA * smoothstep(1.0, 0.1, d); if (a < 0.003) discard; gl_FragColor = vec4(color, a); }`,
    transparent: true, depthWrite: false,
  });
  const pts2 = new THREE.Points(geo, mat2); pts2.frustumCulled = false; scene.add(pts2);
  let head = 0;
  return {
    uniforms: mat2.uniforms,
    emit(x, y, z, vx, vy, vz, size, alpha, lf) {
      const i = head; head = (head + 1) % n;
      pos.set([x, y, z], i * 3); vel.set([vx, vy, vz], i * 3); age[i] = 0; life[i] = lf; a0[i] = alpha; smax[i] = size;
    },
    update(dt) {
      for (let i = 0; i < n; i++) {
        if (age[i] >= life[i]) { al[i] = 0; sz[i] = 0; continue; }
        age[i] += dt; const t = age[i] / life[i], k = Math.max(0, 1 - 1.6 * dt);
        vel[i * 3] *= k; vel[i * 3 + 1] = vel[i * 3 + 1] * k + 0.35 * dt; vel[i * 3 + 2] *= k;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        sz[i] = smax[i] * (0.25 + 0.75 * Math.sqrt(t)); al[i] = t >= 1 ? 0 : a0[i] * Math.pow(1 - t, 1.3);
      }
      geo.attributes.position.needsUpdate = geo.attributes.sz.needsUpdate = geo.attributes.al.needsUpdate = true;
    },
  };
})();
// Чем выше обороты и газ, тем гуще и больше дым; на холостых только лёгкий пар
function emitSmoke(m, Sx, car, gas, dt) {
  if (!LT.smoke || !m.lt) return;
  const rn = clamp(Sx.rpm / (car.redline || 7500), 0, 1);
  const inten = clamp((rn - 0.28) / 0.72, 0, 1) * (0.3 + 0.7 * gas);
  m.smokeAcc = (m.smokeAcc || 0) + (6 + 25 * inten + 90 * inten * inten) * dt;
  const ch = Math.cos(Sx.h), sh = Math.sin(Sx.h), lp = m.lt.lp, r = Math.random;
  while (m.smokeAcc >= 1) {
    m.smokeAcc--;
    const lx = lp.pipes[(r() * lp.pipes.length) | 0], lz = lp.ez, back = 1.2 + 3 * inten;
    SMK.emit(Sx.x + lx * ch + lz * sh, m.group.position.y + lp.ey, Sx.z - lx * sh + lz * ch,
      -sh * back + Sx.vx * 0.4 + (r() - 0.5) * 0.6, 0.4 + r() * 0.5 + inten * 0.5, -ch * back + Sx.vz * 0.4 + (r() - 0.5) * 0.6,
      1.0 + 1.8 * inten + r() * 0.6, 0.06 + 0.26 * inten, 0.9 + r() * 0.6 + inten * 0.7);
  }
}
const LMAX = { head: 3, hcol: 3, under: 6, smoke: 2 };
// Музыка: записи оркестров ВВС США (общественное достояние) с Wikimedia Commons, лежат в папке music/. Играет по кругу, начинается после первого клика или клавиши.
const MUSIC = [{ url: 'music/jingle-bells.mp3' }, { url: 'music/merry-christmas.mp3' }, { url: 'music/joy-to-the-world.mp3' }, { url: 'music/carol-of-the-bells.mp3' }];
const bgm = new Audio(); let bgmSrc = -1;
function applyMusic() {
  bgm.volume = clamp(LT.vol, 0, 1);
  if (!LT.music) { bgm.pause(); return; }
  if (bgmSrc !== LT.track) { bgm.src = MUSIC[LT.track].url; bgmSrc = LT.track; }
  bgm.play().catch(() => {});
}
bgm.onended = () => { LT.track = (LT.track + 1) % MUSIC.length; saveLights(); lightUI(); applyMusic(); };
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, function once() { removeEventListener(ev, once, true); applyMusic(); }, true);
const lightUI = () => document.querySelectorAll('#lightPanel .seg').forEach(seg => seg.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', LT[seg.dataset.k] === i)));
document.querySelectorAll('#lightPanel .seg').forEach(seg => seg.dataset.o.split('|').forEach((name, i) => {
  const b = document.createElement('button'); b.textContent = name;
  b.onclick = () => { LT[seg.dataset.k] = i; saveLights(); lightUI(); applyMusic(); b.blur(); }; seg.appendChild(b);
}));
$('musicVol').value = LT.vol; $('musicVol').oninput = e => { LT.vol = +e.target.value; saveLights(); applyMusic(); }; $('musicVol').onchange = e => e.target.blur();
const cycleLight = k => { LT[k] = (LT[k] + 1) % LMAX[k]; saveLights(); lightUI(); };
$('lightBtn').onclick = e => { $('lightPanel').classList.toggle('open'); e.currentTarget.blur(); };
$('lightClose').onclick = e => { $('lightPanel').classList.remove('open'); e.currentTarget.blur(); };
const saveLights = () => { try { localStorage.setItem('lights', JSON.stringify(LT)); } catch {} };
lightUI();

// Поставить машину: позиция, направление, угол колёс, скорость (для вращения колёс), тормоз
function poseCar(m, x, z, h, steer, v, brake, dt) {
  m.group.position.set(x, heightAt(x, z), z); m.group.rotation.y = h;
  m.wheels.forEach((w, i) => { w.rotation.x += v * dt / m.r; if (i < 2) w.rotation.y = -steer; });
  m.tail.emissiveIntensity = brake ? 1.6 : 0.2;
  updLights(m, brake);
}

// Заезд по сети. phase: solo (один), lobby (в комнате, ждём старта), count (обратный отсчёт), race
const LAPS = 3;
const SLOT_COLORS = [0xd9482f, 0x2f7fc1, 0xf2b84b, 0x8e5cc4];
const race = { total: 1, phase: 'solo', round: 0, goAt: 0, go: 0, laps: 0, fin: null, slot: 0 };

const finOf = p => p.k === curK ? race.fin : p.fin;
const carLocked = () => race.phase === 'count' || (race.phase === 'race' && players.some(p => finOf(p) === null));
// Своя машина. Выбор: кнопки в углу экрана или клавиша C
// Несколько игроков на одном компьютере: эти переменные всегда относятся к «текущему» игроку (curK).
// Остальные хранятся в массиве players, подмена делается в withPlayer (см. ниже).
const players = [];
let curK = 0, pickK = 0;
let carIdx = 0, my = null, myColor = null;
try { carIdx = clamp(Math.floor(+localStorage.getItem('car')) || 0, 0, CARS.length - 1); } catch {}
function rebuildMine() {
  const color = race.phase === 'solo' ? CAR.color : SLOT_COLORS[race.slot];
  if (my && color === myColor && my.kind === carIdx) return;
  if (my) disposeCar(my);
  my = makeCar(CAR, color, curK === 0); my.kind = carIdx; myColor = color; my.local = true;
}
// Полоска: 40% у самой слабой машины, 100% у самой сильной, чтобы была видна разница
const statW = (c, k) => { const v = CARS.map(x => x[k]), lo = Math.min(...v), hi = Math.max(...v); return hi > lo ? 40 + 60 * (c[k] - lo) / (hi - lo) : 100; };
const STATS = [['Скорость', 'topSpeed'], ['Разгон', 'engine'], ['Тормоза', 'brake'], ['Дорога', 'gripRoad'], ['Снег', 'gripSnow']];
function selectCar(i) {
  if (carLocked()) return;                          // во время заезда машину не меняем
  carIdx = (i + CARS.length) % CARS.length;
  delete CAR.model; delete CAR.engineSound;          // необязательные поля: не тянуть от прошлой машины
  Object.assign(CAR, CARS[carIdx]);
  rebuildMine();
  try { localStorage.setItem('car' + (curK || ''), carIdx); } catch {}
  if (curK === pickK) document.querySelectorAll('.card').forEach((b, k) => b.classList.toggle('on', k === carIdx));
  if (curK === 0) $('carName').textContent = CAR.name;
}
// Экран выбора машины: открыт при входе, потом по кнопке или клавише C
const hex = c => '#' + c.toString(16).padStart(6, '0');
CARS.forEach((c, i) => {
  const b = document.createElement('button'); b.className = 'card';
  b.innerHTML = `<div class="sw" style="background:${hex(c.color)}"></div><b>${c.name}</b><small>${c.about}</small>` +
    STATS.map(([t, k]) => `<div class="row"><span>${t}</span><div class="m"><i style="width:${statW(c, k)}%;background:#8fc3e6"></i></div></div>`).join('');
  b.onclick = () => withPlayer(players[pickK], () => { if (carIdx === i) closePicker(); else selectCar(i); });
  $('cards').append(b);
});
let picking = false;
function openPicker(k = 0) {
  if (carLocked()) return;
  pickK = Math.max(0, Math.min(k, players.length - 1));
  picking = true; $('pick').style.display = ''; document.body.classList.add('picking');
  buildPickTabs();
}
function buildPickTabs() {
  const box = $('pickTabs'); box.innerHTML = '';
  if (players.length > 1) players.forEach(p => {
    const b = document.createElement('button'); b.className = p.k === pickK ? 'on' : '';
    b.textContent = `Игрок ${p.k + 1} (${keyset(p.k).label})`;
    b.onclick = () => { pickK = p.k; buildPickTabs(); withPlayer(p, () => document.querySelectorAll('.card').forEach((c, i) => c.classList.toggle('on', i === carIdx))); };
    box.append(b);
  });
}
function closePicker() {
  picking = false; $('pick').style.display = 'none'; document.body.classList.remove('picking');
  document.activeElement && document.activeElement.blur();
}
$('go').onclick = closePicker;
$('changeCar').onclick = () => { $('changeCar').blur(); openPicker(); };
selectCar(carIdx);
openPicker();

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
let lastMark = [null, null];
function updateMarks() {
  const sliding = Math.abs(S.vf) > 4 && S.slip > 0.12;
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
      tmp.position.set((x + p[0]) / 2, 0.065 + (S.off ? heightAt(x, z) : 0), (z + p[1]) / 2);
      tmp.rotation.set(0, Math.atan2(dx, dz), 0); tmp.scale.set(0.26, 1, d + 0.05); tmp.updateMatrix();
      marks.setMatrixAt(markI, tmp.matrix); marks.setColorAt(markI, S.off ? SNOW_MARK : ROAD_MARK);
      // Отправляем в видеокарту только новый отрезок, а не все 4000
      marks.instanceMatrix.addUpdateRange(markI * 16, 16); marks.instanceMatrix.needsUpdate = true;
      marks.instanceColor.addUpdateRange(markI * 3, 3); marks.instanceColor.needsUpdate = true;
      markI = (markI + 1) % MARKS;
    }
    lastMark[k] = [x, z];
  }
}

let S = { x: 0, z: 0, h: 0, vx: 0, vz: 0, yaw: 0, steer: 0, vf: 0, vl: 0, off: false, slip: 0, accel: 0, i: 0, drift: 0, gear: 1, rpm: 900, shiftT: 0, sinceShift: 1, boost: 0, padCd: 0 };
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
  if (picking) {                                    // экран выбора машины
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') withPlayer(players[pickK], () => selectCar(carIdx - 1));
    if (e.code === 'ArrowRight' || e.code === 'KeyD') withPlayer(players[pickK], () => selectCar(carIdx + 1));
    if (e.code === 'Enter' || e.code === 'Space') closePicker();
    return;
  }
  for (const p of players) if (e.code === keyset(p.k).reset) withPlayer(p, () => placeAt(nearest(S.x, S.z).i));
  if (e.code === 'KeyC') openPicker();
  if (e.code === 'Enter') hostStart();
  if (e.code === 'KeyM') { sound.toggle(); showSound(); }
  if (e.code === 'KeyV') toggleDrift();
  if (e.code === 'KeyF') cycleLight('head');
  if (e.code === 'KeyG') cycleLight('under');
  if (e.code === 'KeyH') cycleLight('smoke');
  if (e.code === 'KeyP') { LT.music = LT.music ? 0 : 1; saveLights(); lightUI(); applyMusic(); }
  if (e.code === 'KeyN') { LT.track = (LT.track + 1) % MUSIC.length; LT.music = 1; saveLights(); lightUI(); applyMusic(); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
const phone = { s: 0, g: 0, b: 0, n: 0, at: -1e9 };
let input = { s: 0, g: 0, b: 0 };
// Раскладки. Один игрок: стрелки и WASD вместе. Несколько: WASD, стрелки, IJKL (у каждого свой сброс на трассу).
const KEYMAP = [
  { L: ['KeyA'], R: ['KeyD'], U: ['KeyW'], D: ['KeyS'], reset: 'KeyR', label: 'WASD' },
  { L: ['ArrowLeft'], R: ['ArrowRight'], U: ['ArrowUp'], D: ['ArrowDown'], reset: 'Backspace', label: 'стрелки' },
  { L: ['KeyJ'], R: ['KeyL'], U: ['KeyI'], D: ['KeyK'], reset: 'KeyU', label: 'IJKL' },
];
const KEYS_SOLO = { L: ['ArrowLeft', 'KeyA'], R: ['ArrowRight', 'KeyD'], U: ['ArrowUp', 'KeyW'], D: ['ArrowDown', 'KeyS'], reset: 'KeyR', label: 'WASD / стрелки' };
const keyset = k => players.length > 1 ? KEYMAP[k] : KEYS_SOLO;
const held = list => list.some(c => keys[c]);
function readInput(dt) {
  const ks = keyset(curK), L = held(ks.L), R = held(ks.R), U = held(ks.U), D = held(ks.D);
  const usingKeys = L || R || U || D;
  if (!usingKeys && conn && curK === 0) {            // телефон ведёт первого игрока
    const fresh = performance.now() - phone.at < 500; // телефон замолчал: отпускаем педали
    input.s = phone.s; input.g = fresh ? phone.g : 0; input.b = fresh ? phone.b : 0;
  } else {
    input.s += clamp((R ? 1 : 0) - (L ? 1 : 0) - input.s, -4 * dt, 4 * dt);
    input.g = U ? 1 : 0; input.b = D ? 1 : 0;
  }
  if (race.phase === 'count' || picking) { input.g = 0; input.b = 0; } // стоим на старте до отсчёта
}

// ================= Несколько игроков на одном компьютере =================
// Глобальные S, input, CAR, my, lap... всегда относятся к игроку curK. Чтобы посчитать другого,
// withPlayer временно подставляет его переменные, вызывает функцию и возвращает всё обратно.
// Так вся физика, круги и следы работают для любого числа игроков без переписывания.
players.push({ k: 0, S, input, CAR, carIdx, my, myColor, running: false, lap: 0, next: 1, lastMark, slot: 0, laps: 0, fin: null,
  cam: { h: S.h, pull: 0, y: 0 }, camera, place: 1 });
function saveP(p) { p.carIdx = carIdx; p.my = my; p.myColor = myColor; p.running = running; p.lap = lap; p.next = next;
  p.slot = race.slot; p.laps = race.laps; p.fin = race.fin; }
function loadP(p) { S = p.S; input = p.input; CAR = p.CAR; carIdx = p.carIdx; my = p.my; myColor = p.myColor; running = p.running;
  lap = p.lap; next = p.next; lastMark = p.lastMark; race.slot = p.slot; race.laps = p.laps; race.fin = p.fin; curK = p.k; }
function withPlayer(p, fn) {
  if (p.k === curK) return fn();
  const cur = players[curK]; saveP(cur); loadP(p);
  try { return fn(); } finally { saveP(p); loadP(cur); }
}
const idlePhase = () => players.length > 1 ? 'lobby' : 'solo';
const canChangeLocals = () => !carLocked() && net.role !== 'host';
const gridPlace = () => placeAt((N - 6 - 6 * race.slot) % N, race.slot % 2 ? 4 : -4);
function addPlayer() {
  const k = players.length;
  const p = { k, S: { x: 0, z: 0, h: 0, vx: 0, vz: 0, yaw: 0, steer: 0, vf: 0, vl: 0, off: false, slip: 0, accel: 0, i: 0, drift: 0, gear: 1, rpm: 900, shiftT: 0, sinceShift: 1, boost: 0, padCd: 0 },
    input: { s: 0, g: 0, b: 0 }, CAR: { ...CARS[0], wheelBase: 2.5 }, carIdx: 0, my: null, myColor: null, running: false, lap: 0, next: 1,
    lastMark: [null, null], slot: net.role === 'client' ? Math.min(k + 1, 3) : k, laps: 0, fin: null, cam: { h: 0, pull: 0, y: 0 },
    camera: new THREE.PerspectiveCamera(55, 1, 0.1, 3000), place: k + 1 };
  players.push(p);
  let want = NaN; try { const v = localStorage.getItem('car' + k); if (v !== null) want = Math.floor(+v); } catch {}
  if (!(want >= 0 && want < CARS.length)) want = (carIdx + k) % CARS.length;
  withPlayer(p, () => { selectCar(want); gridPlace(); p.cam.h = S.h; });
}
function removePlayer() {
  const p = players.pop();
  if (p.my) disposeCar(p.my);
  if (pickK >= players.length) pickK = 0;
}
function setLocals(n) {
  n = clamp(Math.floor(n), 1, 3);
  if (n === players.length || !canChangeLocals()) return;
  while (players.length < n) addPlayer();
  while (players.length > n) removePlayer();
  document.body.classList.toggle('multi', n > 1);
  if (net.role === 'solo') setPhase(idlePhase());
  for (const p of players) withPlayer(p, () => { if (n > 1) gridPlace(); else placeAt(N - 5); p.cam.h = S.h; });
  layoutHud(); buildPickTabs();
}
// Выбор трассы: меняет трассу и перезагружает страницу. Пока в комнате друзья или ты зашёл по ссылке, трасса общая и не меняется.
$('trackBtn').onclick = () => {
  if (!canChangeTrack()) return;
  try { localStorage.setItem('track', (TRACK_ID + 1) % TRACKS.length); } catch {}
  location.hash = ''; location.reload();
};
const canChangeTrack = () => net.role === 'solo' && !net.roomId && !carLocked();
document.querySelectorAll('#locals button').forEach(b => { b.onclick = () => { setLocals(+b.dataset.n); b.blur(); }; });

// Окна: один игрок на весь экран, двое рядом, трое в сетке 2×2 (четвёртая клетка пустая)
function viewRects() {
  const W = innerWidth, H = innerHeight, n = players.length;
  if (n === 1) return [{ x: 0, y: 0, w: W, h: H }];
  if (n === 2) return [{ x: 0, y: 0, w: W / 2, h: H }, { x: W / 2, y: 0, w: W / 2, h: H }];
  const w = W / 2, h = H / 2;
  return [{ x: 0, y: 0, w, h }, { x: w, y: 0, w, h }, { x: 0, y: h, w, h }];
}
const vhuds = [];
function layoutHud() {
  vhuds.forEach(e => e.remove()); vhuds.length = 0;
  if (players.length < 2) return;
  const rects = viewRects(), place = (el, r) => Object.assign(el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  players.forEach((p, i) => {
    const el = document.createElement('div'); el.className = 'vh'; place(el, rects[i]);
    el.innerHTML = '<div class="vhn"></div><div class="vhl"></div><div class="vhs"></div>';
    document.body.append(el); vhuds[i] = el;
  });
  if (players.length === 3) {
    const el = document.createElement('div'); el.className = 'vcell'; place(el, { x: innerWidth / 2 + 24, y: innerHeight / 2 + 24, w: innerWidth / 2 - 48, h: innerHeight / 2 - 48 });
    el.innerHTML = KEYMAP.map((k, i) => `Игрок ${i + 1}: ${k.label}, сброс на трассу — ${k.reset.replace('Key', '').replace('Backspace', 'Backspace')}`).join('<br>');
    document.body.append(el); vhuds.push(el);
  }
}
addEventListener('resize', layoutHud);
const setTxt = (el, t) => { if (el.textContent !== t) el.textContent = t; };
function updateViewHud() {                           // вызывается внутри withPlayer
  const el = vhuds[curK]; if (!el) return;
  el.style.setProperty('--c', hex(SLOT_COLORS[race.slot]));
  setTxt(el.children[0], `Игрок ${curK + 1} · ${keyset(curK).label}`);
  setTxt(el.children[1], race.phase === 'race' || race.phase === 'count'
    ? (race.fin !== null ? 'Финиш! ' + fmt(race.fin) : `Круг ${Math.min(LAPS, race.laps + 1)}/${LAPS} · место ${players[curK].place}`) : '');
  setTxt(el.children[2], Math.round(Math.abs(S.vf) * 3.6) + ' км/ч · ' + (S.gear === -1 ? 'R' : S.gear) + ' · ' + (Math.round(S.rpm / 100) / 10).toFixed(1) + 'k');
}

// ================= Физика =================
let lastBuzz = 0, lastHit = -1;
function buzz(ms, gap = 250) {
  const t = performance.now();
  if (curK === 0 && conn && conn.open && t - lastBuzz > gap) { lastBuzz = t; conn.send({ t: 'buzz', ms }); }
}
// Режим дрифта: переключается кнопкой или V, четыре настройки (сохраняются в localStorage).
const DR_DEF = { grip: 0.55, angle: 0.45, yaw: 0.35, keep: 0.8 };
const DR = { on: false, ...DR_DEF };
try { Object.assign(DR, JSON.parse(localStorage.getItem('driftCfg') || '{}')); DR.on = localStorage.getItem('driftMode') === '1'; } catch {}
const driftUI = () => {
  document.body.classList.toggle('drift', DR.on);
  $('modeBtn').textContent = DR.on ? 'Режим: дрифт (V)' : 'Режим: обычный (V)'; $('modeBtn').classList.toggle('on', DR.on);
  if (!DR.on) $('driftPanel').classList.remove('open');
  for (const k of Object.keys(DR_DEF)) { $('r_' + k).value = DR[k]; $('v_' + k).textContent = Math.round(DR[k] * 100) + '%'; }
};
const driftSave = () => { try { localStorage.setItem('driftCfg', JSON.stringify({ grip: DR.grip, angle: DR.angle, yaw: DR.yaw, keep: DR.keep })); localStorage.setItem('driftMode', DR.on ? '1' : '0'); } catch {} };
const toggleDrift = () => { DR.on = !DR.on; driftSave(); driftUI(); };
$('modeBtn').onclick = e => { toggleDrift(); e.currentTarget.blur(); };
$('driftCfgBtn').onclick = e => { $('driftPanel').classList.toggle('open'); e.currentTarget.blur(); };
$('driftClose').onclick = e => { $('driftPanel').classList.remove('open'); e.currentTarget.blur(); };
$('driftReset').onclick = e => { Object.assign(DR, DR_DEF); driftSave(); driftUI(); e.currentTarget.blur(); };
for (const k of Object.keys(DR_DEF)) {
  $('r_' + k).oninput = e => { DR[k] = +e.target.value; $('v_' + k).textContent = Math.round(DR[k] * 100) + '%'; driftSave(); };
  $('r_' + k).onchange = e => e.target.blur();                 // иначе стрелки останутся «в ползунке», а не в игре
}
driftUI();
const GEAR_FR = [0.26, 0.42, 0.58, 0.73, 0.87, 1.0];
function doShift(d) { S.gear += d; S.shiftT = d > 0 ? 0.16 : 0.12; S.sinceShift = 0; if (curK === 0) sound.shift(d); }
function step(dt) {
  const near = nearest(S.x, S.z);
  S.off = !TEST.road && near.dist > ROAD + 0.3; S.i = MAPI[near.i];
  S.boost = Math.max(0, S.boost - dt); S.padCd = Math.max(0, S.padCd - dt);
  if (!S.padCd) for (const p of pads) {
    const ex = S.x - p.x, ez = S.z - p.z;
    if (Math.abs(ex * p.dx + ez * p.dz) < 6.4 && Math.abs(-ex * p.dz + ez * p.dx) < 3.4) {
      S.boost = 1.1; S.padCd = 2; S.vx += Math.sin(S.h) * 5; S.vz += Math.cos(S.h) * 5; buzz(90);
      if (curK === 0) sound.shift(1);
      break;
    }
  }
  // Прижимная сила: на скорости шины держат больше (до +60% на 180 км/ч), иначе быстрые машины еле поворачивают
  const grip = (S.off ? CAR.gripSnow : CAR.gripRoad) * (1 + (S.off ? 0.25 : 0.6) * clamp((Math.hypot(S.vx, S.vz) - 15) / 35, 0, 1));

  const fx = Math.sin(S.h), fz = Math.cos(S.h);      // вперёд
  const rx = -fz, rz = fx;                           // вправо
  let vf = S.vx * fx + S.vz * fz, vl = S.vx * rx + S.vz * rz;

  // Газ, тормоз, задний ход
  const traction = S.off ? 0.55 : 1;
  // Коробка-автомат, 6 передач. GEAR_FR: на какой доле максимальной скорости передача доходит до красной зоны.
  // Низкие передачи тянут сильнее, мотор «поёт» по оборотам, при переключении тяга на миг пропадает.
  const RL = CAR.redline || 7500, IDLE = 900;
  const vmaxG = g => CAR.topSpeed * GEAR_FR[g - 1] * 1.04;
  if (S.gear === -1) { if (vf > 0.5) S.gear = 1; } else if (vf < -0.5) S.gear = -1;
  S.sinceShift += dt; if (S.shiftT > 0) S.shiftT -= dt;
  const v0 = Math.max(0, vf);
  let rpmRaw, gm = 1, cut = 1;
  if (S.gear >= 1) {
    const g = S.gear, rr = RL * clamp(v0 / vmaxG(g), 0, 1.03);
    const clutch = 1 - clamp(v0 / (0.14 * vmaxG(1)), 0, 1);               // с места сцепление проскальзывает: обороты растут от газа
    rpmRaw = Math.max(rr, IDLE + (RL * 0.5 - IDLE) * input.g * clutch);
    if (S.shiftT <= 0 && S.sinceShift > 0.3) {
      const up = RL * (0.6 + 0.33 * input.g);                              // с лёгким газом переключается раньше
      if (g < 6 && rr > up && v0 > 3) doShift(1);
      else if (g > 1 && (rr < RL * 0.3 || (input.g > 0.85 && rr < RL * 0.4))) doShift(-1);   // вниз при сбросе скорости и «кикдаун»
    }
    gm = Math.pow(1 / GEAR_FR[g - 1], 0.35); cut = S.shiftT > 0 ? 0 : 1;
  } else {
    rpmRaw = IDLE + (RL * 0.45 - IDLE) * clamp(-vf / CAR.reverse, 0, 1); gm = 1.2;
  }
  const rN = rpmRaw / RL, sm = (a0, b0, x) => { const t = clamp((x - a0) / (b0 - a0), 0, 1); return t * t * (3 - 2 * t); };
  const pc = 0.74 + 0.36 * sm(0.1, 0.65, rN) - 0.2 * sm(0.82, 1.0, rN);   // кривая момента: пик в середине, спад у отсечки
  S.rpm += (rpmRaw - S.rpm) * Math.min(1, (S.shiftT > 0 ? 9 : 18) * dt);
  let a = input.g * CAR.engine * 1.02 * gm * pc * cut * traction * Math.max(0, 1 - Math.pow(v0 / CAR.topSpeed, 3));
  a -= vf * (S.off ? 0.25 : 0.02);
  if (S.boost > 0) a += 16 * Math.min(1, S.boost * 3);
  if (v0 > CAR.topSpeed * 1.02) a -= (v0 - CAR.topSpeed * 1.02) * 1.2;   // после ускорителя скорость возвращается к максимуму
  if (S.gear >= 1 && input.g < 0.2 && v0 > 3) a -= (1 - input.g) * (0.5 + 2.0 * rN);    // торможение мотором
  if (Math.abs(vf) < 0.3 && !input.g && !input.b) a = -vf / dt;
  if (input.b > 0) {
    if (vf > 0.5) a -= input.b * CAR.brake * 1.2 * (1 - DR.keep * S.drift) * (S.off ? 0.5 : 1);
    else if (!input.g && vf > -CAR.reverse) a -= input.b * 5;
  }
  vf += a * dt;

  // Руль. Весь ход руля делится на то, что шины реально могут удержать: на скорости полный руль
  // даёт поворот ровно на пределе сцепления, а не в разы больше. Поэтому руль не «щёлкает»
  // от малого наклона, и машина поворачивает, а не уезжает прямо в занос.
  const v = Math.abs(vf);
  const slide = S.off ? 1 + (CAR.slide - 1) * 0.5 : 1.0; // на дороге чуть больше, чем держат шины: машина охотнее поворачивает
  // Дрифт как в Blur: на скорости тормоз + руль в сторону вводят машину в управляемый занос.
  // Хвост уходит, нос охотно поворачивает, скорость почти не теряется. Отпустил тормоз: сцепление возвращается.
  const wantDrift = DR.on && input.b > 0.2 && v > 14;   // режим дрифта (кнопка или V): тормоз + руль на скорости; в обычном режиме тормоз только гасит скорость
  S.drift += ((wantDrift ? 1 : 0) - S.drift) * Math.min(1, (wantDrift ? 5 : 4) * dt);
  const maxYaw = slide * grip * (1 + DR.yaw * S.drift) / Math.max(3, v);             // сколько шины держат
  const lowBoost = 1 + 0.5 * (1 - clamp(v / 28, 0, 1)) ** 1.5 * (1 - 0.9 * input.g); // с газом на старте «острый» руль выключен: зад не заносит, машина идёт по передним колёсам           // на малой скорости руль «острее»: машина разворачивается охотнее
  const geomYaw = v / CAR.wheelBase * Math.tan(CAR.maxSteer) * lowBoost; // сколько дали бы колёса при полном повороте
  // На скорости полный руль мягче (до -8% на 180 км/ч): вход в поворот не бросает машину в занос
  const fullYaw = Math.min(geomYaw, maxYaw) * (1 - 0.08 * clamp((v - 12) / 38, 0, 1));
  S.steer = input.s * Math.atan(fullYaw * CAR.wheelBase / Math.max(1, v)); // угол колёс для картинки
  let want = input.s * fullYaw * Math.sign(vf || 1);
  S.slip = v > 3 ? Math.atan2(Math.abs(vl), v) : 0;
  // Не даём закрутиться: если руль ещё сильнее раскручивает занос, ослабляем его (в дрифте порог выше).
  // Руль в противоположную сторону (контрруль) работает полностью, поэтому занос легко ловится.
  if (Math.sign(want) === -Math.sign(vl) * Math.sign(vf)) want *= 1 - 0.8 * clamp((S.slip - (0.2 + DR.angle * S.drift)) / 0.25, 0, 1);
  S.yaw += (want - S.yaw) * Math.min(1, 11 * dt);
  S.h -= S.yaw * dt;

  // Шины гасят боковое скольжение, но не бесконечно сильно
  const launchHold = 1 + 1.2 * input.g * (1 - clamp(v / 30, 0, 1)); // на разгоне с места шины крепко держат зад
  const sideGrip = grip * (1 - 0.08 * input.g) * (1 - DR.grip * S.drift) * launchHold;
  vl -= clamp(vl * 10 * launchHold, -sideGrip, sideGrip) * dt;

  S.vx = fx * vf + rx * vl; S.vz = fz * vf + rz * vl;
  S.x += S.vx * dt; S.z += S.vz * dt;
  S.vf = vf; S.vl = vl; S.accel = a;

  // Отбойники (город): не пускают за край дороги, машина отскакивает и скользит вдоль стены
  if (TRACK.walls && !TEST.road) {
    const i = near.i, off = (S.x - pts[i].x) * rights[i].x + (S.z - pts[i].z) * rights[i].z;
    if (Math.abs(off) > WALL_LIM) {
      const sg = Math.sign(off), nx = rights[i].x * sg, nz = rights[i].z * sg, over = Math.abs(off) - WALL_LIM;
      S.x -= nx * over; S.z -= nz * over;
      S.vx *= 1 - 0.9 * dt; S.vz *= 1 - 0.9 * dt;       // трение о стену
      const vn = S.vx * nx + S.vz * nz;
      if (vn > 0) {
        S.vx -= 1.25 * vn * nx; S.vz -= 1.25 * vn * nz;
        const keep = 1 - Math.min(0.3, vn * 0.025); S.vx *= keep; S.vz *= keep; S.yaw *= 0.6;
        const fwdSign = S.vx * dirs[i].x + S.vz * dirs[i].z >= 0 ? 1 : -1;        // разворачиваем вдоль стены
        const want = Math.atan2(dirs[i].x * fwdSign, dirs[i].z * fwdSign);
        S.h += Math.atan2(Math.sin(want - S.h), Math.cos(want - S.h)) * Math.min(1, 6 * dt);
        if (vn > 3) { buzz(120); if (curK === 0 && simTime - lastHit > 0.15) { lastHit = simTime; sound.hit(Math.min(1, vn / 18)); } }
      }
    }
  }

  hitCars();

  // Деревья
  for (const t of trees) {
    const dx = S.x - t.x, dz = S.z - t.z, d = Math.hypot(dx, dz), min = t.cr || 1.5;
    if (d < min && d > 0) {
      const nx = dx / d, nz = dz / d, vn = S.vx * nx + S.vz * nz;
      S.x = t.x + nx * min; S.z = t.z + nz * min;
      if (vn < 0) {
        S.vx -= 1.3 * vn * nx; S.vz -= 1.3 * vn * nz;
        if (vn < -3) { buzz(140); if (curK === 0 && simTime - lastHit > 0.15) { lastHit = simTime; sound.hit(-vn / 20); } }
      }
    }
  }
  if (S.off && Math.abs(vf) > 5) buzz(35, 180);
  else if (S.slip > 0.2 && vf > 8) buzz(20, 160);
  updateLap({ i: S.i, dist: near.dist });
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

function setPhase(phase) { race.phase = phase; for (const p of players) withPlayer(p, rebuildMine); }
setInterval(() => {
  $('changeCar').disabled = carLocked();
  $('changeCar').textContent = carLocked() ? 'Сменить после финиша' : 'Сменить машину (C)';
}, 250);

// ---- хозяин
// Слоты (цвета и места на старте): у хозяина первые, по числу его экранов, остальные раздаются игрокам друзей
// по мере прихода их данных. У друга за одним компьютером может быть до 3 игроков, id игрока = <peer>#<номер>.
function freeSlot() {
  const used = new Set(players.map(p => p.slot));
  for (const cl of net.clients.values()) for (const sl of cl.slots.values()) used.add(sl);
  for (let i = 0; i < MAX_PLAYERS; i++) if (!used.has(i)) return i;
  return -1;
}
function acceptPlayer(c) {
  c.on('open', () => {
    if (net.role === 'client' || net.clients.size >= MAX_PLAYERS - players.length) {
      c.send({ t: 'full' }); setTimeout(() => c.close(), 300); return;
    }
    net.clients.set(c.peer, { c, slots: new Map(), seen: performance.now() });
    if (net.role === 'solo') { net.role = 'host'; setPhase('lobby'); }
  });
  c.on('data', m => {
    const cl = net.clients.get(c.peer);
    if (!cl || cl.c !== c || !m || m.t !== 'st') return;
    cl.seen = performance.now();
    const pi = clamp(Math.floor(num(m.pi)), 0, 2);
    let slot = cl.slots.get(pi);
    if (slot === undefined) {
      slot = freeSlot();
      if (slot < 0) { c.send({ t: 'full' }); return; }
      cl.slots.set(pi, slot);
    }
    gotState(c.peer + '#' + pi, { ...m, slot });
  });
  c.on('close', () => {
    const cl = net.clients.get(c.peer);
    if (!cl || cl.c !== c) return;
    net.clients.delete(c.peer);
    for (const id of [...remotes.keys()]) if (id.startsWith(c.peer + '#')) dropRemote(id);
    if (!net.clients.size && net.role === 'host') { net.role = 'solo'; setPhase(idlePhase()); }
  });
}
function hostStart() {
  if (net.role === 'client' || race.phase === 'solo') return;   // старт нажимает хозяин (или игроки за одним компьютером)
  race.round++;
  startCountdown(performance.now() + 3500);
}

// ---- друг, зашедший по ссылке
function joinRoom() {
  if (net.hostConn) net.hostConn.close();
  for (const id of [...remotes.keys()]) dropRemote(id);
  net.role = 'client'; net.msg = 'Подключаюсь к комнате…';
  for (const p of players) withPlayer(p, () => { race.slot = Math.min(p.k + 1, 3); });
  setPhase('lobby');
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
    net.hostConn = null; net.role = 'solo'; setPhase(idlePhase());
    for (const id of [...remotes.keys()]) dropRemote(id);
    if (!net.msg) net.msg = 'Связь с комнатой потеряна.';
  });
}
function gotRoom(m) {
  if (!Array.isArray(m.p)) return;
  const seen = new Set();
  for (const p of m.p) {
    if (!p || typeof p.id !== 'string') continue;
    if (p.id.startsWith(gameId + '#')) {             // это мои игроки: хозяин сообщает их места
      const pl = players[+p.id.slice(gameId.length + 1)], sl = clamp(Math.floor(num(p.slot)), 0, 3);
      if (pl) withPlayer(pl, () => { if (sl !== race.slot) { race.slot = sl; rebuildMine(); } });
      continue;
    }
    seen.add(p.id); gotState(p.id, p);
  }
  for (const id of [...remotes.keys()]) if (!seen.has(id)) dropRemote(id);
  if ((m.ph === 'count' || m.ph === 'race') && m.rd !== race.round) { race.round = m.rd; startCountdown(performance.now() + num(m.goIn)); }
  else if (m.ph === 'lobby' && race.phase !== 'lobby') setPhase('lobby');
}

// ---- общее
function startCountdown(goAt) {
  race.goAt = goAt;
  if (picking) closePicker();
  for (const p of players) withPlayer(p, () => { race.laps = 0; race.fin = null; running = false; });
  setPhase('count');
  for (const p of players) withPlayer(p, gridPlace);  // места на старте ёлочкой
}
function myState(now) {
  const r2 = v => Math.round(v * 100) / 100;
  return { at: now, pi: curK, name: curK === 0 ? myName : '', car: carIdx, x: r2(S.x), z: r2(S.z), h: r2(S.h), s: r2(S.steer), v: r2(S.vf),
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
    r.lastAt = m.at; r.lastSeen = performance.now();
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
// ---- столкновения между машинами
// Каждый компьютер толкает только свою машину, а чужую считает по последним данным,
// продолжая её движение до «сейчас». У соседа то же самое, поэтому толкаются обе.
function predictRemotes(now) {
  for (const r of remotes.values()) {
    const b = r.buf.at(-1);
    if (!b || now - r.lastSeen > 3000) { r.near = null; continue; }
    const ahead = clamp(now - r.off - b.t, 0, 300) / 1000;
    const vx = Math.sin(b.h) * b.v, vz = Math.cos(b.h) * b.v;
    r.near = { x: b.x + vx * ahead, z: b.z + vz * ahead, h: b.h, vx, vz, half: CARS[r.car].len / 2 - 1 };
  }
}
function hitCars() {
  const R = 1.0;                                     // машина = два круга, спереди и сзади
  const myHalf = CAR.len / 2 - 1;
  const others = [];
  for (const r of remotes.values()) if (r.near) others.push(r.near);
  if (players.length > 1) for (const p of players) if (p.k !== curK) others.push({ x: p.S.x, z: p.S.z, h: p.S.h, vx: p.S.vx, vz: p.S.vz, half: p.CAR.len / 2 - 1 });
  for (const o of others) {
    if (Math.hypot(S.x - o.x, S.z - o.z) > 8) continue;
    for (const a of [-myHalf, myHalf]) for (const b of [-o.half, o.half]) {
      const ax = S.x + Math.sin(S.h) * a, az = S.z + Math.cos(S.h) * a;
      const bx = o.x + Math.sin(o.h) * b, bz = o.z + Math.cos(o.h) * b;
      const dx = ax - bx, dz = az - bz, d = Math.hypot(dx, dz);
      if (d >= 2 * R || d === 0) continue;
      const nx = dx / d, nz = dz / d;
      const push = (2 * R - d) / 2;                 // половину расталкивания делаем мы, половину сосед
      S.x += nx * push; S.z += nz * push;
      const vn = (S.vx - o.vx) * nx + (S.vz - o.vz) * nz;
      if (vn < 0) {
        const k = 0.65 * vn;                          // равные массы, удар не очень упругий
        S.vx -= k * nx; S.vz -= k * nz;
        if (vn < -2 && simTime - lastHit > 0.15) { lastHit = simTime; if (curK === 0) sound.hit(-vn / 15); buzz(120); }
      }
    }
  }
}

function drawRemotes(now, dt) {
  for (const r of remotes.values()) {
    if (!r.buf.length || !r.mesh) continue;
    // Вдали рисуем с задержкой (плавнее), вблизи почти без неё, чтобы удары совпадали с картинкой
    const last = r.buf.at(-1), dist = Math.hypot(last.x - S.x, last.z - S.z);
    const rt = now - r.off - DELAY * clamp((dist - 8) / 12, 0, 1); // момент на часах отправителя
    let a = r.buf[0], b = a;
    for (let k = r.buf.length - 1; k >= 0; k--) if (r.buf[k].t <= rt) { a = r.buf[k]; b = r.buf[k + 1] || a; break; }
    let maxU = 1;
    if (a === b && a === r.buf.at(-1) && r.buf.length > 1) {
      // Новые данные опоздали: продолжаем движение по последней скорости, но не дольше 250 мс
      a = r.buf.at(-2); maxU = 1 + 250 / Math.max(1, b.t - a.t);
    }
    const u = b.t > a.t ? clamp((rt - a.t) / (b.t - a.t), 0, maxU) : 0;
    const x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
    const h = a.h + Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h)) * u;
    poseCar(r.mesh, x, z, h, a.s + (b.s - a.s) * u, a.v + (b.v - a.v) * u, b.b, dt);
    tagPos.set(x, 2.8, z).project(camera);
    const show = players.length === 1 && tagPos.z < 1 && Math.hypot(x - S.x, z - S.z) < 120;
    r.tag.style.display = show ? '' : 'none';
    if (show) r.tag.style.transform = `translate(${(tagPos.x + 1) / 2 * innerWidth}px, ${(1 - tagPos.y) / 2 * innerHeight}px) translate(-50%, -100%)`;
  }
}

setInterval(() => {
  const now = performance.now();
  if (net.role === 'host') {
    for (const cl of net.clients.values()) if (now - cl.seen > 5000) cl.c.close();
    for (const [id, r] of remotes) if (now - r.lastSeen > 4000) {   // друг убрал игрока с экрана: освобождаем место
      const [peerId, pi] = id.split('#'), cl = net.clients.get(peerId);
      if (cl) cl.slots.delete(+pi);
      dropRemote(id);
    }
    const p = players.map(pl => withPlayer(pl, () => ({ id: gameId + '#' + pl.k, slot: race.slot, ...myState(now) })));
    for (const r of remotes.values()) p.push(r.last);
    const msg = { t: 'room', ph: race.phase, rd: race.round, goIn: race.goAt - now, p };
    for (const cl of net.clients.values()) if (cl.c.open) cl.c.send(msg);
  } else if (net.role === 'client' && net.hostConn && net.hostConn.open) {
    for (const pl of players) withPlayer(pl, () => net.hostConn.send({ t: 'st', ...myState(now) }));
  }
}, SEND_MS);

// ---- панель комнаты
$('copy').onclick = async () => {
  const url = new URL(location.href); url.hash = 'room=' + gameId + '&track=' + TRACK_ID;
  try { await navigator.clipboard.writeText(url.href); $('copy').textContent = 'Ссылка скопирована'; }
  catch { prompt('Отправь эту ссылку друзьям:', url.href); }
  setTimeout(() => { $('copy').textContent = 'Скопировать ссылку для друзей'; }, 2000);
  $('copy').blur();
};
$('again').onclick = () => { $('again').blur(); joinRoom(); };
$('startBtn').onclick = () => { $('startBtn').blur(); hostStart(); };
function roomUI() {
  const mine = players.map(pl => withPlayer(pl, () => ({ name: pl.k === 0 ? myName : '', slot: race.slot, lap: race.laps,
    prog: running ? S.i / N : 0, fin: race.fin, me: true, k: pl.k })));
  const all = race.phase === 'solo' ? [] : [...mine, ...remotes.values()];
  const inRace = race.phase === 'count' || race.phase === 'race';
  all.sort((a, b) => (a.fin ?? 1e9) - (b.fin ?? 1e9) || (b.lap + b.prog) - (a.lap + a.prog));
  $('players').innerHTML = '';
  all.forEach((p, i) => {
    if (p.me) players[p.k].place = i + 1;
    const row = document.createElement('div'); row.className = 'pl' + (p.me ? ' me' : '');
    const dot = '#' + SLOT_COLORS[p.slot].toString(16).padStart(6, '0');
    const status = !inRace ? '' : p.fin !== null ? fmt(p.fin) : `круг ${Math.min(LAPS, p.lap + 1)}/${LAPS}`;
    row.innerHTML = `<b>${inRace ? i + 1 : ''}</b><i style="background:${dot}"></i><span></span><em>${status}</em>`;
    row.querySelector('span').textContent = nameOf(p) + (p.me ? (players.length > 1 ? ` (${keyset(p.k).label})` : ' (ты)') : '');
    $('players').append(row);
  });
  race.total = all.length;
  const allDone = race.phase === 'race' && all.every(p => p.fin !== null);
  const multi = players.length > 1;
  $('room').style.display = multi && !(race.phase === 'lobby' || allDone) ? 'none' : '';   // при игре вдвоём-втроём панель только до старта и после финиша
  $('cars').style.display = multi && carLocked() ? 'none' : '';
  $('invite').style.display = net.role === 'client' ? 'none' : '';
  $('startBtn').style.display = net.role === 'client' || race.phase === 'solo' ? 'none' : '';
  $('startBtn').textContent = race.phase === 'lobby' ? 'Старт (Enter)' : 'Новый заезд (Enter)';
  $('again').style.display = net.roomId && net.role === 'solo' ? '' : 'none';
  $('roomMsg').textContent = net.msg || (net.role === 'client' && race.phase === 'lobby' ? 'Ждём, когда хозяин нажмёт «Старт».'
    : net.role === 'solo' && !multi ? 'Отправь ссылку друзьям. Каждому нужен свой компьютер и свой телефон.'
    : allDone ? 'Заезд окончен!' : '');
  document.querySelectorAll('#locals button').forEach(b => { b.classList.toggle('on', +b.dataset.n === players.length); b.disabled = !canChangeLocals(); });
  $('trackBtn').textContent = 'Трасса: ' + TRACK.name; $('trackBtn').title = TRACK.about + (canChangeTrack() ? '. Нажми, чтобы сменить' : '. Менять нельзя, пока вы в общей комнате');
  $('trackBtn').disabled = !canChangeTrack();
  $('locals').title = net.role === 'host' ? 'Число игроков нельзя менять, пока друзья в комнате: сначала выставь его, потом отправляй ссылку' : '';
}
setInterval(roomUI, 250);

// Браузер не даёт играть звук, пока по странице не кликнули или не нажали клавишу
const showSound = () => {
  const t = !sound.on ? 'Звук: выкл (M)' : sound.ready ? 'Звук: вкл (M)' : 'Нажми, чтобы включить звук';
  if ($('snd').textContent !== t) $('snd').textContent = t;
  $('snd').classList.toggle('wait', sound.on && !sound.ready);
};
const QNAMES = { low: 'низкая', mid: 'средняя', high: 'высокая' };
$('gfx').textContent = 'Графика: ' + (QNAMES[QUALITY] || QNAMES.high);
$('gfx').onclick = () => {
  const order = ['high', 'mid', 'low'], next = order[(order.indexOf(QUALITY) + 1) % 3];
  try { localStorage.setItem('quality', next); } catch {}
  location.reload();                                 // качество задаётся при запуске
};
$('snd').onclick = () => { if (sound.on && !sound.ready) sound.unlock(); else sound.toggle(); $('snd').blur(); };
setInterval(showSound, 300); showSound();
let lastBeep = null;

// Если компьютер не успевает (меньше ~45 кадров в секунду), уменьшаем чёткость картинки
let slowTime = 0, pixelRatio = renderer.getPixelRatio();
function adaptQuality(dt) {
  if (document.hidden || dt <= 0) return;
  slowTime = dt > 1 / 45 ? slowTime + dt : Math.max(0, slowTime - dt * 0.5);
  if (slowTime > 2 && pixelRatio > 1) {
    pixelRatio = Math.max(1, pixelRatio - 0.25); slowTime = 0;
    renderer.setPixelRatio(pixelRatio); resize();
  }
}

// ================= Главный цикл =================
const STEP = 1 / 120;
let last = performance.now(), acc = 0;
const look = new THREE.Vector3();
// Камера игрока: смотрит туда, куда едет машина, поэтому занос хорошо видно. Вызывается внутри withPlayer.
function updateCam(p, now, dt) {
  const c = p.camera, cm = p.cam;
  const dir = S.vf > 4 ? Math.atan2(S.vx, S.vz) : S.h;
  cm.h += Math.atan2(Math.sin(dir - cm.h), Math.cos(dir - cm.h)) * (1 - Math.exp(-5 * dt));
  // При разгоне камера отъезжает назад, при торможении подъезжает: так чувствуется ускорение
  cm.pull += (clamp(S.accel * 0.2, -1.6, 2) - cm.pull) * (1 - Math.exp(-3 * dt));
  const back = 7.6 + Math.abs(S.vf) * 0.04 + cm.pull;
  cm.y += (my.group.position.y - cm.y) * (1 - Math.exp(-6 * dt));   // высота земли под машиной
  c.position.set(S.x - Math.sin(cm.h) * back, cm.y + 3.2 + cm.pull * 0.1, S.z - Math.cos(cm.h) * back);
  look.set(S.x + Math.sin(cm.h) * 10, cm.y + 0.9, S.z + Math.cos(cm.h) * 10); c.lookAt(look);
  if (picking && p.k === pickK) {                   // на экране выбора медленно облетаем машину
    const a = S.h + 2.3 + now / 6000;
    c.position.set(S.x + Math.sin(a) * 9, 3.6, S.z + Math.cos(a) * 9);
    look.set(S.x, -1.6, S.z); c.lookAt(look);        // смотрим ниже машины, чтобы она была над карточками
  }
  if (TEST.cam && p.k === 0) {                      // для автотестов: камера под заданным углом к машине
    const a = S.h + TEST.cam.a, d = TEST.cam.d;
    c.position.set(S.x + Math.sin(a) * d, my.group.position.y + TEST.cam.y, S.z + Math.cos(a) * d);
    look.set(S.x, my.group.position.y + 0.7, S.z); c.lookAt(look);
  }
}
// Солнце (тени) и снежинки привязаны к камере того, кого рисуем
function aimSun(p, viewH) {
  withPlayer(p, () => { sun.target.position.set(S.x, p.cam.y, S.z); });
  sun.position.copy(sun.target.position).addScaledVector(sunDir, 150);
  flakes.uniforms.center.value.copy(p.camera.position);
  flakes.uniforms.scale.value = SMK.uniforms.scale.value = viewH * renderer.getPixelRatio();
}
function renderFrame() {
  if (players.length === 1 || picking) {            // один вид на весь экран (на выборе машины — выбираемого игрока)
    const p = players[picking ? pickK : 0], c = p.camera;
    c.aspect = innerWidth / innerHeight; c.fov = 55; c.updateProjectionMatrix();
    aimSun(p, innerHeight);
    if (composer) { composer.passes[0].camera = c; composer.render(); } else renderer.render(scene, c);
    return;
  }
  // Разделённый экран: без постобработки, у каждого игрока своя область
  const rects = viewRects(), H = innerHeight;
  renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, H); renderer.clear();
  renderer.setScissorTest(true);
  players.forEach((p, i) => {
    const r = rects[i], c = p.camera;
    renderer.setViewport(r.x, H - r.y - r.h, r.w, r.h); renderer.setScissor(r.x, H - r.y - r.h, r.w, r.h);
    c.aspect = r.w / r.h; c.fov = c.aspect < 1.1 ? 70 : 55; c.updateProjectionMatrix();
    aimSun(p, r.h);
    renderer.render(scene, c);
  });
  renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, H);
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.1); last = now; acc += dt;
  adaptQuality(dt);
  for (const p of players) withPlayer(p, () => readInput(dt));
  predictRemotes(now);
  SMK.update(dt);
  while (acc >= STEP) { for (const p of players) withPlayer(p, () => step(STEP)); acc -= STEP; simTime += STEP; }

  if (race.phase === 'count' && now >= race.goAt) { setPhase('race'); race.go = simTime; }
  for (const p of players) withPlayer(p, () => {
    poseCar(my, S.x, S.z, S.h, S.steer, S.vf, input.b > 0.05, dt);
    emitSmoke(my, S, CAR, input.g, dt);
    my.body.rotation.z += (clamp(S.yaw * S.vf * 0.005, -0.08, 0.08) - my.body.rotation.z) * Math.min(1, 8 * dt);
    my.body.rotation.x += (clamp(-S.accel * 0.004, -0.05, 0.05) - my.body.rotation.x) * Math.min(1, 8 * dt);
    updateMarks();
    updateCam(p, now, dt);
    updateViewHud();
  });
  drawRemotes(now, dt);
  decorUpdate(now, players[0].S.x, players[0].S.z);

  // Дальше всё про первого игрока (curK === 0): его цифры на экране и звук мотора
  if (players.length === 1) drawTach();
  $('join').style.opacity = Math.abs(S.vf) > 2 ? '0' : '';   // панель с QR не мешает, пока едешь
  $('join').style.pointerEvents = Math.abs(S.vf) > 2 ? 'none' : '';
  $('lap').textContent = fmt(running ? simTime - lap : 0);
  const left = (race.goAt - now) / 1000;
  const beepNow = race.phase === 'count' ? Math.ceil(left) : race.phase === 'race' && left > -1 ? 0 : null;
  if (beepNow !== lastBeep && beepNow !== null) sound.beep(beepNow === 0);
  lastBeep = beepNow;
  sound.update({ v: S.vf, top: CAR.topSpeed, gas: input.g, slip: S.slip, off: S.off, brake: input.b, rpm: S.rpm / (CAR.redline || 7500), gear: S.gear, cut: S.shiftT > 0, engineSound: CAR.engineSound });
  $('count').textContent = race.phase === 'count' ? Math.ceil(left) : race.phase === 'race' && left > -1 ? 'Старт!'
    : players.length === 1 && race.fin !== null && race.phase === 'race' ? 'Финиш! ' + fmt(race.fin) : '';
  $('raceLap').textContent = race.phase === 'race' && race.fin === null ? `Круг ${Math.min(LAPS, race.laps + 1)} из ${LAPS}` : '';
  const prog = running ? S.i / N : 0;               // старт в точке 0, поэтому номер точки = доля круга
  $('progFill').style.width = prog * 100 + '%'; $('progText').textContent = Math.floor(prog * 100) + '%';
  $('iS').style.left = 50 + Math.min(0, input.s) * 50 + '%'; $('iS').style.width = Math.abs(input.s) * 50 + '%';
  $('iG').style.width = input.g * 100 + '%'; $('iB').style.width = input.b * 100 + '%';
  renderFrame();
}
// ================= Тахометр, передача и скорость (справа) =================
const tachEl = $('tach'), tc = tachEl.getContext('2d'), TS = tachEl.width;
function drawTach() {                                // для первого игрока (curK === 0)
  const RLv = CAR.redline || 7500, r = clamp(S.rpm / RLv, 0, 1.04), kmh = Math.round(Math.abs(S.vf) * 3.6);
  const top = Math.ceil((RLv + 400) / 1000) * 1000, cx = TS / 2, cy = TS / 2, R = TS / 2 - 26;
  const a0 = Math.PI * 0.75, span = Math.PI * 1.5, ang = v => a0 + span * clamp(v / top, 0, 1);
  const hot = r > 0.93, blink = hot && Math.floor(performance.now() / 90) % 2 === 0;
  tc.clearRect(0, 0, TS, TS);
  tc.fillStyle = blink ? 'rgba(120,20,20,.75)' : 'rgba(10,18,26,.62)'; tc.beginPath(); tc.arc(cx, cy, TS / 2 - 4, 0, 7); tc.fill();
  tc.lineCap = 'butt';
  tc.lineWidth = 16; tc.strokeStyle = 'rgba(255,255,255,.14)'; tc.beginPath(); tc.arc(cx, cy, R, a0, a0 + span); tc.stroke();
  tc.strokeStyle = r > 0.9 ? '#ff4a3d' : r > 0.72 ? '#f2b84b' : '#46b982';                       // заполнение по оборотам
  tc.beginPath(); tc.arc(cx, cy, R, a0, ang(S.rpm)); tc.stroke();
  tc.lineWidth = 5; tc.strokeStyle = '#ff4a3d'; tc.beginPath(); tc.arc(cx, cy, R + 14, ang(RLv * 0.9), a0 + span); tc.stroke();   // красная зона
  tc.fillStyle = '#e8f0f5'; tc.font = '600 30px system-ui, sans-serif'; tc.textAlign = 'center'; tc.textBaseline = 'middle';
  for (let k = 0; k * 1000 <= top; k++) {                                                        // цифры 0..8 (тысячи оборотов)
    const a = ang(k * 1000), x = cx + Math.cos(a) * (R - 30), y = cy + Math.sin(a) * (R - 30);
    tc.fillText(k, x, y);
  }
  tc.fillStyle = '#fff';
  const g = S.gear === -1 ? 'R' : Math.abs(S.vf) < 0.4 && input.g < 0.05 ? 'N' : S.gear;
  tc.globalAlpha = S.shiftT > 0 ? 0.45 : 1; tc.font = '800 120px system-ui, sans-serif'; tc.fillText(g, cx, cy - 30); tc.globalAlpha = 1;
  tc.font = '700 68px system-ui, sans-serif'; tc.fillText(kmh, cx, cy + 56);
  tc.fillStyle = '#b9cad3'; tc.font = '500 26px system-ui, sans-serif'; tc.fillText('км/ч · ' + (Math.round(S.rpm / 100) * 100) + ' об', cx, cy + 108);
}

// ================= Мини-карта =================
// Трасса рисуется один раз в запасной холст, каждый кадр сверху рисуются машины. Север сверху: вперёд на старте = вверх.
const miniEl = $('miniMap'), mini = miniEl.getContext('2d'), MS = miniEl.width, MPAD = 22;
const miniBg = document.createElement('canvas'); miniBg.width = miniBg.height = MS;
const mw = (x, z) => [MS / 2 - (x - MC.x) * MK, MS / 2 - (z - MC.z) * MK];   // мир -> карта (x зеркалим: направо у нас -x)
const MC = { x: 0, z: 0 }; let MK = 1;
{
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const q of pts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
  MC.x = (x0 + x1) / 2; MC.z = (z0 + z1) / 2; MK = (MS - 2 * MPAD) / Math.max(x1 - x0, z1 - z0);
  const c = miniBg.getContext('2d'); c.lineJoin = c.lineCap = 'round';
  const path = () => {
    c.beginPath(); for (let i = 0; i < N; i++) { const [a, b] = mw(pts[i].x, pts[i].z); i ? c.lineTo(a, b) : c.moveTo(a, b); } c.closePath();
    for (const f of forkSegs) for (let k = 0; k < f.n; k += 3) { const q = pts[f.s + k], [a, b] = mw(q.x, q.z); k ? c.lineTo(a, b) : c.moveTo(a, b); }
  };
  path(); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 16; c.stroke();
  path(); c.strokeStyle = '#33414b'; c.lineWidth = 10; c.stroke();
  const [sx, sy] = mw(pts[0].x, pts[0].z);                       // линия старта
  c.fillStyle = '#fff'; c.fillRect(sx - 12, sy - 2, 24, 4);
}
function drawMini() {
  mini.clearRect(0, 0, MS, MS); mini.drawImage(miniBg, 0, 0);
  const dot = (x, z, h, color, big) => {
    const [a, b] = mw(x, z), r = big ? 11 : 8;
    mini.fillStyle = color; mini.strokeStyle = '#fff'; mini.lineWidth = big ? 4 : 3;
    mini.beginPath(); mini.arc(a, b, r, 0, 7); mini.fill(); mini.stroke();
    if (big) {                                         // стрелка направления у своей машины
      const dx = -Math.sin(h), dy = -Math.cos(h);
      mini.beginPath(); mini.moveTo(a + dx * (r + 12), b + dy * (r + 12));
      mini.lineTo(a + dx * (r + 1) - dy * 7, b + dy * (r + 1) + dx * 7); mini.lineTo(a + dx * (r + 1) + dy * 7, b + dy * (r + 1) - dx * 7);
      mini.closePath(); mini.fillStyle = '#fff'; mini.fill();
    }
  };
  for (const r of remotes.values()) if (r.mesh) dot(r.mesh.group.position.x, r.mesh.group.position.z, 0, hex(SLOT_COLORS[r.slot]), false);
  for (const p of players) dot(p.S.x, p.S.z, p.S.h, race.phase === 'solo' ? hex(p.CAR.color) : hex(SLOT_COLORS[p.k === curK ? race.slot : p.slot]), p.k === 0 || players.length > 1);
  const inRace = (race.phase === 'count' || race.phase === 'race') && players.length === 1 && race.total > 1;
  setTxt($('miniPlace'), inRace ? `Место ${players[0].place} из ${race.total}` : '');
}
setInterval(drawMini, 50);                              // 20 раз в секунду хватает

requestAnimationFrame(frame);
layoutHud();
window.debug = { bgm, LT, forkSegs, pads, MAPI, acceptPlayer, gotRoom, players, setLocals, withPlayer, TEST, S, phone, input, pts, N, nearest, trackLength, trees, CAR, CARS, selectCar, marks, net, race, remotes, hostStart, gameId, sound, gotState, get markI() { return markI; }, get best() { return best; }, step, get simTime() { return simTime; }, advance: () => { simTime += STEP; } };
