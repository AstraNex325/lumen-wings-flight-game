// Lumen Wings — game shell: menu, sortie logic, input, persistence,
// achievements, screenshot staging. Rendering lives in render.js, the
// pure flight/course maths in sim.js, catalogue data in data.js.

import { BIOMES, AIRCRAFT, MODES, SORTIE_MODES, MISSIONS, ACHIEVEMENTS, biomeById, aircraftById, modeById } from './data.js';
import { clamp, buildCourse, startPose, newFlight, stepFlight, ringCrossing, landingScore, cargoScore, starsFor, groundAt, RUNWAY } from './sim.js';
import { Renderer } from './render.js';
import { SoundBank } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const renderer = new Renderer(canvas);
const sound = new SoundBank();
renderer.resize();
addEventListener('resize', () => renderer.resize());

// ---- persistence ---------------------------------------------------------
const SAVE_KEY = 'lumen-wings-v1';
let save = { stars: {}, achievements: {}, stats: { flights: 0, rings: 0, centres: 0, mail: 0, landings: 0, seconds: 0, bestCombo: 0 } };
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) save = { ...save, ...JSON.parse(raw) };
} catch { /* private mode: play unsaved */ }
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* ignore */ }
}
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 3400);
}
function unlock(id) {
  if (save.achievements[id]) return;
  const ach = ACHIEVEMENTS.find((a) => a.id === id);
  if (!ach) return;
  save.achievements[id] = Date.now();
  persist();
  toast(`🏆 Achievement — ${ach.name}`);
  sound.fanfare();
}

// ---- menu ----------------------------------------------------------------
let freeAircraft = 'albatross';
let freeBiome = 'alpine';
function starsText(n) { return '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n); }
function buildMenu() {
  $('modeGrid').innerHTML = SORTIE_MODES.map((m) => `
    <button class="card" data-mode="${m.id}">
      <span class="icon">${m.icon}</span><b>${m.name}</b>
      <span>${m.goal}</span><span>${m.detail}</span>
      <span class="meta">${biomeById(m.biome).name} · ${aircraftById(m.aircraft).name}</span>
    </button>`).join('');
  document.querySelectorAll('[data-mode]').forEach((el) =>
    el.addEventListener('click', () => {
      const m = modeById(el.dataset.mode);
      if (m.id === 'free') startSortie({ mode: m.id, biome: freeBiome, aircraft: freeAircraft, count: m.count });
      else startSortie({ mode: m.id, biome: m.biome, aircraft: m.aircraft, count: m.count });
    }));
  $('missionList').innerHTML = MISSIONS.map((m, i) => {
    const unlocked = i === 0 || (save.stars[i - 1] || 0) > 0;
    return `<button class="mission" data-mission="${i}" ${unlocked ? '' : 'disabled'}>
      <span><b>${i + 1}. ${m.name}</b><span>${m.brief} · ${biomeById(m.biome).name} · ${aircraftById(m.aircraft).name}</span></span>
      <span class="stars">${unlocked ? starsText(save.stars[i] || 0) : '🔒'}</span></button>`;
  }).join('');
  document.querySelectorAll('[data-mission]').forEach((el) =>
    el.addEventListener('click', () => {
      const i = Number(el.dataset.mission), m = MISSIONS[i];
      startSortie({ mode: m.mode, biome: m.biome, aircraft: m.aircraft, count: m.count, mission: i });
    }));
  $('aircraftRow').innerHTML = AIRCRAFT.map((a) =>
    `<button class="chip ${a.id === freeAircraft ? 'sel' : ''}" data-ac="${a.id}">${a.name}<small>${a.blurb}</small></button>`).join('');
  document.querySelectorAll('[data-ac]').forEach((el) =>
    el.addEventListener('click', () => { freeAircraft = el.dataset.ac; buildMenu(); }));
  $('biomeRow').innerHTML = BIOMES.map((b) =>
    `<button class="chip ${b.id === freeBiome ? 'sel' : ''}" data-bi="${b.id}">${b.name}<small>${b.blurb}</small></button>`).join('');
  document.querySelectorAll('[data-bi]').forEach((el) =>
    el.addEventListener('click', () => { freeBiome = el.dataset.bi; buildMenu(); }));
  const st = save.stats;
  const starTotal = Object.values(save.stars).reduce((a, b) => a + b, 0);
  $('logbook').textContent =
    `Flights ${st.flights} · Rings ${st.rings} (centres ${st.centres}) · Mail delivered ${st.mail} · ` +
    `Landings ${st.landings} · Best combo ×${Math.max(1, st.bestCombo)} · ` +
    `Campaign stars ${starTotal}/36 · Flight time ${Math.floor(st.seconds / 60)} min`;
  $('achGrid').innerHTML = ACHIEVEMENTS.map((a) =>
    `<div class="${save.achievements[a.id] ? 'got' : ''}"><b>${save.achievements[a.id] ? '🏆' : '☆'} ${a.name}</b>${a.desc}</div>`).join('');
}

// ---- sortie state ----------------------------------------------------------
let S = null; // active sortie
let screen = 'menu'; // menu | flying | paused | results | help
let prevScreen = 'menu';

function bannerFor() {
  if (!S) return '';
  if (S.bannerOverride) return S.bannerOverride;
  const m = modeById(S.mode);
  const done = S.course.filter((p) => p.done).length;
  const total = S.course.length;
  if (S.mode === 'landing') return `HARBOR LANDING · RUNWAY 36 · ${S.landed ? 'TOUCHDOWN' : 'FINAL APPROACH'}`;
  const noun = { rings: 'RING', courier: 'MAIL PAD', canyon: 'GATE', storm: 'BEACON GATE', free: 'SKY ORB' }[S.mode] || 'TARGET';
  const label = S.mission !== undefined ? MISSIONS[S.mission].name.toUpperCase() : m.name.toUpperCase();
  return `${label} · ${noun} ${Math.min(done + 1, total)}/${total}`;
}

function startSortie(cfg) {
  sound.ensure();
  const biome = biomeById(cfg.biome);
  const aircraft = aircraftById(cfg.aircraft);
  const course = buildCourse(cfg.mode, cfg.biome, cfg.count || modeById(cfg.mode).count || 8);
  const pose = startPose(cfg.mode, course);
  const flight = newFlight(aircraft, pose);
  if (cfg.mode === 'landing') { flight.gear = true; flight.flaps = true; flight.throttle = 0.42; flight.speed = aircraft.cruise * 0.72; }
  S = {
    ...cfg, biome, aircraft, course, flight,
    targetIdx: 0, score: 0, combo: 1, maxCombo: 1, elapsed: 0, time: 0,
    message: '', messageT: 0, popup: null, cargo: [], trail: [],
    camera: 'chase', landed: false, finished: false, crates: cfg.count || 6,
    prev: { ...flight }, wind: cfg.mode === 'storm' ? { x: 7, z: -4 } : cfg.mode === 'courier' ? { x: 4.5, z: 2 } : { x: 0, z: 0 },
    lightning: 0, lightningT: 2.5, centres: 0, ringsHit: 0, mailHit: 0, orbs: 0,
    maxScore: Math.max(600, course.length * 320),
  };
  screen = 'flying';
  for (const id of ['menu', 'help', 'pause', 'results']) $(id).classList.add('hidden');
  showMessage(cfg.mission !== undefined ? MISSIONS[cfg.mission].brief : modeById(cfg.mode).goal, 4.2);
}
function showMessage(text, secs = 3) { if (S) { S.message = text; S.messageT = secs; } }
function showPopup(text, colour) { if (S) S.popup = { text, colour, t: 0 }; }
function addScore(points, label, colour) {
  const total = Math.round(points * (S.combo > 1 ? 1 + (S.combo - 1) * 0.25 : 1));
  S.score += total;
  showPopup(`${label} +${total}${S.combo > 1 ? ` · COMBO ×${S.combo}` : ''}`, colour);
  return total;
}

function finishSortie(reason) {
  if (!S || S.finished) return;
  S.finished = true;
  screen = 'results';
  save.stats.flights++;
  save.stats.seconds += Math.round(S.elapsed);
  save.stats.bestCombo = Math.max(save.stats.bestCombo, S.maxCombo);
  const par = S.mission !== undefined ? MISSIONS[S.mission].par : 240;
  const ratio = clamp(S.score / S.maxScore, 0, 1.2);
  const stars = reason === 'complete' || reason === 'landed' ? starsFor(ratio, S.elapsed / par) : 0;
  if (S.mission !== undefined && stars > (save.stars[S.mission] || 0)) save.stars[S.mission] = stars;
  unlock('first-flight');
  if (S.mode === 'storm' && reason === 'complete') unlock('storm-clear');
  if (S.mode === 'canyon' && reason === 'complete') unlock('canyon-clear');
  if (S.orbs >= 14) unlock('orbs-14');
  const starred = Object.values(save.stars).filter((v) => v > 0).length;
  if (starred >= 6) unlock('campaign-6');
  if (starred >= 12) unlock('campaign-12');
  if (save.stats.seconds >= 600) unlock('hours-1');
  persist();
  const titles = {
    complete: 'Sortie complete — well flown!',
    landed: S.landing ? `Touchdown ${S.landing.score}/1000 · Grade ${S.landing.grade}` : 'Down safely',
    crashed: 'The club will send a truck…',
    ditched: 'A wet arrival. The boat crew waves.',
  };
  $('resultKicker').textContent = S.mission !== undefined
    ? `Campaign ${S.mission + 1}/12 · ${MISSIONS[S.mission].name}` : modeById(S.mode).name;
  $('resultGrade').textContent = S.landing && reason === 'landed' ? S.landing.grade : starsText(stars);
  $('resultTitle').textContent = titles[reason] || 'Sortie over';
  $('resultBody').textContent = S.landing && reason === 'landed'
    ? S.landing.notes.join(' · ') + '.'
    : reason === 'complete'
      ? `Every objective done over ${S.biome.name} in the ${S.aircraft.name}.`
      : 'Hull spent — the next flight is a fresh aircraft and a fresh sky.';
  const mm = Math.floor(S.elapsed / 60), ss = Math.floor(S.elapsed % 60);
  $('resultStats').textContent =
    `Score ${Math.round(S.score)} · Time ${mm}:${String(ss).padStart(2, '0')} · Best combo ×${S.maxCombo} · ` +
    `Fuel ${Math.round(S.flight.fuel)}% · Hull ${Math.round(S.flight.hull)}`;
  $('nextBtn').style.display = S.mission !== undefined && S.mission < 11 && stars > 0 ? '' : 'none';
  $('results').classList.remove('hidden');
  sound.update(0, 0, false);
  if (reason === 'complete' || reason === 'landed') sound.fanfare();
}

// ---- input -----------------------------------------------------------------
const keys = {};
let mouseSteer = null;
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.repeat) return;
  sound.ensure();
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyH') toggleHelp();
  if (!S) return;
  if (screen === 'flying') {
    if (e.code === 'KeyG') { S.flight.gear = !S.flight.gear; showMessage(S.flight.gear ? 'GEAR DOWN — three greens' : 'GEAR UP', 1.6); }
    if (e.code === 'KeyF') { S.flight.flaps = !S.flight.flaps; showMessage(S.flight.flaps ? 'FLAPS DOWN' : 'FLAPS UP', 1.6); }
    if (e.code === 'KeyB') S.flight.brake = !S.flight.brake;
    if (e.code === 'KeyC') S.camera = S.camera === 'chase' ? 'cockpit' : 'chase';
    if (e.code === 'Space') dropCargo();
    if (e.code === 'KeyP') pauseGame();
    if (e.code === 'KeyR') restart();
    if (e.code === 'Escape') toMenu();
  } else if (screen === 'paused') {
    if (e.code === 'KeyP' || e.code === 'Enter') resumeGame();
    if (e.code === 'KeyR') restart();
    if (e.code === 'Escape') toMenu();
  } else if (screen === 'results') {
    if (e.code === 'KeyR' || e.code === 'Enter') restart();
    if (e.code === 'Escape') toMenu();
  }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('pointerdown', (e) => { mouseSteer = { x: e.clientX, y: e.clientY }; sound.ensure(); });
addEventListener('pointermove', (e) => { if (mouseSteer) mouseSteer = { x: e.clientX, y: e.clientY, active: true }; });
addEventListener('pointerup', () => { mouseSteer = null; });

function toggleMute() {
  sound.ensure();
  sound.setMuted(!sound.muted);
  $('muteBtn').textContent = sound.muted ? 'Sound: off (M)' : 'Sound: on (M)';
  toast(sound.muted ? 'Sound off' : 'Sound on');
}
function toggleHelp() {
  if (screen === 'help') {
    $('help').classList.add('hidden');
    screen = prevScreen;
    if (screen === 'menu') $('menu').classList.remove('hidden');
  } else {
    prevScreen = screen;
    screen = 'help';
    $('help').classList.remove('hidden');
  }
}
function pauseGame() {
  screen = 'paused';
  $('pauseInfo').textContent = `${bannerFor()} · Score ${Math.round(S.score)} · ${S.aircraft.name} over ${S.biome.name}`;
  $('pause').classList.remove('hidden');
  sound.update(0, 0, false);
}
function resumeGame() { screen = 'flying'; $('pause').classList.add('hidden'); }
function restart() {
  if (!S) return;
  const { mode, biome, aircraft, count, mission } = S;
  startSortie({ mode, biome: biome.id, aircraft: aircraft.id, count, mission });
}
function toMenu() {
  screen = 'menu';
  S = null;
  for (const id of ['help', 'pause', 'results']) $(id).classList.add('hidden');
  buildMenu();
  $('menu').classList.remove('hidden');
  sound.update(0, 0, false);
}
function dropCargo() {
  if (!S || S.mode !== 'courier') {
    if (S && S.aircraft.kind === 'biplane') showPopup('SMOKE ON ✦', '#ffffff');
    return;
  }
  if (S.crates <= 0) { showMessage('OUT OF MAIL CRATES', 2); return; }
  S.crates--;
  const f = S.flight;
  S.cargo.push({
    x: f.x, y: f.y - 3, z: f.z,
    vx: Math.sin(f.heading) * f.speed * 0.92, vy: f.vy, vz: Math.cos(f.heading) * f.speed * 0.92,
  });
  showMessage(`CRATE AWAY · ${S.crates} LEFT`, 1.8);
}

$('quickBtn').addEventListener('click', () => startSortie({ mode: 'rings', biome: 'coast', aircraft: 'vandal', count: 12 }));
$('helpBtn').addEventListener('click', toggleHelp);
$('helpClose').addEventListener('click', toggleHelp);
$('muteBtn').addEventListener('click', toggleMute);
$('resumeBtn').addEventListener('click', resumeGame);
$('restartBtn').addEventListener('click', restart);
$('quitBtn').addEventListener('click', toMenu);
$('againBtn').addEventListener('click', restart);
$('menuBtn').addEventListener('click', toMenu);
$('nextBtn').addEventListener('click', () => {
  if (!S || S.mission === undefined) return;
  const i = Math.min(11, S.mission + 1), m = MISSIONS[i];
  startSortie({ mode: m.mode, biome: m.biome, aircraft: m.aircraft, count: m.count, mission: i });
});

// ---- per-frame update --------------------------------------------------------
function update(dt) {
  if (!S || screen !== 'flying') return;
  const f = S.flight;
  S.elapsed += dt;
  S.time += dt;
  S.prev = { x: f.x, y: f.y, z: f.z };
  let pitchIn = 0, rollIn = 0, thr = 0;
  if (keys.ArrowDown || keys.KeyS) pitchIn += 1;
  if (keys.ArrowUp || keys.KeyW) pitchIn -= 1;
  if (keys.ArrowLeft || keys.KeyA) rollIn -= 1;
  if (keys.ArrowRight || keys.KeyD) rollIn += 1;
  if (keys.ShiftLeft || keys.ShiftRight) thr += 0.55;
  if (keys.ControlLeft || keys.ControlRight) thr -= 0.55;
  if (mouseSteer && mouseSteer.active) {
    rollIn += clamp((mouseSteer.x - innerWidth / 2) / (innerWidth * 0.32), -1, 1);
    pitchIn += clamp((mouseSteer.y - innerHeight / 2) / (innerHeight * 0.32), -1, 1);
  }
  if (S.shot) { // deterministic screenshot staging: hold pose, fly straight
    pitchIn = S.shot.pitch; rollIn = S.shot.roll; thr = 0;
    f.throttle = S.shot.throttle;
  }
  stepFlight(f, S.aircraft, S.biome.id, { pitch: pitchIn, roll: rollIn, throttleDelta: thr }, dt, S.wind);
  if (S.shot) { f.roll = S.shot.roll * 1.02; f.pitch = S.shot.pitch * 0.4; }

  // Trail for contrail/smoke.
  S.trail.push({ x: f.x - Math.sin(f.heading) * 9, y: f.y - 1, z: f.z - Math.cos(f.heading) * 9 });
  if (S.trail.length > 42) S.trail.shift();

  // Storm lightning.
  if (S.biome.storm) {
    S.lightningT -= dt;
    if (S.lightningT <= 0) { S.lightning = 1; S.lightningT = 2.2 + Math.random() * 4; sound.thunder(); }
    S.lightning = Math.max(0, S.lightning - dt * 3.2);
  }

  // Objectives.
  const target = S.course[S.targetIdx];
  if (target && !S.shot) {
    if (target.kind === 'ring') {
      const hit = ringCrossing(S.prev, f, target);
      if (hit === 'centre' || hit === 'rim') {
        target.done = true;
        S.ringsHit++;
        save.stats.rings++;
        if (hit === 'centre') { S.centres++; save.stats.centres++; }
        S.combo = Math.min(9, S.combo + 1);
        S.maxCombo = Math.max(S.maxCombo, S.combo);
        addScore(hit === 'centre' ? 300 : 120, hit === 'centre' ? 'CENTRE HIT' : 'RING', hit === 'centre' ? '#ffd98a' : '#a8ecf2');
        sound.chime(hit === 'centre');
        if (save.stats.rings >= 10) unlock('ring-10');
        if (save.stats.rings >= 50) unlock('ring-50');
        if (save.stats.centres >= 5) unlock('centre-5');
        if (S.combo >= 6) unlock('combo-6');
        persist();
        S.targetIdx++;
        if (S.targetIdx >= S.course.length) finishSortie('complete');
      } else if (hit === 'miss') {
        S.combo = 1;
        showPopup('MISSED THE RING', '#ffb3a0');
        showMessage('Circle back — the amber ring is still waiting', 2.6);
      }
    } else if (target.kind === 'orb') {
      const d = Math.hypot(f.x - target.x, f.y - target.y, f.z - target.z);
      if (d < target.r + 14) {
        target.done = true;
        S.orbs++;
        S.combo = Math.min(9, S.combo + 1);
        S.maxCombo = Math.max(S.maxCombo, S.combo);
        addScore(150, 'SKY ORB', '#ffe98a');
        sound.chime(false);
        S.targetIdx++;
        if (S.targetIdx >= S.course.length) finishSortie('complete');
      }
    }
  }
  // Cargo physics.
  for (const c of S.cargo) {
    c.vy -= 22 * dt;
    c.vx += (S.wind.x - c.vx) * dt * 0.35;
    c.vz += (S.wind.z - c.vz) * dt * 0.35;
    c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
    const gy = groundAt(S.biome.id, c.x, c.z);
    if (c.y <= gy + 1 && !c.landed) {
      c.landed = true; c.y = gy + 1;
      const pad = S.course[S.targetIdx];
      if (pad && pad.kind === 'pad') {
        const dist = Math.hypot(c.x - pad.x, c.z - pad.z);
        const pts = cargoScore(dist);
        pad.done = true;
        S.mailHit++;
        save.stats.mail++;
        if (dist <= 15) unlock('bullseye');
        if (save.stats.mail >= 6) unlock('mail-6');
        S.combo = dist <= 46 ? Math.min(9, S.combo + 1) : 1;
        S.maxCombo = Math.max(S.maxCombo, S.combo);
        addScore(pts, dist <= 15 ? 'BULLSEYE DROP' : `DELIVERED ${Math.round(dist)} m`, '#ffd98a');
        sound.chime(dist <= 46);
        persist();
        S.targetIdx++;
        if (S.targetIdx >= S.course.length) finishSortie('complete');
        else if (S.crates <= 0 && S.cargo.every((k) => k.landed)) finishSortie('complete');
      }
    }
  }
  S.cargo = S.cargo.filter((c) => !c.landed || S.time - (c.at || 0) < 999);
  // Landing / crash.
  const gy = groundAt(S.biome.id, f.x, f.z);
  if (f.onGround && !S.landed && S.elapsed > 1.5) {
    const onRunway = Math.abs(f.x - RUNWAY.x) < 60 && Math.abs(f.z - RUNWAY.z) < RUNWAY.length / 2 + 60;
    if (S.mode === 'landing' && onRunway) {
      S.landed = true;
      S.landing = landingScore({ ...f, vy: S.prevVy ?? f.vy });
      S.score += S.landing.score;
      save.stats.landings++;
      if (S.landing.score >= 900) unlock('landing-s');
      if (save.stats.landings >= 3) unlock('landing-3');
      persist();
      sound.thud();
      showMessage(`TOUCHDOWN ${S.landing.score}/1000`, 3);
      setTimeout(() => finishSortie('landed'), 1600);
    } else if (f.hull <= 0) {
      finishSortie(gy <= 1 ? 'ditched' : 'crashed');
    } else if (!onRunway && f.speed < 14) {
      showMessage('Down in the rough — throttle up to take off again', 3);
    }
  }
  if (f.hull <= 0 && !f.onGround) finishSortie('crashed');
  S.prevVy = f.vy;
  if (S.messageT > 0) { S.messageT -= dt; if (S.messageT <= 0) S.message = ''; }
  if (S.popup) { S.popup.t += dt; if (S.popup.t > 1.5) S.popup = null; }
  sound.update(f.throttle, f.speed / S.aircraft.cruise, true);
}

function renderState() {
  const target = S.course[S.targetIdx] || null;
  let bearing = null;
  if (target) {
    bearing = ((Math.atan2(target.x - S.flight.x, target.z - S.flight.z) * 180 / Math.PI) + 360) % 360;
  }
  return {
    biome: S.biome, aircraft: S.aircraft, flight: S.flight, course: S.course,
    targetIdx: S.targetIdx, target, targetBearing: bearing,
    banner: bannerFor(), score: S.score, combo: S.combo, elapsed: S.elapsed,
    time: S.time, message: S.message, popup: S.popup, cargo: S.cargo, trail: S.trail,
    camera: S.camera, wind: S.wind, lightning: S.lightning,
  };
}

// Menu backdrop: a slow scenic orbit so the menu sits over live scenery.
let menuT = 0;
function menuBackdrop(dt) {
  menuT += dt;
  const heading = menuT * 0.045 + 0.6;
  const flight = {
    x: Math.sin(menuT * 0.045) * 900 - 200, y: 330 + Math.sin(menuT * 0.3) * 24,
    z: Math.cos(menuT * 0.045) * 900 - 500, heading: heading + Math.PI / 2,
    pitch: 0.02, roll: 0.34, speed: 66, throttle: 0.7, gear: false, flaps: false,
    brake: false, fuel: 88, hull: 100, vy: 0, stalled: false,
  };
  const course = buildCourse('rings', 'coast', 12);
  renderer.draw({
    biome: biomeById('coast'), aircraft: aircraftById('kestrel'), flight, course,
    targetIdx: 2, target: course[2], targetBearing: null,
    banner: 'LUMEN WINGS · PORT LUMEN', score: 0, combo: 1, elapsed: menuT,
    time: menuT, message: '', popup: null, cargo: [], trail: [],
    camera: 'chase', wind: { x: 0, z: 0 }, lightning: 0,
  });
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (screen === 'flying') { update(dt); renderer.draw(renderState()); }
  else if (screen === 'menu' || screen === 'help') menuBackdrop(dt);
  else if (S) renderer.draw(renderState());
  requestAnimationFrame(frame);
}

// ---- screenshot staging (?shot=coast|canyon|dusk|alpine) -------------------
function stageShot(name) {
  const shots = {
    coast: () => {
      startSortie({ mode: 'rings', biome: 'coast', aircraft: 'kestrel', count: 12 });
      const f = S.flight;
      f.x = -610; f.y = 302; f.z = -760; f.heading = 0.56; f.speed = 64;
      S.course = [
        { kind: 'ring', x: -420, y: 320, z: -560, heading: 0.62, r: 36, done: true },
        { kind: 'ring', x: -150, y: 338, z: -240, heading: 0.62, r: 38, done: false },
        { kind: 'ring', x: 330, y: 360, z: 330, heading: 0.62, r: 36, done: false },
        { kind: 'ring', x: 760, y: 330, z: 760, heading: 0.9, r: 36, done: false },
      ];
      S.targetIdx = 1; S.score = 2450; S.combo = 5; S.elapsed = 74;
      S.shot = { pitch: 0.05, roll: 0.32, throttle: 0.78 };
      S.bannerOverride = 'RING RACE · RING 4/12'; showPopup('CENTRE HIT +475 · COMBO ×5', '#ffd98a'); S.popup.t = -0.9;
      showMessage('', 0);
    },
    canyon: () => {
      startSortie({ mode: 'canyon', biome: 'canyon', aircraft: 'firefly', count: 10 });
      const f = S.flight;
      f.x = 260; f.y = 252; f.z = 760; f.heading = Math.PI + 0.14; f.speed = 58;
      S.course = [
        { kind: 'ring', x: 40, y: 225, z: 560, heading: Math.PI, r: 36, done: true },
        { kind: 'ring', x: 150, y: 282, z: 190, heading: Math.PI, r: 38, done: false },
        { kind: 'ring', x: -60, y: 248, z: -320, heading: Math.PI, r: 38, done: false },
        { kind: 'ring', x: -40, y: 230, z: -860, heading: Math.PI, r: 36, done: false },
      ];
      S.targetIdx = 1; S.score = 1980; S.combo = 6; S.elapsed = 96;
      S.shot = { pitch: 0.02, roll: -0.4, throttle: 0.82 };
      S.bannerOverride = 'CANYON SLALOM · GATE 5/10'; showPopup('CENTRE HIT +525 · COMBO ×6', '#ffd98a'); S.popup.t = -0.9;
      showMessage('', 0);
    },
    dusk: () => {
      startSortie({ mode: 'landing', biome: 'harbor', aircraft: 'kestrel', count: 1 });
      const f = S.flight;
      f.x = RUNWAY.x - 430; f.y = 186; f.z = RUNWAY.z - 1180; f.heading = 0.10; f.speed = 46;
      f.gear = true; f.flaps = true; f.throttle = 0.4;
      S.score = 0; S.combo = 1; S.elapsed = 118;
      S.shot = { pitch: -0.06, roll: 0.3, throttle: 0.4 };
      showMessage('ON GLIDE SLOPE — runway lights ahead', 99);
    },
    alpine: () => {
      startSortie({ mode: 'free', biome: 'alpine', aircraft: 'albatross', count: 14 });
      const f = S.flight;
      f.x = -880; f.y = 600; f.z = -980; f.heading = 0.66; f.speed = 52;
      S.course = [
        { kind: 'orb', x: -330, y: 540, z: -430, r: 42, done: true },
        { kind: 'orb', x: -420, y: 655, z: -520, r: 42, done: false },
        { kind: 'orb', x: 260, y: 660, z: 260, r: 42, done: false },
        { kind: 'orb', x: 940, y: 560, z: 860, r: 42, done: false },
      ];
      S.targetIdx = 1; S.score = 1650; S.combo = 4; S.elapsed = 132;
      S.shot = { pitch: 0.1, roll: -0.38, throttle: 0.55 };
      S.bannerOverride = 'FREE FLIGHT · SKY ORB 7/14'; showPopup('SKY ORB +225 · COMBO ×4', '#ffe98a'); S.popup.t = -0.9;
      showMessage('', 0);
    },
  };
  if (shots[name]) {
    shots[name]();
    S.time = 12.4; // pleasant cloud/light phase
    window.__shotReady = true;
  }
}

buildMenu();
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) stageShot(shotParam);
window.__lumen = { startSortie, get state() { return S; }, get screen() { return screen; }, MODES, MISSIONS, BIOMES, AIRCRAFT, ACHIEVEMENTS };
requestAnimationFrame(frame);
