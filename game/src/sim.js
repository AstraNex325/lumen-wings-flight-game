// Lumen Wings — pure simulation: analytic heightfields, flight model,
// course generation and scoring. No DOM, so node tests import it directly.

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;

export function hash2(x, y) {
  let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(
    lerp(hash2(xi, yi), hash2(xi + 1, yi), u),
    lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v);
}
function fbm(x, y, oct = 4) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += amp * noise(x * f, y * f); amp *= 0.5; f *= 2.03; }
  return s;
}
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// World layout shared by every biome: coast runs roughly north-south at
// x≈-500 (water to the west), Port Lumen town around origin, runway on the
// flat south of town heading north, river gorge meandering east.
export const TOWN = { x: 0, z: 0, r: 620 };
export const RUNWAY = { x: 420, z: -1250, heading: 0, length: 900, width: 46 };
export const LIGHTHOUSE = { x: -560, z: 520 };

export function terrainHeight(biomeId, x, z) {
  const dTown = Math.hypot(x - TOWN.x, z - TOWN.z);
  let h;
  switch (biomeId) {
    case 'canyon': {
      const riverX = 260 * Math.sin(z * 0.0011) + 120 * Math.sin(z * 0.0031);
      const dRiver = Math.abs(x - riverX);
      const mesa = Math.floor(fbm(x * 0.00045 + 9, z * 0.00045, 3) * 4) / 4;
      h = 40 + mesa * 230 + fbm(x * 0.0016, z * 0.0016, 3) * 60;
      h = lerp(-6, h, smoothstep(90, 420, dRiver)); // carve the gorge
      break;
    }
    case 'alpine': {
      const ridge = Math.pow(fbm(x * 0.00055 + 4, z * 0.00055, 4), 1.6);
      h = -30 + ridge * 780 + fbm(x * 0.003, z * 0.003, 3) * 70;
      h = lerp(h, 26, smoothstep(900, 260, dTown)); // valley floor for town
      break;
    }
    case 'isles': {
      const n = fbm(x * 0.0008 + 7, z * 0.0008, 4);
      h = -46 + Math.pow(Math.max(0, n - 0.34), 1.35) * 640;
      break;
    }
    case 'meadow': {
      h = 14 + fbm(x * 0.0009 + 2, z * 0.0009, 4) * 130;
      h = lerp(h, 20, smoothstep(760, 240, dTown));
      if (x < -900) h = lerp(h, -24, smoothstep(-900, -1500, x));
      break;
    }
    default: { // coast + harbor share the Port Lumen landform
      const coastX = -520 + 240 * Math.sin(z * 0.0009) + 90 * Math.sin(z * 0.0027);
      const inland = smoothstep(coastX - 260, coastX + 700, x);
      h = -34 + inland * (66 + fbm(x * 0.0011, z * 0.0011, 4) * 150);
      const hills = smoothstep(500, 2400, x) * Math.pow(fbm(x * 0.0006 + 5, z * 0.0006, 3), 1.5) * 330;
      h += hills;
      h = lerp(h, 22, smoothstep(820, 300, dTown)); // town plateau
      break;
    }
  }
  // Flatten the airfield pad in every biome so landings always work.
  const dRwy = Math.max(Math.abs(x - RUNWAY.x) - RUNWAY.width * 2.2,
    Math.abs(z - RUNWAY.z) - RUNWAY.length * 0.62);
  h = lerp(18, h, smoothstep(-40, 320, dRwy));
  return h;
}

export function groundAt(biomeId, x, z) {
  return Math.max(0, terrainHeight(biomeId, x, z));
}

// ---- flight model -------------------------------------------------------
export function newFlight(aircraft, start) {
  return {
    x: start.x, y: start.y, z: start.z,
    heading: start.heading || 0, pitch: 0, roll: 0,
    speed: aircraft.cruise * 0.92, throttle: 0.72,
    gear: false, flaps: false, brake: false,
    fuel: 100, hull: aircraft.hull, g: 1, stalled: false, onGround: false,
    vy: 0, time: 0,
  };
}

// input: {pitch:-1..1 (positive = nose up), roll:-1..1, throttleDelta, }
export function stepFlight(f, aircraft, biomeId, input, dt, wind = { x: 0, z: 0 }) {
  dt = Math.min(dt, 0.05);
  f.time += dt;
  f.throttle = clamp(f.throttle + (input.throttleDelta || 0) * dt, 0, 1);
  const authority = clamp(f.speed / aircraft.cruise, 0.25, 1.35);
  f.roll = lerp(f.roll, (input.roll || 0) * 1.15, 1 - Math.exp(-dt * 3.2));
  const targetPitch = (input.pitch || 0) * 0.42 * authority;
  f.pitch = lerp(f.pitch, targetPitch, 1 - Math.exp(-dt * 2.6));

  const stallSpeed = aircraft.stall * (f.flaps ? 0.82 : 1);
  f.stalled = f.speed < stallSpeed && !f.onGround;
  if (f.stalled) f.pitch = lerp(f.pitch, -0.34, dt * 1.6);

  const dragK = 0.00042 * aircraft.drag * (f.gear ? 1.55 : 1) * (f.flaps ? 1.5 : 1) * (f.brake ? 2.1 : 1);
  // Thrust sized so ~72% throttle holds cruise speed in level flight.
  const thrust = f.throttle * 0.00042 * aircraft.drag * aircraft.cruise * aircraft.cruise
    * 1.42 * (0.72 + 0.28 * aircraft.climb) * (f.fuel > 0 ? 1 : 0);
  const drag = dragK * f.speed * f.speed;
  const gravityAlong = -Math.sin(f.pitch) * 11.5; // climb bleeds, dive gains
  f.speed = clamp(f.speed + (thrust - drag + gravityAlong) * dt, 8, aircraft.cruise * 1.85);

  f.g = 1 / Math.max(0.32, Math.cos(f.roll));
  const turnRate = Math.tan(f.roll) * 9.81 / Math.max(24, f.speed) * aircraft.agility;
  f.heading = (f.heading + turnRate * dt + TAU) % TAU;

  const liftSink = f.stalled ? -9 : 0;
  f.vy = Math.sin(f.pitch) * f.speed + liftSink;
  const vh = Math.cos(f.pitch) * f.speed;
  f.x += (Math.sin(f.heading) * vh + wind.x) * dt;
  f.z += (Math.cos(f.heading) * vh + wind.z) * dt;
  f.y += f.vy * dt;

  f.fuel = Math.max(0, f.fuel - f.throttle * aircraft.fuel * dt * 0.22);
  const ground = groundAt(biomeId, f.x, f.z);
  f.onGround = false;
  if (f.y <= ground + 2.2) {
    f.y = ground + 2.2;
    f.onGround = true;
    if (f.vy < -13 || Math.abs(f.roll) > 0.65) f.hull = Math.max(0, f.hull - 26);
    else if (f.vy < -7) f.hull = Math.max(0, f.hull - 8);
    f.vy = 0;
    if (f.brake || f.throttle < 0.12) f.speed = Math.max(0, f.speed - 16 * dt);
    f.pitch = lerp(f.pitch, 0, dt * 4);
  }
  return f;
}

// ---- courses ------------------------------------------------------------
function ringAt(x, y, z, heading) { return { kind: 'ring', x, y, z, heading, r: 34, done: false }; }

export function buildCourse(modeId, biomeId, count) {
  const pts = [];
  if (modeId === 'rings') {
    for (let i = 0; i < count; i++) {
      const a = i / count * TAU;
      const rad = 1150 + 260 * Math.sin(i * 1.7);
      pts.push(ringAt(Math.sin(a) * rad, 235 + 95 * Math.sin(i * 2.3 + 1), Math.cos(a) * rad - 150, a + Math.PI / 2));
    }
  } else if (modeId === 'canyon') {
    for (let i = 0; i < count; i++) {
      const z = 1500 - i * 340;
      const x = 260 * Math.sin(z * 0.0011) + 120 * Math.sin(z * 0.0031);
      pts.push(ringAt(x, 150 + 55 * Math.sin(i * 1.9), z, Math.PI));
    }
  } else if (modeId === 'storm') {
    for (let i = 0; i < count; i++) {
      const a = i / count * TAU + 0.4;
      pts.push(ringAt(Math.sin(a) * 1250, 210 + 80 * Math.cos(i * 2.1), Math.cos(a) * 1250, a + Math.PI / 2));
    }
  } else if (modeId === 'courier') {
    const pads = [[-260, 240], [300, 380], [-80, -420], [520, -140], [-420, -260], [180, 720], [640, 420], [-620, 60]];
    for (let i = 0; i < count; i++) {
      const [x, z] = pads[i % pads.length];
      pts.push({ kind: 'pad', x, y: groundAt(biomeId, x, z), z, r: 46, done: false });
    }
  } else if (modeId === 'free') {
    for (let i = 0; i < count; i++) {
      const a = i / count * TAU * 1.6;
      const x = Math.sin(a) * (700 + i * 55), z = Math.cos(a) * (700 + i * 55);
      const y = Math.max(280 + 110 * Math.sin(i * 1.4), groundAt(biomeId, x, z) + 170);
      pts.push({ kind: 'orb', x, y, z, r: 42, done: false });
    }
  } else if (modeId === 'landing') {
    pts.push({ kind: 'runway', x: RUNWAY.x, y: 18, z: RUNWAY.z, heading: RUNWAY.heading, r: 60, done: false });
  }
  return pts;
}

export function startPose(modeId, course) {
  const first = course[0] || { x: 0, y: 260, z: 900 };
  if (modeId === 'landing') {
    return { x: RUNWAY.x, y: 215, z: RUNWAY.z - 2350, heading: 0 };
  }
  const dx = first.x, dz = first.z;
  const back = 780;
  const heading = Math.atan2(dx - 0, dz - (-back)) ;
  // Start south of the action, aimed at the first objective.
  const sx = first.x - Math.sin(heading) * 0, sz = first.z - back;
  return { x: clamp(sx, -900, 900), y: (first.y || 240) + (first.kind === 'pad' ? 170 : 46), z: sz, heading: Math.atan2(first.x - clamp(sx, -900, 900), first.z - sz) };
}

// Ring crossing test: returns 'centre' | 'rim' | 'miss' | null.
export function ringCrossing(prev, now, ring) {
  const nx = Math.sin(ring.heading), nz = Math.cos(ring.heading);
  const dPrev = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
  const dNow = (now.x - ring.x) * nx + (now.z - ring.z) * nz;
  if (dPrev === 0 || Math.sign(dPrev) === Math.sign(dNow)) return null;
  const t = Math.abs(dPrev) / (Math.abs(dPrev) + Math.abs(dNow));
  const cx = lerp(prev.x, now.x, t), cy = lerp(prev.y, now.y, t), cz = lerp(prev.z, now.z, t);
  const off = Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z);
  if (off <= ring.r * 0.42) return 'centre';
  if (off <= ring.r) return 'rim';
  if (off <= ring.r * 2.1) return 'miss';
  return null;
}

export function landingScore(f) {
  const sink = Math.abs(Math.min(0, f.vy));
  const centreOff = Math.abs(f.x - RUNWAY.x);
  const zoneOff = Math.abs((f.z - (RUNWAY.z - RUNWAY.length * 0.28)));
  let score = 1000;
  score -= clamp((sink - 1.2) * 95, 0, 420);
  score -= clamp(centreOff * 6.5, 0, 300);
  score -= clamp(zoneOff * 0.55, 0, 260);
  score -= clamp(Math.abs(f.speed - 42) * 4.2, 0, 220);
  if (!f.gear) score -= 380;
  if (Math.abs(f.roll) > 0.18) score -= 120;
  score = Math.round(clamp(score, 0, 1000));
  const grade = score >= 900 ? 'S' : score >= 760 ? 'A' : score >= 600 ? 'B' : score >= 420 ? 'C' : 'D';
  const notes = [];
  notes.push(sink <= 1.6 ? 'Feather touchdown' : sink <= 3.2 ? 'Firm arrival' : 'Heavy sink rate');
  notes.push(centreOff <= 6 ? 'On the centreline' : centreOff <= 16 ? 'Slightly off centre' : 'Well off centreline');
  notes.push(zoneOff <= 90 ? 'In the touchdown zone' : zoneOff <= 240 ? 'Long / short of the zone' : 'Missed the zone');
  if (!f.gear) notes.push('Gear was up!');
  return { score, grade, notes };
}

export function cargoScore(dist) {
  if (dist <= 15) return 500;
  if (dist <= 46) return Math.round(500 - (dist - 15) * 8);
  if (dist <= 110) return Math.round(252 - (dist - 46) * 3);
  return 40;
}

export function starsFor(scoreRatio, timeRatio) {
  if (scoreRatio >= 0.82 && timeRatio <= 1.15) return 3;
  if (scoreRatio >= 0.55) return 2;
  if (scoreRatio > 0.12) return 1;
  return 0;
}

export const fmtHeading = (rad) => {
  const deg = ((rad * 180 / Math.PI) % 360 + 360) % 360;
  return String(Math.round(deg)).padStart(3, '0') + '°';
};
export const knots = (ms) => Math.round(ms * 1.944);
export const feet = (m) => Math.round(m * 3.281);
