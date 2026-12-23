// Звуки без файлов: всё синтезируется через Web Audio.
// Браузер разрешает звук только после первого нажатия клавиши или клика, поэтому запускаемся по ним.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return { update() {}, shift() {}, hit() {}, beep() {}, toggle() { return false; }, get on() { return false; }, get ready() { return true; }, unlock() {} };
  const ctx = new AC();
  let on = true;
  try { on = localStorage.getItem('sound') !== 'off'; } catch {}

  const master = ctx.createGain(); master.gain.value = on ? 0.6 : 0;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);

  const unlock = () => { if (ctx.state !== 'running') ctx.resume(); };
  addEventListener('keydown', unlock); addEventListener('pointerdown', unlock);

  // Белый шум для шин, снега и ветра
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  function noiseLayer(type, freq, q) {
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f).connect(g).connect(master); src.start();
    return { f, g };
  }

  // Мотор: два пилообразных генератора и квадратный на октаву выше, через фильтр
  const engGain = ctx.createGain(); engGain.gain.value = 0;
  const engFilter = ctx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.Q.value = 2;
  engFilter.connect(engGain).connect(master);
  const oscs = [['sawtooth', 1, 0.5], ['sawtooth', 0.5, 0.7], ['square', 2, 0.12]].map(([type, mul, vol]) => {
    const o = ctx.createOscillator(); o.type = type;
    const g = ctx.createGain(); g.gain.value = vol;
    o.connect(g).connect(engFilter); o.start();
    return { o, mul };
  });

  // Мотор из записей: две петли (низкие и высокие обороты), тон по оборотам, плавный переход между ними.
  // Включается, если у машины есть engineSound: { low, high } (пути к файлам); иначе звучит синтезатор.
  let spec = null, samp = null;
  const bufs = new Map();
  const loadBuf = url => {
    if (!bufs.has(url)) bufs.set(url, fetch(url).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)));
    return bufs.get(url);
  };
  function stopSamp() { if (samp) { for (const k of ['low', 'high']) { try { samp[k].src.stop(); } catch {} samp[k].g.disconnect(); } samp = null; } }
  function setEngine(sp) {
    spec = sp; stopSamp();
    if (!sp) return;
    Promise.all([loadBuf(sp.low), loadBuf(sp.high)]).then(([lo, hi]) => {
      if (spec !== sp) return;
      const mk = b => { const src = ctx.createBufferSource(); src.buffer = b; src.loop = true; const g = ctx.createGain(); g.gain.value = 0; src.connect(g).connect(master); src.start(); return { src, g }; };
      samp = { low: mk(lo), high: mk(hi) };
    }).catch(e => { console.warn('Звук мотора не загрузился, остаётся синтезатор:', e); spec = null; });
  }
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  const tyre = noiseLayer('bandpass', 1500, 5);   // визг шин в заносе
  const snow = noiseLayer('lowpass', 450, 1);     // хруст снега
  const wind = noiseLayer('lowpass', 700, 0.7);   // ветер на скорости

  const GEARS = [0, 0.16, 0.32, 0.5, 0.72, 1];    // границы передач как доля макс. скорости
  let rpm = 0.2;
  const set = (p, v, t = 0.06) => p.setTargetAtTime(v, ctx.currentTime, t);

  return {
    get on() { return on; },
    get ready() { return ctx.state === 'running'; },
    unlock,
    toggle() {
      on = !on; set(master.gain, on ? 0.6 : 0, 0.05);
      try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch {}
      return on;
    },
    // v скорость м/с, top макс. скорость, gas 0..1, slip угол заноса, off на снегу, brake 0..1
    update({ v, top, gas, slip, off, brake, rpm: rn, gear: gr, cut, engineSound }) {
      if (ctx.state !== 'running') return;
      if ((engineSound || null) !== spec) setEngine(engineSound || null);
      const s = clamp(Math.abs(v) / top, 0, 1);
      let gear = 1; while (gear < GEARS.length - 1 && s > GEARS[gear]) gear++;
      const lo = GEARS[gear - 1], hi = GEARS[gear];
      let target = 0.25 + 0.75 * clamp((s - lo) / (hi - lo), 0, 1);
      if (s < 0.02) target = 0.18 + gas * 0.5;       // стоим: холостые, газ даёт перегазовку
      if (rn != null) { target = 0.15 + 0.85 * rn; gear = gr > 0 ? gr : 1; }   // настоящие обороты и передача из игры
      rpm += (target - rpm) * (rn != null ? 0.4 : 0.25);
      const f = 38 + rpm * 110 + gear * 6;
      for (const { o, mul } of oscs) set(o.frequency, f * mul, 0.03);
      set(engFilter.frequency, 250 + rpm * 900 + gas * 900);
      set(engGain.gain, samp ? 0 : cut ? 0.03 : 0.12 + gas * 0.12 + rpm * 0.05, cut ? 0.01 : 0.06);   // при переключении звук на миг проваливается
      if (samp) {
        const x = smooth(0.3, 0.7, rpm), vol = (0.5 + gas * 0.4 + rpm * 0.1) * (cut ? 0.15 : 1);
        set(samp.low.g.gain, vol * (1 - x), cut ? 0.01 : 0.05); set(samp.high.g.gain, vol * x * 1.2, cut ? 0.01 : 0.05);
        set(samp.low.src.playbackRate, 0.8 + rpm * 1.0, 0.04); set(samp.high.src.playbackRate, 0.85 + rpm * 0.5, 0.04);
      }

      const skid = Math.abs(v) > 4 ? clamp((slip - 0.1) * 3, 0, 1) + 0 : 0;
      set(tyre.g.gain, off ? 0 : clamp(skid, 0, 1) * 0.35);
      set(tyre.f.frequency, 1200 + clamp(Math.abs(v) * 15, 0, 600));
      set(snow.g.gain, off ? clamp(Math.abs(v) / 15, 0, 1) * 0.5 : 0);
      set(wind.g.gain, s * s * 0.25);
    },
    // Переключение передачи: короткий «пшик» и щелчок
    shift(d) {
      if (ctx.state !== 'running') return;
      set(wind.g.gain, d > 0 ? 0.3 : 0.18, 0.005);
      set(tyre.g.gain, 0.05, 0.005);
    },
    // Удар о дерево, strength 0..1
    hit(strength) {
      if (ctx.state !== 'running') return;
      const src = ctx.createBufferSource(); src.buffer = noise;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
      const g = ctx.createGain(), t = ctx.currentTime;
      g.gain.setValueAtTime(0.9 * clamp(strength, 0.2, 1), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      src.connect(f).connect(g).connect(master); src.start(t, Math.random()); src.stop(t + 0.4);
    },
    // Сигнал обратного отсчёта: high = «Старт!»
    beep(high) {
      if (ctx.state !== 'running') return;
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.type = 'sine'; o.frequency.value = high ? 880 : 440;
      g.gain.setValueAtTime(0.4, t); g.gain.exponentialRampToValueAtTime(0.001, t + (high ? 0.6 : 0.25));
      o.connect(g).connect(master); o.start(t); o.stop(t + 0.7);
    },
  };
}
