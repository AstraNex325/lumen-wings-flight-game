// Lumen Wings — software 3D renderer on Canvas 2D.
// Bright stylised low-poly world: gradient sky, shaded terrain mesh with
// vertex-colour variation, harbour town, lighthouse, runway lights,
// puffy clouds, a large detailed aircraft in chase view, round analog
// gauges, tapes, compass strip and minimap. No assets, no network.

import { clamp, lerp, hash2, terrainHeight, TOWN, RUNWAY, LIGHTHOUSE, fmtHeading, knots, feet } from './sim.js';

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
  const b = clamp(Math.round((n & 255) * f), 0, 255);
  return `rgb(${r},${g},${b})`;
}
function mix(a, b, t) {
  const na = parseInt(a.slice(1), 16), nb = parseInt(b.slice(1), 16);
  const r = Math.round(lerp((na >> 16) & 255, (nb >> 16) & 255, t));
  const g = Math.round(lerp((na >> 8) & 255, (nb >> 8) & 255, t));
  const bl = Math.round(lerp(na & 255, nb & 255, t));
  return `rgb(${r},${g},${bl})`;
}

// Deterministic town: houses and harbour blocks around Port Lumen.
const BUILDINGS = [];
{
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 112; i++) {
    const a = rnd() * Math.PI * 2, r = 90 + Math.pow(rnd(), 0.7) * 520;
    const x = TOWN.x + Math.sin(a) * r, z = TOWN.z + Math.cos(a) * r * 0.9;
    if (Math.abs(x - RUNWAY.x) < 120 && z < -500) continue;
    BUILDINGS.push({
      x, z, w: 20 + rnd() * 26, d: 20 + rnd() * 26,
      h: 13 + rnd() * (r < 260 ? 46 : 24), rot: Math.round(rnd() * 3) * Math.PI / 2 + (rnd() - 0.5) * 0.3,
      tone: rnd(),
    });
  }
}
const BOATS = [];
for (let i = 0; i < 14; i++) {
  BOATS.push({ x: -760 - hash2(i, 3) * 700, z: -700 + i * 115 + hash2(i, 9) * 60, rot: hash2(i, 5) * 6.28, tone: hash2(i, 11) });
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 1280; this.h = 800;
  }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w; this.h = h;
  }

  draw(s) {
    const { ctx, w, h } = this;
    const b = s.biome, f = s.flight;
    this.s = s;
    // Camera basis.
    const chase = s.camera !== 'cockpit';
    const camDist = chase ? 36 : 0, camUp = chase ? 12.5 : 3.2;
    const fx = Math.sin(f.heading), fz = Math.cos(f.heading);
    this.cam = { x: f.x - fx * camDist, y: f.y + camUp, z: f.z - fz * camDist };
    const cp = f.pitch * (chase ? 0.55 : 0.9) - (chase ? 0.055 : 0.01);
    this.fwd = { x: fx * Math.cos(cp), y: Math.sin(cp), z: fz * Math.cos(cp) };
    this.right = { x: fz, y: 0, z: -fx };
    this.up = {
      x: this.fwd.y * this.right.z - this.fwd.z * this.right.y,
      y: this.fwd.z * this.right.x - this.fwd.x * this.right.z,
      z: this.fwd.x * this.right.y - this.fwd.y * this.right.x,
    };
    this.focal = h * 0.98;
    this.rollTilt = -f.roll * (chase ? 0.52 : 0.92);

    this.drawSky(s);
    // World layer, rolled around screen centre.
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(this.rollTilt);
    ctx.translate(-w / 2, -h / 2);
    // Overscan fill so rolled corners never show sky gaps at the horizon.
    this.drawTerrain(s);
    this.drawObjects(s);
    this.drawCourse(s);
    ctx.restore();

    if (b.storm) this.drawRain(s);
    if (s.lightning > 0) { ctx.fillStyle = `rgba(230,240,255,${0.34 * s.lightning})`; ctx.fillRect(0, 0, w, h); }
    if (chase) this.drawPlane(s);
    else this.drawCockpit(s);
    this.drawHud(s);
    if (s.vignette !== false) {
      const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.52, w / 2, h / 2, h * 0.98);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, b.night ? 'rgba(4,6,24,0.34)' : 'rgba(10,30,60,0.16)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
  }

  project(x, y, z) {
    const dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z;
    const cz = dx * this.fwd.x + dy * this.fwd.y + dz * this.fwd.z;
    if (cz < 3) return null;
    const cx = dx * this.right.x + dy * this.right.y + dz * this.right.z;
    const cy = dx * this.up.x + dy * this.up.y + dz * this.up.z;
    return {
      x: this.w / 2 + cx / cz * this.focal,
      y: this.h / 2 - cy / cz * this.focal,
      z: cz, scale: this.focal / cz,
    };
  }
  poly(pts, fill) {
    const { ctx } = this;
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  drawSky(s) {
    const { ctx, w, h } = this, b = s.biome;
    const g = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    g.addColorStop(0, b.skyTop); g.addColorStop(0.55, b.skyMid); g.addColorStop(1, b.skyLow);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    if (b.night) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 130; i++) {
        const x = hash2(i, 21) * w, y = hash2(i, 22) * h * 0.42;
        ctx.globalAlpha = 0.25 + hash2(i, 23) * 0.7;
        ctx.fillRect(x, y, 1.8, 1.8);
      }
      ctx.globalAlpha = 1;
      // Moon
      const mx = w * 0.82, my = h * 0.13;
      const mg = ctx.createRadialGradient(mx, my, 4, mx, my, 74);
      mg.addColorStop(0, 'rgba(240,246,255,0.9)'); mg.addColorStop(0.28, 'rgba(200,220,255,0.35)'); mg.addColorStop(1, 'rgba(200,220,255,0)');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, 74, 0, 7); ctx.fill();
      ctx.fillStyle = '#f4f8ff'; ctx.beginPath(); ctx.arc(mx, my, 21, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(180,196,220,0.55)';
      ctx.beginPath(); ctx.arc(mx - 6, my + 4, 4.5, 0, 7); ctx.arc(mx + 7, my - 6, 3.4, 0, 7); ctx.fill();
    }
    // Sun with glow (positioned in screen space, drifts with heading a little)
    const sunAz = ((Math.atan2(s.flight.heading, 1) * 0) + (b.sunX - 0.5));
    const sx = w * (0.5 + sunAz), sy = h * b.sunY + s.flight.pitch * h * 0.35;
    const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, h * 0.42);
    sg.addColorStop(0, 'rgba(255,246,200,0.95)');
    sg.addColorStop(0.12, b.night ? 'rgba(255,150,80,0.5)' : 'rgba(255,238,170,0.55)');
    sg.addColorStop(1, 'rgba(255,238,170,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = b.sun;
    ctx.beginPath(); ctx.arc(sx, sy, b.night ? 30 : 25, 0, 7); ctx.fill();
    // Distant ridge silhouette for depth.
    const horizonY = h / 2 + s.flight.pitch * h * 0.5 + 26;
    ctx.beginPath();
    ctx.moveTo(-60, horizonY + 90);
    for (let x = -60; x <= w + 60; x += 46) {
      const n = hash2(Math.round((x + s.flight.heading * 900) / 46), b.id.length * 13);
      const peak = (b.id === 'alpine' ? 150 : b.id === 'canyon' ? 84 : 62) * (0.35 + n);
      ctx.lineTo(x, horizonY - peak + 40);
    }
    ctx.lineTo(w + 60, horizonY + 90);
    ctx.closePath();
    ctx.fillStyle = mix(b.fog, b.skyMid, 0.35);
    ctx.globalAlpha = b.storm ? 0.35 : 0.5;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  terrainColor(b, hAvg, slope, gx, gz, t) {
    const vary = 0.9 + hash2(gx, gz) * 0.2;
    let c;
    if (hAvg < 1.5) {
      c = b.water;
      const sparkle = hash2(gx * 3 + Math.floor(t * 1.4), gz * 3);
      if (sparkle > 0.86) c = mix(b.water, b.waterHi, 0.75);
      else if (sparkle > 0.7) c = mix(b.water, b.waterHi, 0.32);
      return shade(c.startsWith('#') ? c : b.water, vary) && (c.startsWith('#') ? shade(c, vary) : c);
    }
    if (hAvg < 8) c = b.sand;
    else if (b.id === 'canyon') {
      const band = Math.floor(hAvg / 46) % 3;
      c = [b.rock, b.grass, b.grassHi][band];
      if (hAvg < 14) c = '#5e7d3f';
    } else if (hAvg > (b.id === 'alpine' ? 300 : 430)) c = b.snow;
    else if (slope > 0.85 || hAvg > (b.id === 'alpine' ? 210 : 330)) c = b.rock;
    else {
      const patch = hash2(Math.floor(gx / 3), Math.floor(gz / 3));
      if (patch > 0.8 && hAvg < 120) c = b.field;
      else if (patch > 0.62) c = b.grassHi;
      else if (patch < 0.3) c = b.forest;
      else c = b.grass;
    }
    return shade(c, vary * (1 - clamp(slope * 0.22, 0, 0.3)));
  }

  drawTerrain(s) {
    const b = s.biome, f = s.flight;
    const step = 100, R = 2700;
    const cx = Math.round(f.x / step) * step, cz = Math.round(f.z / step) * step;
    const quads = [];
    for (let gx = cx - R; gx < cx + R; gx += step) {
      for (let gz = cz - R; gz < cz + R; gz += step) {
        const mx = gx + step / 2, mz = gz + step / 2;
        const dist = Math.hypot(mx - f.x, mz - f.z);
        if (dist > R) continue;
        const h00 = terrainHeight(b.id, gx, gz), h10 = terrainHeight(b.id, gx + step, gz);
        const h11 = terrainHeight(b.id, gx + step, gz + step), h01 = terrainHeight(b.id, gx, gz + step);
        const hAvg = (h00 + h10 + h11 + h01) / 4;
        const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h11)) / step;
        quads.push({ gx, gz, h00, h10, h11, h01, hAvg, slope, dist });
      }
    }
    quads.sort((a, c) => c.dist - a.dist);
    for (const q of quads) {
      const y = (hh) => Math.max(0, hh);
      const pts = [
        this.project(q.gx, y(q.h00), q.gz),
        this.project(q.gx + step, y(q.h10), q.gz),
        this.project(q.gx + step, y(q.h11), q.gz + step),
        this.project(q.gx, y(q.h01), q.gz + step),
      ];
      if (pts.some((p) => !p)) continue;
      if (pts.every((p) => p.x < -260 || p.x > this.w + 260) || pts.every((p) => p.y < -260 || p.y > this.h + 320)) continue;
      let col = this.terrainColor(b, q.hAvg, q.slope, q.gx / step, q.gz / step, s.time);
      const fogT = clamp((q.dist - 900) / (b.fogFar - 900), 0, 0.88);
      if (fogT > 0.02) col = this.fogMix(col, b.fog, fogT);
      this.poly(pts, col);
      // Shore foam: bright edge where land meets water.
      if (q.hAvg >= 0.5 && q.hAvg < 6) {
        this.ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        this.ctx.lineWidth = Math.max(1, pts[0].scale * 1.6);
        this.ctx.beginPath();
        this.ctx.moveTo(pts[0].x, pts[0].y); this.ctx.lineTo(pts[1].x, pts[1].y);
        this.ctx.stroke();
      }
    }
  }
  fogMix(col, fog, t) {
    // col may be rgb() or hex; normalise through a tiny parse.
    let r, g, bl;
    if (col.startsWith('#')) { const n = parseInt(col.slice(1), 16); r = (n >> 16) & 255; g = (n >> 8) & 255; bl = n & 255; }
    else { const m = col.match(/\d+/g); r = +m[0]; g = +m[1]; bl = +m[2]; }
    const n = parseInt(fog.slice(1), 16);
    return `rgb(${Math.round(lerp(r, (n >> 16) & 255, t))},${Math.round(lerp(g, (n >> 8) & 255, t))},${Math.round(lerp(bl, n & 255, t))})`;
  }

  box(x, yBase, z, w, d, hgt, rot, wallCol, roofCol, lit) {
    const c = Math.cos(rot), sn = Math.sin(rot);
    const corner = (lx, lz, ly) => this.project(x + lx * c - lz * sn, yBase + ly, z + lx * sn + lz * c);
    const hw = w / 2, hd = d / 2;
    const b0 = corner(-hw, -hd, 0), b1 = corner(hw, -hd, 0), b2 = corner(hw, hd, 0), b3 = corner(-hw, hd, 0);
    const t0 = corner(-hw, -hd, hgt), t1 = corner(hw, -hd, hgt), t2 = corner(hw, hd, hgt), t3 = corner(-hw, hd, hgt);
    if (!b0 || !b1 || !b2 || !b3 || !t0 || !t1 || !t2 || !t3) return;
    this.poly([b1, b2, t2, t1], shade(wallCol, 0.78));
    this.poly([b2, b3, t3, t2], shade(wallCol, 0.94));
    this.poly([b3, b0, t0, t3], shade(wallCol, 0.66));
    this.poly([b0, b1, t1, t0], shade(wallCol, 1.04));
    // Pitched roof ridge.
    const r0 = corner(0, -hd * 1.04, hgt + Math.min(w, d) * 0.34);
    const r1 = corner(0, hd * 1.04, hgt + Math.min(w, d) * 0.34);
    if (r0 && r1) {
      this.poly([t0, t1, r0], shade(roofCol, 1.05));
      this.poly([t1, t2, r1, r0], shade(roofCol, 0.88));
      this.poly([t2, t3, r1], shade(roofCol, 0.72));
      this.poly([t3, t0, r0, r1], shade(roofCol, 1.12));
    }
    if (lit) {
      const { ctx } = this;
      ctx.fillStyle = 'rgba(255,205,110,0.95)';
      const cols = Math.max(2, Math.round(w / 16)), rows = Math.max(2, Math.round(hgt / 18));
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        if (hash2(x + i * 7, z + j * 13) < 0.42) continue;
        const p = corner(-hw + (i + 0.5) * w / cols, hd + 0.4, 6 + j * (hgt - 10) / rows);
        if (p) { const sz = Math.max(1.2, p.scale * 2.6); ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz * 1.25); }
      }
    }
  }

  tree(x, y, z, size, b) {
    const base = this.project(x, y, z);
    if (!base) return;
    const s = base.scale * size;
    if (s < 2.2) return;
    const { ctx } = this;
    ctx.fillStyle = '#6b4a2e';
    ctx.fillRect(base.x - s * 0.045, base.y - s * 0.34, s * 0.09, s * 0.36);
    const layers = [[0.52, 0.30, 0.78], [0.40, 0.58, 1.0], [0.27, 0.84, 1.18]];
    for (const [halfW, y0, y1] of layers) {
      const top = this.project(x, y + size * y1, z);
      if (!top) continue;
      ctx.beginPath();
      ctx.moveTo(base.x - s * halfW, base.y - s * y0);
      ctx.lineTo(top.x, top.y);
      ctx.lineTo(base.x + s * halfW, base.y - s * y0);
      ctx.closePath();
      ctx.fillStyle = shade(b.forest, 0.82 + y0 * 0.35);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(base.x, base.y - s * y0);
      ctx.lineTo(top.x, top.y);
      ctx.lineTo(base.x + s * halfW, base.y - s * y0);
      ctx.closePath();
      ctx.fillStyle = shade(b.grassHi, 0.9);
      ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1;
    }
  }

  drawObjects(s) {
    const b = s.biome, f = s.flight;
    const items = [];
    const push = (x, z, fn) => {
      const d = Math.hypot(x - f.x, z - f.z);
      if (d < 2700) items.push({ d, fn });
    };
    // Trees + scattered houses on a hashed grid.
    const step = 165;
    const cx = Math.round(f.x / step) * step, cz = Math.round(f.z / step) * step;
    for (let gx = cx - 2100; gx <= cx + 2100; gx += step) {
      for (let gz = cz - 2100; gz <= cz + 2100; gz += step) {
        const jx = gx + (hash2(gx, gz) - 0.5) * 110;
        const jz = gz + (hash2(gz, gx) - 0.5) * 110;
        const hgt = terrainHeight(b.id, jx, jz);
        if (hgt < 7 || hgt > 330) continue;
        const dTown = Math.hypot(jx - TOWN.x, jz - TOWN.z);
        const r = hash2(gx * 1.7, gz * 2.3);
        if (b.town && dTown < 640) continue; // town buildings instead
        if (Math.abs(jx - RUNWAY.x) < 150 && Math.abs(jz - RUNWAY.z) < 620) continue;
        if (r < 0.62 * b.trees) push(jx, jz, () => this.tree(jx, hgt, jz, 17 + r * 22, b));
        else if (r > 0.93 && hgt < 150 && b.id !== 'canyon' && b.id !== 'isles') {
          push(jx, jz, () => this.box(jx, hgt, jz, 30, 26, 15, r * 3, b.wall, b.roof, b.night));
        }
      }
    }
    if (b.town) {
      for (const bd of BUILDINGS) {
        const gy = terrainHeight(b.id, bd.x, bd.z);
        if (gy < 2) continue;
        const wall = bd.tone > 0.66 ? '#ffe9d2' : bd.tone > 0.33 ? b.wall : '#e8f0f7';
        const roof = bd.tone > 0.5 ? b.roof : '#3f6d8e';
        push(bd.x, bd.z, () => this.box(bd.x, gy, bd.z, bd.w, bd.d, bd.h, bd.rot, wall, roof, b.night));
      }
      // Harbour piers + boats + lighthouse.
      push(LIGHTHOUSE.x, LIGHTHOUSE.z, () => this.lighthouse(s));
      for (const boat of BOATS) push(boat.x, boat.z, () => this.boat(boat, s));
      push(-430, 60, () => this.pier(s));
    }
    // Runway always present (landing target / landmark).
    push(RUNWAY.x, RUNWAY.z, () => this.runway(s));
    // Clouds: puffy billboards drifting slowly, wrapped around the plane.
    for (let i = 0; i < 26; i++) {
      const span = 5200;
      let wx = ((hash2(i, 31) * span + s.time * 7 - f.x) % span + span) % span - span / 2 + f.x;
      let wz = ((hash2(i, 37) * span - f.z) % span + span) % span - span / 2 + f.z;
      const wy = 500 + hash2(i, 41) * 300;
      push(wx, wz, () => this.cloud(wx, wy, wz, 95 + hash2(i, 43) * 130, b));
    }
    items.sort((a, c) => c.d - a.d);
    for (const it of items) it.fn();
    // Cargo crates in flight.
    for (const c of s.cargo || []) {
      const p = this.project(c.x, c.y, c.z);
      if (!p) continue;
      const sz = Math.max(3, p.scale * 4);
      this.ctx.fillStyle = '#c98a4a';
      this.ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
      this.ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      this.ctx.beginPath();
      this.ctx.moveTo(p.x - sz, p.y - sz * 1.7);
      this.ctx.quadraticCurveTo(p.x, p.y - sz * 2.5, p.x + sz, p.y - sz * 1.7);
      this.ctx.stroke();
    }
    // Contrail / smoke trail.
    if (s.trail && s.trail.length > 1) {
      const { ctx } = this;
      for (let i = 1; i < s.trail.length; i++) {
        const a = this.project(s.trail[i - 1].x, s.trail[i - 1].y, s.trail[i - 1].z);
        const c = this.project(s.trail[i].x, s.trail[i].y, s.trail[i].z);
        if (!a || !c) continue;
        ctx.strokeStyle = `rgba(255,255,255,${0.34 * i / s.trail.length})`;
        ctx.lineWidth = Math.min(11, Math.max(1, c.scale * (2.2 + (s.trail.length - i) * 0.16)));
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
      }
    }
  }

  cloud(x, y, z, size, b) {
    const p = this.project(x, y, z);
    if (!p) return;
    const s = p.scale * size;
    if (s < 14) return;
    const { ctx } = this;
    const puffs = [[-0.42, 0.05, 0.34], [-0.16, -0.13, 0.46], [0.14, -0.18, 0.52], [0.42, -0.02, 0.36], [0, 0.1, 0.44]];
    for (const [ox, oy, r] of puffs) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * s, p.y + oy * s * 0.55 + s * 0.06, r * s, r * s * 0.52, 0, 0, 7);
      ctx.fillStyle = b.cloudShade; ctx.globalAlpha = b.storm ? 0.92 : 0.75; ctx.fill();
    }
    for (const [ox, oy, r] of puffs) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * s, p.y + oy * s * 0.55, r * s * 0.94, r * s * 0.5, 0, 0, 7);
      ctx.fillStyle = b.cloud; ctx.globalAlpha = b.storm ? 0.95 : 0.92; ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  lighthouse(s) {
    const b = s.biome;
    const gy = Math.max(4, terrainHeight(b.id, LIGHTHOUSE.x, LIGHTHOUSE.z));
    const bands = 5, totalH = 74;
    for (let i = 0; i < bands; i++) {
      const y0 = gy + totalH * i / bands, y1 = gy + totalH * (i + 1) / bands;
      const r0 = 13 - i * 1.1, r1 = 13 - (i + 1) * 1.1;
      const pts = [
        this.project(LIGHTHOUSE.x - r0, y0, LIGHTHOUSE.z),
        this.project(LIGHTHOUSE.x + r0, y0, LIGHTHOUSE.z),
        this.project(LIGHTHOUSE.x + r1, y1, LIGHTHOUSE.z),
        this.project(LIGHTHOUSE.x - r1, y1, LIGHTHOUSE.z),
      ];
      if (pts.some((p) => !p)) return;
      this.poly(pts, i % 2 ? '#f4f7fa' : '#e23a3a');
    }
    const top = this.project(LIGHTHOUSE.x, gy + totalH + 8, LIGHTHOUSE.z);
    if (!top) return;
    const { ctx } = this;
    const r = Math.max(3, top.scale * 8);
    ctx.fillStyle = '#22304a';
    ctx.beginPath(); ctx.moveTo(top.x - r, top.y + r * 0.6); ctx.lineTo(top.x, top.y - r * 1.1); ctx.lineTo(top.x + r, top.y + r * 0.6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe98a';
    ctx.beginPath(); ctx.arc(top.x, top.y + r * 0.45, r * 0.42, 0, 7); ctx.fill();
    if (b.night || b.id === 'harbor') {
      const ang = s.time * 0.5;
      const ex = top.x + Math.cos(ang) * top.scale * 620;
      const ey = top.y + Math.sin(ang) * top.scale * 90;
      const g = ctx.createLinearGradient(top.x, top.y, ex, ey);
      g.addColorStop(0, 'rgba(255,233,138,0.5)'); g.addColorStop(1, 'rgba(255,233,138,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(ex, ey - top.scale * 26); ctx.lineTo(ex, ey + top.scale * 26); ctx.closePath(); ctx.fill();
    }
  }

  boat(boat, s) {
    const p = this.project(boat.x, 0, boat.z);
    if (!p) return;
    const sc = p.scale;
    if (sc * 30 < 3) return;
    const { ctx } = this;
    const hullW = sc * 34, hullH = sc * 7;
    ctx.fillStyle = boat.tone > 0.5 ? '#e2603f' : '#2e6fb8';
    ctx.beginPath();
    ctx.moveTo(p.x - hullW / 2, p.y - hullH);
    ctx.lineTo(p.x + hullW / 2, p.y - hullH);
    ctx.lineTo(p.x + hullW * 0.34, p.y + hullH * 0.5);
    ctx.lineTo(p.x - hullW * 0.34, p.y + hullH * 0.5);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = Math.max(1, sc * 1.4);
    ctx.beginPath(); ctx.moveTo(p.x, p.y - hullH); ctx.lineTo(p.x, p.y - sc * 34); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.moveTo(p.x + sc * 1.5, p.y - sc * 33);
    ctx.lineTo(p.x + sc * 1.5, p.y - hullH - sc * 2);
    ctx.lineTo(p.x + sc * 15, p.y - hullH - sc * 2);
    ctx.closePath(); ctx.fill();
    if (s.biome.night) {
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(p.x, p.y - sc * 35, Math.max(1.4, sc * 1.8), 0, 7); ctx.fill();
    }
  }

  pier(s) {
    const pts = [
      this.project(-640, 3, -60), this.project(-300, 3, -60),
      this.project(-300, 3, 30), this.project(-640, 3, 30),
    ];
    if (pts.some((p) => !p)) return;
    this.poly(pts, '#8a6a4a');
    const { ctx } = this;
    for (let i = 0; i < 7; i++) {
      const p = this.project(-620 + i * 52, 16, -16);
      if (!p) continue;
      ctx.fillStyle = s.biome.night ? '#ffd98a' : '#f4f7fa';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.4, p.scale * 2.2), 0, 7); ctx.fill();
    }
  }

  runway(s) {
    const b = s.biome;
    const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2;
    const corners = [
      [RUNWAY.x - hw - 26, RUNWAY.z - hl - 40], [RUNWAY.x + hw + 26, RUNWAY.z - hl - 40],
      [RUNWAY.x + hw + 26, RUNWAY.z + hl + 40], [RUNWAY.x - hw - 26, RUNWAY.z + hl + 40],
    ].map(([x, z]) => this.project(x, 18.4, z));
    if (corners.some((p) => !p)) return;
    this.poly(corners, b.night ? '#2c4a3a' : b.id === 'canyon' ? '#c98a5a' : b.id === 'alpine' ? '#dfe9e2' : '#4a9e52');
    const strip = [
      [RUNWAY.x - hw, RUNWAY.z - hl], [RUNWAY.x + hw, RUNWAY.z - hl],
      [RUNWAY.x + hw, RUNWAY.z + hl], [RUNWAY.x - hw, RUNWAY.z + hl],
    ].map(([x, z]) => this.project(x, 19, z));
    this.poly(strip, b.night ? '#232c3d' : '#39424f');
    const { ctx } = this;
    // Threshold piano keys + centreline dashes.
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (let i = 0; i < 6; i++) {
      const x0 = RUNWAY.x - hw + 4 + i * (RUNWAY.width - 8) / 6;
      const quad = [[x0, RUNWAY.z - hl + 8], [x0 + 4.4, RUNWAY.z - hl + 8], [x0 + 4.4, RUNWAY.z - hl + 62], [x0, RUNWAY.z - hl + 62]]
        .map(([x, z]) => this.project(x, 19.4, z));
      if (quad.every(Boolean)) this.poly(quad, 'rgba(255,255,255,0.92)');
    }
    for (let z = RUNWAY.z - hl + 110; z < RUNWAY.z + hl - 60; z += 92) {
      const quad = [[RUNWAY.x - 1.6, z], [RUNWAY.x + 1.6, z], [RUNWAY.x + 1.6, z + 44], [RUNWAY.x - 1.6, z + 44]]
        .map(([x, zz]) => this.project(x, 19.4, zz));
      if (quad.every(Boolean)) this.poly(quad, 'rgba(255,255,255,0.85)');
    }
    // Edge lights + PAPI.
    for (let z = RUNWAY.z - hl; z <= RUNWAY.z + hl; z += 100) {
      for (const side of [-1, 1]) {
        const p = this.project(RUNWAY.x + side * (hw + 7), 20.5, z);
        if (!p) continue;
        const r = Math.max(1.3, p.scale * (b.night ? 2.6 : 1.7));
        if (b.night) {
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4.5);
          g.addColorStop(0, 'rgba(255,220,140,0.85)'); g.addColorStop(1, 'rgba(255,220,140,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r * 4.5, 0, 7); ctx.fill();
        }
        ctx.fillStyle = '#ffe2a0';
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
      }
    }
    const glide = clamp((s.flight.y - 18) / Math.max(120, (RUNWAY.z - hl) - s.flight.z), 0, 0.2);
    for (let i = 0; i < 4; i++) {
      const p = this.project(RUNWAY.x - hw - 34 + i * 11, 21, RUNWAY.z - hl + 150);
      if (!p) continue;
      const white = glide > 0.045 + i * 0.012;
      ctx.fillStyle = white ? '#ffffff' : '#ff3b30';
      const r = Math.max(1.8, p.scale * 3);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
    }
    // Tower + hangars beside the strip.
    this.box(RUNWAY.x + 150, 18, RUNWAY.z + 60, 34, 34, 86, 0.2, '#eef4fa', '#2e6fb8', true);
    this.box(RUNWAY.x + 190, 18, RUNWAY.z - 180, 96, 60, 30, 0, '#dfe9f2', '#e2603f', b.night);
    this.box(RUNWAY.x + 190, 18, RUNWAY.z + 260, 96, 60, 30, 0, '#dfe9f2', '#2e9e8e', b.night);
  }

  drawCourse(s) {
    const { ctx } = this;
    s.course.forEach((pt, i) => {
      const active = i === s.targetIdx;
      const upcoming = i === s.targetIdx + 1;
      if (pt.done && pt.kind !== 'pad') return;
      if (pt.kind === 'ring') {
        const c = this.project(pt.x, pt.y, pt.z);
        if (!c) return;
        const nx = Math.sin(pt.heading), nz = Math.cos(pt.heading);
        const rx = nz, rz = -nx;
        const segs = 36, outer = [], inner = [];
        for (let k = 0; k <= segs; k++) {
          const a = k / segs * Math.PI * 2;
          const ox = Math.cos(a) * pt.r, oy = Math.sin(a) * pt.r;
          outer.push(this.project(pt.x + rx * ox, pt.y + oy, pt.z + rz * ox));
          inner.push(this.project(pt.x + rx * ox * 0.86, pt.y + oy * 0.86, pt.z + rz * ox * 0.86));
        }
        if (outer.some((p) => !p) || inner.some((p) => !p)) return;
        const pulse = active ? 0.82 + 0.18 * Math.sin(s.time * 5) : 1;
        const col = active ? '#ffb020' : upcoming ? 'rgba(120,230,255,0.85)' : 'rgba(160,220,255,0.4)';
        // Glow pass then solid band.
        for (const [widthMul, alpha] of [[2.6, 0.22], [1, 0.95]]) {
          ctx.beginPath();
          outer.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
          ctx.closePath();
          ctx.strokeStyle = col;
          ctx.globalAlpha = alpha * pulse;
          ctx.lineWidth = Math.max(2, c.scale * pt.r * 0.14 * widthMul);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        // Chevron pointing through the ring.
        if (active) {
          const tip = this.project(pt.x + nx * 60, pt.y, pt.z + nz * 60);
          if (tip) {
            ctx.fillStyle = '#ffb020';
            ctx.beginPath();
            ctx.moveTo(c.x, c.y - c.scale * 10);
            ctx.lineTo(tip.x, tip.y);
            ctx.lineTo(c.x, c.y + c.scale * 10);
            ctx.closePath(); ctx.globalAlpha = 0.8; ctx.fill(); ctx.globalAlpha = 1;
          }
        }
      } else if (pt.kind === 'pad') {
        const gy = pt.y + 1.2;
        const ringPts = [];
        for (let k = 0; k <= 28; k++) {
          const a = k / 28 * Math.PI * 2;
          ringPts.push(this.project(pt.x + Math.sin(a) * pt.r, gy, pt.z + Math.cos(a) * pt.r));
        }
        if (ringPts.some((p) => !p)) return;
        ctx.beginPath();
        ringPts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
        ctx.closePath();
        ctx.strokeStyle = pt.done ? 'rgba(120,255,160,0.8)' : active ? '#ffb020' : 'rgba(140,230,255,0.55)';
        ctx.lineWidth = Math.max(2, ringPts[0].scale * 3.4);
        ctx.stroke();
        if (active && !pt.done) {
          // Light column so the pad reads from altitude.
          const top = this.project(pt.x, gy + 190, pt.z);
          const base = this.project(pt.x, gy, pt.z);
          if (top && base) {
            const g = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
            g.addColorStop(0, 'rgba(255,176,32,0.4)'); g.addColorStop(1, 'rgba(255,176,32,0)');
            ctx.fillStyle = g;
            const bw = Math.max(4, base.scale * pt.r * 0.8);
            ctx.beginPath();
            ctx.moveTo(base.x - bw, base.y); ctx.lineTo(base.x + bw, base.y);
            ctx.lineTo(top.x + bw * 0.3, top.y); ctx.lineTo(top.x - bw * 0.3, top.y);
            ctx.closePath(); ctx.fill();
          }
        }
      } else if (pt.kind === 'orb') {
        const p = this.project(pt.x, pt.y + Math.sin(s.time * 2 + i) * 6, pt.z);
        if (!p) return;
        const r = Math.max(5, p.scale * 21);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 2.6);
        g.addColorStop(0, 'rgba(255,240,170,0.95)');
        g.addColorStop(0.4, active ? 'rgba(255,176,32,0.75)' : 'rgba(120,220,255,0.55)');
        g.addColorStop(1, 'rgba(255,200,80,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff7d6';
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.55, 0, 7); ctx.fill();
      }
    });
  }

  drawRain(s) {
    const { ctx, w, h } = this;
    ctx.strokeStyle = 'rgba(200,220,240,0.4)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 112; i++) {
      const x = (hash2(i, 51) * w + s.time * 320) % w;
      const y = (hash2(i, 53) * h + s.time * 980) % h;
      ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 22);
    }
    ctx.stroke();
  }

  // ---- the aircraft ------------------------------------------------------
  drawPlane(s) {
    const { ctx, w, h } = this;
    const f = s.flight, a = s.aircraft;
    // Soft blob shadow on the ground below.
    const gy = Math.max(0, terrainHeight(s.biome.id, f.x, f.z));
    const sp = this.project(f.x, gy + 1, f.z);
    if (sp && f.y - gy < 420) {
      ctx.save();
      ctx.translate(w / 2, h / 2); ctx.rotate(this.rollTilt); ctx.translate(-w / 2, -h / 2);
      const r = clamp(sp.scale * 26, 8, 130);
      const alpha = clamp(0.34 - (f.y - gy) / 1400, 0.05, 0.34);
      const g = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, r);
      g.addColorStop(0, `rgba(8,24,40,${alpha})`); g.addColorStop(1, 'rgba(8,24,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(sp.x, sp.y, r, r * 0.42, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
    const cx = w / 2, cy = h * 0.585 - f.pitch * h * 0.16;
    const S = Math.min(w, h) / 800 * 1.06; // plane scale
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(f.roll * 0.55);
    ctx.scale(S, S);
    this.planeShapes(s, a, f);
    ctx.restore();
  }

  planeShapes(s, a, f) {
    const { ctx } = this;
    const body = a.body, acc = a.accent, acc2 = a.accent2;
    const wingSpan = a.kind === 'glider' ? 560 : a.kind === 'jet' ? 400 : a.kind === 'biplane' ? 430 : 470;
    const wingY = a.kind === 'biplane' ? -6 : 16;
    const drawWing = (yOff, span, chord, colMain, colTip) => {
      for (const side of [-1, 1]) {
        const g = ctx.createLinearGradient(0, yOff - chord, 0, yOff + chord);
        g.addColorStop(0, shade(colMain.startsWith('#') ? colMain : '#ffffff', 1.06));
        g.addColorStop(1, shade(colMain.startsWith('#') ? colMain : '#ffffff', 0.8));
        ctx.beginPath();
        ctx.moveTo(side * 26, yOff - chord * 0.55);
        ctx.lineTo(side * span / 2, yOff - chord * 0.92);
        ctx.quadraticCurveTo(side * (span / 2 + 14), yOff - chord * 0.5, side * span / 2, yOff + chord * 0.1);
        ctx.lineTo(side * 30, yOff + chord * 0.72);
        ctx.closePath();
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = 'rgba(20,40,70,0.28)'; ctx.lineWidth = 2; ctx.stroke();
        // Accent tip + stripe.
        ctx.beginPath();
        ctx.moveTo(side * (span / 2 - 58), yOff - chord * 0.8);
        ctx.lineTo(side * span / 2, yOff - chord * 0.92);
        ctx.quadraticCurveTo(side * (span / 2 + 14), yOff - chord * 0.5, side * span / 2, yOff + chord * 0.1);
        ctx.lineTo(side * (span / 2 - 58), yOff + chord * 0.02);
        ctx.closePath();
        ctx.fillStyle = colTip; ctx.fill();
        ctx.beginPath();
        ctx.moveTo(side * (span / 2 - 86), yOff - chord * 0.74);
        ctx.lineTo(side * (span / 2 - 66), yOff - chord * 0.78);
        ctx.lineTo(side * (span / 2 - 66), yOff + chord * 0.0);
        ctx.lineTo(side * (span / 2 - 86), yOff - chord * 0.04);
        ctx.closePath();
        ctx.fillStyle = acc2; ctx.fill();
        // Aileron line.
        ctx.strokeStyle = 'rgba(20,40,70,0.22)'; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(side * span * 0.3, yOff + chord * 0.34);
        ctx.lineTo(side * (span / 2 - 16), yOff - chord * 0.08);
        ctx.stroke();
      }
    };
    // Tailplane behind fuselage.
    drawWing(88, wingSpan * 0.42, 30, body, acc);
    // Main wing (biplane gets two + struts).
    if (a.kind === 'biplane') {
      drawWing(-44, wingSpan, 40, body, acc);
      drawWing(30, wingSpan * 0.94, 40, body, acc);
      ctx.strokeStyle = 'rgba(60,44,30,0.8)'; ctx.lineWidth = 4;
      for (const side of [-1, 1]) for (const fx of [0.32, 0.62]) {
        ctx.beginPath();
        ctx.moveTo(side * wingSpan * fx, -52);
        ctx.lineTo(side * wingSpan * fx * 0.97, 26);
        ctx.stroke();
      }
    } else {
      drawWing(wingY, wingSpan, a.kind === 'jet' ? 44 : 52, body, acc);
    }
    // Twin engine nacelles.
    if (a.kind === 'twin') {
      for (const side of [-1, 1]) {
        const ex = side * 118;
        const g = ctx.createLinearGradient(ex - 22, 0, ex + 22, 0);
        g.addColorStop(0, shade(body, 0.78)); g.addColorStop(0.5, body); g.addColorStop(1, shade(body, 0.86));
        ctx.beginPath();
        ctx.ellipse(ex, 8, 23, 52, 0, 0, 7);
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = 'rgba(20,40,70,0.3)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = acc;
        ctx.beginPath(); ctx.ellipse(ex, -34, 19, 12, 0, 0, 7); ctx.fill();
        this.propDisc(ex, -46, 58, s);
      }
    }
    // Fuselage: tapered body from tail (bottom) to nose (top).
    const fg = ctx.createLinearGradient(-44, 0, 44, 0);
    fg.addColorStop(0, shade(body, 0.72));
    fg.addColorStop(0.38, body);
    fg.addColorStop(0.62, shade(body, 1.05));
    fg.addColorStop(1, shade(body, 0.8));
    ctx.beginPath();
    ctx.moveTo(0, -128);
    ctx.bezierCurveTo(30, -122, 42, -84, 43, -34);
    ctx.bezierCurveTo(44, 22, 34, 74, 15, 108);
    ctx.quadraticCurveTo(0, 118, -15, 108);
    ctx.bezierCurveTo(-34, 74, -44, 22, -43, -34);
    ctx.bezierCurveTo(-42, -84, -30, -122, 0, -128);
    ctx.closePath();
    ctx.fillStyle = fg; ctx.fill();
    ctx.strokeStyle = 'rgba(20,40,70,0.32)'; ctx.lineWidth = 2.2; ctx.stroke();
    // Cheatlines.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 40, -52);
      ctx.bezierCurveTo(side * 43, 4, side * 33, 62, side * 15, 102);
      ctx.lineTo(side * 7, 106);
      ctx.bezierCurveTo(side * 24, 58, side * 32, 2, side * 31, -50);
      ctx.closePath();
      ctx.fillStyle = acc; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(side * 31, -50);
      ctx.bezierCurveTo(side * 32, 2, side * 24, 58, side * 7, 106);
      ctx.lineTo(side * 3, 108);
      ctx.bezierCurveTo(side * 19, 56, side * 26, 0, side * 25, -50);
      ctx.closePath();
      ctx.fillStyle = acc2; ctx.fill();
    }
    // Vertical fin.
    ctx.beginPath();
    ctx.moveTo(-6, 66);
    ctx.quadraticCurveTo(0, 30, 7, 64);
    ctx.lineTo(10, 112);
    ctx.quadraticCurveTo(0, 120, -10, 112);
    ctx.closePath();
    const finG = ctx.createLinearGradient(-10, 0, 10, 0);
    finG.addColorStop(0, shade(acc, 0.8)); finG.addColorStop(0.5, acc); finG.addColorStop(1, shade(acc, 0.88));
    ctx.fillStyle = finG; ctx.fill();
    ctx.strokeStyle = 'rgba(20,40,70,0.3)'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath(); ctx.arc(0, 88, 7.5, 0, 7); ctx.fill();
    ctx.fillStyle = acc2;
    ctx.beginPath(); ctx.arc(0, 88, 4, 0, 7); ctx.fill();
    // Canopy with glass gradient + highlight.
    const cg = ctx.createLinearGradient(-24, -96, 24, -20);
    cg.addColorStop(0, '#dff4ff'); cg.addColorStop(0.45, a.canopy); cg.addColorStop(1, '#2e6d9e');
    ctx.beginPath();
    ctx.ellipse(0, -56, 25, 44, 0, 0, 7);
    ctx.fillStyle = cg; ctx.fill();
    ctx.strokeStyle = 'rgba(16,42,72,0.55)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-9, -76, 8, 20, 0.32, 0, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
    ctx.strokeStyle = 'rgba(16,42,72,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-24, -44); ctx.quadraticCurveTo(0, -36, 24, -44); ctx.stroke();
    // Nose: spinner + prop, or jet intake glow.
    if (a.kind === 'jet') {
      ctx.beginPath(); ctx.ellipse(0, -118, 17, 15, 0, 0, 7);
      ctx.fillStyle = '#22304a'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -120, 10, 8, 0, 0, 7);
      ctx.fillStyle = '#0e1626'; ctx.fill();
      const eg = ctx.createRadialGradient(0, 112, 1, 0, 112, 30);
      eg.addColorStop(0, 'rgba(140,220,255,0.9)'); eg.addColorStop(1, 'rgba(140,220,255,0)');
      ctx.fillStyle = eg;
      ctx.beginPath(); ctx.ellipse(0, 116, 15, 26, 0, 0, 7); ctx.fill();
    } else {
      this.propDisc(0, -126, a.kind === 'glider' ? 62 : 88, s);
      ctx.beginPath(); ctx.ellipse(0, -124, 13, 17, 0, 0, 7);
      const sg2 = ctx.createLinearGradient(-13, 0, 13, 0);
      sg2.addColorStop(0, shade(acc, 0.75)); sg2.addColorStop(0.5, acc); sg2.addColorStop(1, shade(acc, 0.85));
      ctx.fillStyle = sg2; ctx.fill();
      ctx.strokeStyle = 'rgba(20,40,70,0.35)'; ctx.lineWidth = 1.8; ctx.stroke();
    }
    // Gear legs + wheels.
    if (f.gear) {
      ctx.strokeStyle = '#3a4656'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(side * 30, 34); ctx.lineTo(side * 52, 82); ctx.stroke();
        ctx.fillStyle = '#1c2530';
        ctx.beginPath(); ctx.ellipse(side * 54, 90, 11, 16, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#c8d4e0';
        ctx.beginPath(); ctx.arc(side * 54, 90, 5, 0, 7); ctx.fill();
      }
      ctx.beginPath(); ctx.moveTo(0, -84); ctx.lineTo(0, -52); ctx.stroke();
      ctx.fillStyle = '#1c2530';
      ctx.beginPath(); ctx.ellipse(0, -46, 8, 12, 0, 0, 7); ctx.fill();
    }
    // Nav lights + strobe.
    const blink = (s.time * 1.4) % 1 < 0.12;
    const lights = [[-wingSpan / 2 - 8, wingY - 18, '#ff3b30'], [wingSpan / 2 + 8, wingY - 18, '#2ee66b']];
    for (const [lx, ly, col] of lights) {
      const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 20);
      g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.85; ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(lx, ly, 20, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(lx, ly, 4.4, 0, 7); ctx.fill();
    }
    if (blink) {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.arc(0, 112, 5, 0, 7); ctx.fill();
    }
  }
  propDisc(x, y, r, s) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    g.addColorStop(0, 'rgba(30,40,56,0.05)');
    g.addColorStop(0.78, 'rgba(30,40,56,0.13)');
    g.addColorStop(0.96, 'rgba(30,40,56,0.34)');
    g.addColorStop(1, 'rgba(30,40,56,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.3, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(30,40,56,0.4)'; ctx.lineWidth = 3;
    const a = s.time * 46;
    for (let i = 0; i < 3; i++) {
      const ang = a + i * Math.PI * 2 / 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r * 0.12, Math.sin(ang) * r * 0.04);
      ctx.lineTo(Math.cos(ang) * r * 0.97, Math.sin(ang) * r * 0.29);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawCockpit(s) {
    const { ctx, w, h } = this;
    // Nose + glareshield + instrument panel.
    ctx.fillStyle = shade(s.aircraft.body, 0.92);
    ctx.beginPath();
    ctx.moveTo(w * 0.36, h * 0.72);
    ctx.quadraticCurveTo(w / 2, h * 0.6, w * 0.64, h * 0.72);
    ctx.lineTo(w * 0.64, h * 0.8); ctx.lineTo(w * 0.36, h * 0.8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = s.aircraft.accent;
    ctx.fillRect(w * 0.47, h * 0.655, w * 0.06, 7);
    const panelY = h * 0.78;
    const g = ctx.createLinearGradient(0, panelY, 0, h);
    g.addColorStop(0, '#2a3648'); g.addColorStop(1, '#131c2a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, h); ctx.lineTo(0, panelY + 26);
    ctx.quadraticCurveTo(w / 2, panelY - 34, w, panelY + 26);
    ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(140,200,255,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    // Windshield pillars.
    ctx.strokeStyle = 'rgba(16,26,42,0.9)'; ctx.lineWidth = 17; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(w * 0.03, h * 0.84); ctx.lineTo(w * 0.19, h * 0.02); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w * 0.97, h * 0.84); ctx.lineTo(w * 0.81, h * 0.02); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w * 0.19, h * 0.02); ctx.quadraticCurveTo(w / 2, -h * 0.05, w * 0.81, h * 0.02); ctx.stroke();
    this.gaugeCluster(s, w / 2 - 300, panelY + 12, 600, 1.55);
  }

  gauge(x, y, r, label, value, min, max, unit, accent = '#ffb020') {
    const { ctx } = this;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
    ctx.fillStyle = '#101a2a'; ctx.fill();
    ctx.strokeStyle = 'rgba(160,210,255,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.86, 0, 7);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1; ctx.stroke();
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    for (let i = 0; i <= 10; i++) {
      const a = a0 + (a1 - a0) * i / 10;
      const inner = i % 5 === 0 ? r * 0.68 : r * 0.76;
      ctx.strokeStyle = 'rgba(235,245,255,0.85)';
      ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.3;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
      ctx.lineTo(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86);
      ctx.stroke();
    }
    const t = clamp((value - min) / (max - min), 0, 1);
    const na = a0 + (a1 - a0) * t;
    ctx.strokeStyle = accent; ctx.lineWidth = Math.max(2.4, r * 0.07); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(na) * r * 0.16, y - Math.sin(na) * r * 0.16);
    ctx.lineTo(x + Math.cos(na) * r * 0.74, y + Math.sin(na) * r * 0.74);
    ctx.stroke();
    ctx.fillStyle = '#e8f2fc';
    ctx.beginPath(); ctx.arc(x, y, r * 0.11, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(220,238,255,0.92)';
    ctx.font = `700 ${Math.max(9, r * 0.3)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + r * 0.52);
    ctx.font = `600 ${Math.max(8, r * 0.26)}px system-ui, sans-serif`;
    ctx.fillStyle = accent;
    ctx.fillText(unit, x, y + r * 0.8);
  }

  attitudeGauge(x, y, r, pitch, roll) {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
    ctx.translate(x, y); ctx.rotate(-roll);
    const off = pitch * r * 1.5;
    ctx.fillStyle = '#3a9be0'; ctx.fillRect(-r * 1.5, -r * 1.5 + off, r * 3, r * 1.5);
    ctx.fillStyle = '#8a5a34'; ctx.fillRect(-r * 1.5, off, r * 3, r * 1.5);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-r * 1.5, off - 1.4, r * 3, 2.8);
    ctx.restore();
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
    ctx.strokeStyle = 'rgba(160,210,255,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x, y + r * 0.16);
    ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.62, y);
    ctx.stroke();
    ctx.fillStyle = 'rgba(220,238,255,0.92)';
    ctx.font = `700 ${Math.max(9, r * 0.3)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('ATT', x, y + r * 0.72);
  }

  gaugeCluster(s, x, y, width, scale = 1) {
    const f = s.flight;
    const r = 34 * scale, gap = width / 6;
    const cy = y + r + 6;
    this.gauge(x + gap * 0.5, cy, r, 'SPD', knots(f.speed), 0, 260, `${knots(f.speed)} kt`);
    this.attitudeGauge(x + gap * 1.5, cy, r, f.pitch, f.roll);
    this.gauge(x + gap * 2.5, cy, r, 'ALT', feet(f.y) / 1000, 0, 6, `${feet(f.y)} ft`, '#7fe3f2');
    this.gauge(x + gap * 3.5, cy, r, 'HDG', ((f.heading * 180 / Math.PI) % 360), 0, 360, fmtHeading(f.heading), '#a5e86a');
    this.gauge(x + gap * 4.5, cy, r, 'VSI', f.vy * 196.85 / 1000, -2.5, 2.5, `${Math.round(f.vy * 196.85)} fpm`, '#f2a6c9');
    this.gauge(x + gap * 5.5, cy, r, 'RPM', f.throttle * 100, 0, 110, `${Math.round(f.throttle * 100)}%`, '#ffb020');
  }

  tape(x, y, hgt, label, value, unit, step, fmt) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(10,22,40,0.62)';
    this.roundRect(x, y, 74, hgt, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(150,210,255,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.rect(x + 3, y + 26, 68, hgt - 52); ctx.clip();
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const base = Math.floor(value / step) * step;
    for (let i = -4; i <= 4; i++) {
      const v = base + i * step;
      const yy = y + hgt / 2 - (v - value) / step * 34;
      ctx.fillStyle = 'rgba(230,244,255,0.9)';
      ctx.fillText(fmt(v), x + 12, yy + 4);
      ctx.fillRect(x + 56, yy - 1, 10, 2);
    }
    ctx.restore();
    ctx.fillStyle = '#ffb020';
    ctx.beginPath();
    ctx.moveTo(x + 74, y + hgt / 2 - 11); ctx.lineTo(x + 60, y + hgt / 2); ctx.lineTo(x + 74, y + hgt / 2 + 11);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(9,24,46,0.92)';
    this.roundRect(x + 8, y + hgt / 2 - 14, 58, 28, 8); ctx.fill();
    ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 17px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(fmt(value), x + 37, y + hgt / 2 + 6);
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(200,230,255,0.9)';
    ctx.fillText(`${label} ${unit}`, x + 37, y + 18);
  }
  roundRect(x, y, w, h, r) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  drawHud(s) {
    const { ctx, w, h } = this;
    const f = s.flight;
    // Objective banner.
    ctx.font = '800 21px system-ui, sans-serif';
    const banner = s.banner || '';
    const bw = ctx.measureText(banner).width + 52;
    ctx.fillStyle = 'rgba(9,24,46,0.66)';
    this.roundRect(w / 2 - bw / 2, 16, bw, 42, 21); ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,80,0.65)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#ffd98a'; ctx.textAlign = 'center';
    ctx.fillText(banner, w / 2, 45);
    // Compass strip.
    const cw = 380, cx0 = w / 2 - cw / 2, cy0 = 68;
    ctx.fillStyle = 'rgba(9,24,46,0.5)';
    this.roundRect(cx0, cy0, cw, 30, 10); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.rect(cx0 + 4, cy0, cw - 8, 30); ctx.clip();
    const hdgDeg = ((f.heading * 180 / Math.PI) % 360 + 360) % 360;
    ctx.font = '700 13px system-ui, sans-serif';
    for (let d = -70; d <= 70; d += 10) {
      const deg = Math.round((hdgDeg + d) / 10) * 10;
      const xx = w / 2 + (deg - hdgDeg) * 2.6;
      const label = ((deg % 360) + 360) % 360;
      const card = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[label];
      ctx.fillStyle = card ? '#ffd98a' : 'rgba(225,242,255,0.85)';
      ctx.fillText(card || String(label / 10), xx, cy0 + 20);
    }
    if (s.targetBearing !== null && s.targetBearing !== undefined) {
      let diff = ((s.targetBearing - hdgDeg + 540) % 360) - 180;
      const xx = w / 2 + clamp(diff, -68, 68) * 2.6;
      ctx.fillStyle = '#ffb020';
      ctx.beginPath();
      ctx.moveTo(xx, cy0 + 26); ctx.lineTo(xx - 6, cy0 + 15); ctx.lineTo(xx + 6, cy0 + 15);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(w / 2, cy0 + 4); ctx.lineTo(w / 2 - 6, cy0 + 13); ctx.lineTo(w / 2 + 6, cy0 + 13);
    ctx.closePath(); ctx.fill();
    // Speed / altitude tapes.
    this.tape(22, h * 0.3, 250, 'SPD', knots(f.speed), 'kt', 20, (v) => String(Math.max(0, Math.round(v))));
    this.tape(w - 96, h * 0.3, 250, 'ALT', feet(f.y), 'ft', 200, (v) => String(Math.max(0, Math.round(v))));
    // Score + combo.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(9,24,46,0.55)';
    this.roundRect(w - 238, 16, 216, 66, 14); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 27px system-ui, sans-serif';
    ctx.fillText(String(Math.round(s.score)).padStart(6, '0'), w - 40, 48);
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillStyle = s.combo >= 3 ? '#ffb020' : 'rgba(210,235,255,0.9)';
    ctx.fillText(s.combo > 1 ? `COMBO ×${s.combo}` : `${s.aircraft.name}`, w - 40, 71);
    // Timer + place, top-left.
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(9,24,46,0.55)';
    this.roundRect(22, 16, 216, 66, 14); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 24px system-ui, sans-serif';
    const mm = Math.floor(s.elapsed / 60), ss = Math.floor(s.elapsed % 60);
    ctx.fillText(`${mm}:${String(ss).padStart(2, '0')}`, 40, 47);
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(210,235,255,0.92)';
    ctx.fillText(`${s.biome.name} · ${s.biome.place}`, 40, 70);
    // Gauge panel bottom-left (chase view; cockpit draws its own).
    if (s.camera !== 'cockpit') {
      ctx.fillStyle = 'rgba(9,22,42,0.72)';
      this.roundRect(18, h - 118, 468, 102, 18); ctx.fill();
      ctx.strokeStyle = 'rgba(150,210,255,0.38)'; ctx.lineWidth = 1.4; ctx.stroke();
      this.gaugeCluster(s, 26, h - 112, 452, 0.92);
    }
    // Status bars + chips bottom-centre.
    const bx = w / 2 - 150, by = h - 44;
    const bar = (x, label, frac, col) => {
      ctx.fillStyle = 'rgba(9,24,46,0.6)';
      this.roundRect(x, by, 92, 30, 9); ctx.fill();
      ctx.fillStyle = col;
      this.roundRect(x + 4, by + 17, 84 * clamp(frac, 0, 1), 8, 4); ctx.fill();
      ctx.fillStyle = '#eaf4ff';
      ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(label, x + 8, by + 14);
    };
    bar(bx, 'THROTTLE', f.throttle, '#ffb020');
    bar(bx + 102, 'FUEL', f.fuel / 100, '#7fe3f2');
    bar(bx + 204, 'HULL', f.hull / s.aircraft.hull, f.hull < 35 ? '#ff5a4a' : '#8ede62');
    const chips = [];
    if (f.gear) chips.push('GEAR ▼');
    if (f.flaps) chips.push('FLAPS');
    if (f.brake) chips.push('BRAKE');
    ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center';
    chips.forEach((chip, i) => {
      const x = w / 2 - (chips.length - 1) * 52 + i * 104;
      ctx.fillStyle = 'rgba(20,90,50,0.78)';
      this.roundRect(x - 46, by - 40, 92, 28, 9); ctx.fill();
      ctx.fillStyle = '#c9ffd8';
      ctx.fillText(chip, x, by - 21);
    });
    // Minimap bottom-right.
    this.minimap(s, w - 196, h - 196, 178);
    // Objective marker.
    if (s.target && s.camera !== 'cockpit' || s.target) {
      const p = this.project(s.target.x, s.target.y + (s.target.kind === 'pad' ? 60 : 0), s.target.z);
      const dist = Math.hypot(s.target.x - f.x, s.target.z - f.z);
      if (p && dist > 130) {
        const mx = clamp(p.x, 130, w - 130), my = clamp(p.y, 130, h - 190);
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#ffb020';
        ctx.fillRect(-9, -9, 18, 18);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4; ctx.strokeRect(-9, -9, 18, 18);
        ctx.restore();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 16px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 5;
        ctx.fillText(`${Math.round(dist)} m`, mx, my + 34);
        ctx.shadowBlur = 0;
      }
    }
    // Centre message + score popup.
    if (s.message) {
      ctx.font = '800 26px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 8;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(s.message, w / 2, h * 0.24);
      ctx.shadowBlur = 0;
    }
    if (s.popup) {
      const t = s.popup.t;
      ctx.font = '900 34px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.globalAlpha = clamp(1.9 - t, 0, 1);
      ctx.shadowColor = 'rgba(30,20,0,0.75)'; ctx.shadowBlur = 9;
      ctx.fillStyle = s.popup.colour || '#ffd98a';
      ctx.fillText(s.popup.text, w / 2, h * 0.36 - t * 46);
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    }
    // Warnings.
    const agl = f.y - Math.max(0, terrainHeight(s.biome.id, f.x, f.z));
    let warn = null;
    if (f.stalled) warn = '⚠ STALL — NOSE DOWN, ADD POWER';
    else if (agl < 55 && f.vy < -8) warn = '⚠ PULL UP';
    else if (f.fuel <= 0) warn = '⚠ FUEL EMPTY — GLIDE HOME';
    else if (f.hull < 35) warn = '⚠ HULL CRITICAL';
    if (warn && (s.time * 2) % 1 < 0.78) {
      ctx.font = '900 22px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(150,24,18,0.82)';
      const ww = ctx.measureText(warn).width + 44;
      this.roundRect(w / 2 - ww / 2, h * 0.155, ww, 38, 12); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(warn, w / 2, h * 0.155 + 27);
    }
    // Wind readout for courier/storm.
    if (s.wind && (Math.abs(s.wind.x) > 1 || Math.abs(s.wind.z) > 1)) {
      ctx.font = '700 14px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(9,24,46,0.55)';
      this.roundRect(22, 92, 150, 30, 9); ctx.fill();
      ctx.fillStyle = '#cfeaff';
      const wspd = Math.round(Math.hypot(s.wind.x, s.wind.z) * 1.944);
      ctx.fillText(`WIND ${wspd} kt →`, 36, 112);
    }
  }

  minimap(s, x, y, size) {
    const { ctx } = this;
    const f = s.flight;
    ctx.fillStyle = 'rgba(9,24,46,0.66)';
    this.roundRect(x, y, size, size, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(150,210,255,0.42)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.rect(x + 4, y + 4, size - 8, size - 8); ctx.clip();
    const scale = size / 3600;
    const mx = (wx) => x + size / 2 + (wx - f.x) * scale;
    const my = (wz) => y + size / 2 - (wz - f.z) * scale;
    // Coast hint: water west.
    ctx.fillStyle = 'rgba(46,140,200,0.5)';
    ctx.fillRect(x, y, Math.max(0, mx(-520) - x), size);
    ctx.fillStyle = 'rgba(120,220,140,0.35)';
    ctx.beginPath(); ctx.arc(mx(TOWN.x), my(TOWN.z), 620 * scale, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mx(RUNWAY.x), my(RUNWAY.z - 450));
    ctx.lineTo(mx(RUNWAY.x), my(RUNWAY.z + 450));
    ctx.stroke();
    s.course.forEach((pt, i) => {
      if (pt.done) return;
      ctx.fillStyle = i === s.targetIdx ? '#ffb020' : 'rgba(150,225,255,0.85)';
      ctx.beginPath(); ctx.arc(mx(pt.x), my(pt.z), i === s.targetIdx ? 5.5 : 3.6, 0, 7); ctx.fill();
    });
    // Plane arrow.
    ctx.save();
    ctx.translate(x + size / 2, y + size / 2);
    ctx.rotate(f.heading);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();
    ctx.fillStyle = 'rgba(210,235,255,0.9)';
    ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('MAP · N↑', x + 12, y + 18);
  }
}
