// Procedural "camera" scenes for the live video feed. Each scene draws a
// plausible industrial view and returns the regions the model attends to, so
// the HUD can draw detections and a patch-level "surprise" heatmap.

import type { PartKind, SceneKind } from '../data/plant';

export const VW = 960;
export const VH = 540;

export interface Det {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  score: number;
  bad: boolean;
}
export interface Blob {
  x: number;
  y: number;
  r: number;
  v: number;
}
export interface FrameOut {
  dets: Det[];
  blobs: Blob[];
  extra?: (ctx: CanvasRenderingContext2D) => void;
}
export interface FrameIn {
  t: number;
  dt: number;
  conf: number;
  baseline: number;
  defect: string;
  part: PartKind;
  okLabel: string;
}

export interface Scene {
  draw(ctx: CanvasRenderingContext2D, f: FrameIn): FrameOut;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const pDefect = (f: FrameIn) => clamp(0.015 + (f.baseline - f.conf) * 2.7, 0, 0.85);
const okScore = (f: FrameIn) => clamp(f.conf + rand(-0.02, 0.02), 0.5, 0.999);
const badScore = () => rand(0.62, 0.93);

// ---------------------------------------------------------------------------
// Part sprites (top-down)
// ---------------------------------------------------------------------------

function metal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, light = 1) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, `rgba(${210 * light},${216 * light},${222 * light},1)`);
  g.addColorStop(0.55, `rgba(${132 * light},${140 * light},${148 * light},1)`);
  g.addColorStop(1, `rgba(${62 * light},${68 * light},${76 * light},1)`);
  return g;
}

function drawPart(ctx: CanvasRenderingContext2D, kind: PartKind, x: number, y: number, rot: number, s: number, defect: string | null, seed: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  switch (kind) {
    case 'housing':
    case 'pump': {
      ctx.fillStyle = metal(ctx, 0, 0, 64);
      ctx.beginPath();
      ctx.arc(0, 0, 64, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      if (kind === 'pump') {
        // motor body
        const g = ctx.createLinearGradient(0, -34, 0, 34);
        g.addColorStop(0, '#2c4f6e');
        g.addColorStop(0.5, '#4f86b3');
        g.addColorStop(1, '#1c3349');
        ctx.fillStyle = g;
        ctx.fillRect(40, -34, 96, 68);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 7; i++) {
          ctx.beginPath();
          ctx.moveTo(52 + i * 12, -34);
          ctx.lineTo(52 + i * 12, 34);
          ctx.stroke();
        }
        ctx.fillStyle = metal(ctx, 0, 0, 64);
        ctx.beginPath();
        ctx.arc(0, 0, 64, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(30,34,40,0.9)';
      ctx.beginPath();
      ctx.arc(0, 0, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = metal(ctx, 0, 0, 30, 0.85);
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0c0f13';
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#15191e';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 52, Math.sin(a) * 52, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (defect) {
        ctx.strokeStyle = 'rgba(240,240,240,0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-40 + (seed % 9), -20);
        ctx.lineTo(-10, 10 + (seed % 7));
        ctx.lineTo(8, 22);
        ctx.stroke();
        ctx.fillStyle = 'rgba(20,20,20,0.7)';
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.arc(30 + ((seed * (i + 3)) % 18), -30 + ((seed * (i + 1)) % 22), 2 + (i % 2), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'casting': {
      ctx.fillStyle = '#6d6a66';
      ctx.beginPath();
      for (let i = 0; i <= 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const r = 58 + Math.sin(a * 3 + seed) * 5 + Math.cos(a * 5 + seed * 2) * 3;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4a4744';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      if (defect) {
        ctx.fillStyle = 'rgba(15,12,10,0.85)';
        for (let i = 0; i < 9; i++) {
          ctx.beginPath();
          ctx.arc(-30 + ((seed * (i + 2)) % 26), 14 + ((seed * (i + 5)) % 18), 1.6 + (i % 3), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'seal': {
      // tray of 3 seals
      ctx.fillStyle = '#c9ccd0';
      ctx.fillRect(-120, -48, 240, 96);
      ctx.shadowColor = 'transparent';
      for (let i = -1; i <= 1; i++) {
        const cx = i * 78;
        const bad = defect && i === (seed % 3) - 1;
        ctx.fillStyle = '#16181b';
        ctx.beginPath();
        ctx.ellipse(cx, 0, 34, bad ? 30 : 34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#c9ccd0';
        ctx.beginPath();
        ctx.arc(cx + (bad ? 3 : 0), 0, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, 0, 29, Math.PI * 1.1, Math.PI * 1.6);
        ctx.stroke();
        if (bad) {
          ctx.strokeStyle = 'rgba(200,200,200,0.7)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(cx + 24, -12);
          ctx.lineTo(cx + 31, -4);
          ctx.stroke();
        }
      }
      break;
    }
    case 'bearing': {
      ctx.fillStyle = metal(ctx, 0, 0, 52);
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#23272c';
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2;
        ctx.fillStyle = metal(ctx, Math.cos(a) * 34, Math.sin(a) * 34, 7, 1.1);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 34, Math.sin(a) * 34, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = metal(ctx, 0, 0, 26, 0.9);
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0c0f13';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      if (defect) {
        ctx.fillStyle = 'rgba(150,80,30,0.7)';
        ctx.beginPath();
        ctx.arc(30, -26, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'impeller': {
      ctx.fillStyle = metal(ctx, 0, 0, 56, 1.05);
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(40,44,50,0.9)';
      ctx.lineWidth = 6;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
        ctx.quadraticCurveTo(Math.cos(a + 0.6) * 36, Math.sin(a + 0.6) * 36, Math.cos(a + 0.9) * 52, Math.sin(a + 0.9) * 52);
        ctx.stroke();
      }
      ctx.fillStyle = '#0c0f13';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'box': {
      ctx.fillStyle = '#9a7a52';
      ctx.fillRect(-78, -58, 156, 116);
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#b8936a';
      ctx.fillRect(-78, -8, 156, 16);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(-78, -58, 156, 6);
      if (!(defect && seed % 2 === 0)) {
        ctx.fillStyle = '#e9ecef';
        ctx.fillRect(18, 18, 48, 30);
        ctx.fillStyle = '#111';
        for (let i = 0; i < 16; i++) ctx.fillRect(22 + i * 2.6, 22, i % 3 === 0 ? 1.8 : 1, 16);
        ctx.fillRect(22, 41, 30, 3);
      }
      if (defect) {
        ctx.fillStyle = 'rgba(40,25,10,0.55)';
        ctx.beginPath();
        ctx.moveTo(-78, -58);
        ctx.lineTo(-30, -58);
        ctx.lineTo(-78, -10);
        ctx.fill();
      }
      break;
    }
  }
  ctx.restore();
}

const PART_NAME: Record<PartKind, string> = {
  housing: 'pump_housing',
  pump: 'pump_assy',
  casting: 'casting',
  seal: 'seal_tray',
  bearing: 'bearing',
  impeller: 'impeller',
  box: 'carton',
};

// ---------------------------------------------------------------------------
// Conveyor inspection (top-down)
// ---------------------------------------------------------------------------

interface Item {
  id: number;
  x: number;
  y: number;
  rot: number;
  vr: number;
  bad: boolean;
  score: number;
  seed: number;
}

class ConveyorScene implements Scene {
  items: Item[] = [];
  next = 0;
  uid = Math.floor(Math.random() * 9000) + 1000;
  draw(ctx: CanvasRenderingContext2D, f: FrameIn): FrameOut {
    const { t, dt } = f;
    const speed = f.part === 'seal' ? 120 : 140;
    // floor
    ctx.fillStyle = '#1d2226';
    ctx.fillRect(0, 0, VW, VH);
    // belt
    const top = 100;
    const bot = 440;
    const bg = ctx.createLinearGradient(0, top, 0, bot);
    bg.addColorStop(0, '#2b3035');
    bg.addColorStop(0.5, '#353a40');
    bg.addColorStop(1, '#262a2f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, top, VW, bot - top);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    const off = (t * speed) % 80;
    for (let x = -80 + off; x < VW + 80; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bot);
      ctx.stroke();
    }
    // rails
    for (const y of [top - 28, bot]) {
      const g = ctx.createLinearGradient(0, y, 0, y + 28);
      g.addColorStop(0, '#5c6670');
      g.addColorStop(0.5, '#9aa4ae');
      g.addColorStop(1, '#3d454d');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, VW, 28);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      for (let x = 20; x < VW; x += 120) ctx.fillRect(x, y + 10, 8, 8);
    }
    // lights
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(0, top, VW, 40);

    // spawn (pre-warm so the first frame is already busy)
    if (!this.items.length && this.next === 0) {
      for (const x of [110, 330, 560, 790]) {
        const bad = Math.random() < pDefect(f);
        this.items.push({ id: this.uid++, x, y: 270 + rand(-26, 26), rot: rand(-0.3, 0.3), vr: rand(-0.12, 0.12), bad, score: bad ? badScore() : okScore(f), seed: Math.floor(rand(1, 999)) });
      }
      this.next = t + 0.4;
    }
    if (t >= this.next) {
      this.next = t + rand(1.3, 1.9);
      const bad = Math.random() < pDefect(f);
      this.items.push({ id: this.uid++, x: -150, y: 270 + rand(-26, 26), rot: rand(-0.3, 0.3), vr: rand(-0.12, 0.12), bad, score: bad ? badScore() : okScore(f), seed: Math.floor(rand(1, 999)) });
    }
    this.items = this.items.filter((p) => p.x < VW + 180);

    // scanner line
    const sx = VW * 0.56;
    const glow = ctx.createLinearGradient(sx - 30, 0, sx + 30, 0);
    glow.addColorStop(0, 'rgba(90,200,255,0)');
    glow.addColorStop(0.5, 'rgba(90,200,255,0.18)');
    glow.addColorStop(1, 'rgba(90,200,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 30, top, 60, bot - top);

    const dets: Det[] = [];
    const blobs: Blob[] = [];
    for (const p of this.items) {
      p.x += speed * dt;
      p.rot += p.vr * dt;
      const s = f.part === 'box' ? 1 : f.part === 'seal' ? 1 : 1.15;
      drawPart(ctx, f.part, p.x, p.y, p.rot, s, p.bad ? f.defect : null, p.seed);
      const hw = (f.part === 'seal' ? 126 : f.part === 'box' ? 90 : f.part === 'pump' ? 100 : 76) * s;
      const hh = (f.part === 'seal' ? 54 : f.part === 'box' ? 66 : 76) * s;
      const cxp = f.part === 'pump' ? p.x + 40 : p.x;
      if (p.x > 120 && p.x < VW - 60) {
        dets.push({ x: cxp - hw, y: p.y - hh, w: hw * 2, h: hh * 2, label: p.bad ? f.defect : `${PART_NAME[f.part]} #${p.id}`, score: p.score, bad: p.bad });
        if (p.bad) blobs.push({ x: p.x - 10, y: p.y, r: 60, v: 0.95 });
        else blobs.push({ x: p.x, y: p.y, r: 50, v: 0.12 });
      }
    }
    return { dets, blobs };
  }
}

// ---------------------------------------------------------------------------
// CNC lathe (side view) — also used for rotating test benches
// ---------------------------------------------------------------------------

class CncScene implements Scene {
  sparks: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  phase = 0;
  draw(ctx: CanvasRenderingContext2D, f: FrameIn): FrameOut {
    const { t, dt } = f;
    const sev = clamp((f.baseline - f.conf) * 4, 0, 1);
    const bg = ctx.createLinearGradient(0, 0, 0, VH);
    bg.addColorStop(0, '#1a2026');
    bg.addColorStop(1, '#0d1013');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, VW, VH);
    // enclosure panels
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 2;
    for (let x = 0; x < VW; x += 160) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, VH);
      ctx.stroke();
    }
    // bed
    ctx.fillStyle = '#2a3036';
    ctx.fillRect(0, 410, VW, 130);
    ctx.fillStyle = '#3a424a';
    ctx.fillRect(0, 404, VW, 10);

    const cy = 250 + Math.sin(t * 46) * 3.2 * sev;
    const R = 78;
    // chuck
    const cg = ctx.createLinearGradient(0, cy - 140, 0, cy + 140);
    cg.addColorStop(0, '#3b434b');
    cg.addColorStop(0.5, '#8c969f');
    cg.addColorStop(1, '#2b3137');
    ctx.fillStyle = cg;
    ctx.fillRect(60, cy - 140, 150, 280);
    this.phase += dt * 24;
    for (let i = 0; i < 3; i++) {
      const a = this.phase + (i * Math.PI * 2) / 3;
      const yy = cy + Math.sin(a) * 110;
      const vis = Math.cos(a);
      if (vis < 0) continue;
      ctx.fillStyle = `rgba(20,24,28,${0.4 + vis * 0.5})`;
      ctx.fillRect(200, yy - 16, 36, 32);
    }
    // workpiece
    const x0 = 230;
    const x1 = 740;
    const wg = ctx.createLinearGradient(0, cy - R, 0, cy + R);
    wg.addColorStop(0, '#4a525a');
    wg.addColorStop(0.3, '#c9d0d6');
    wg.addColorStop(0.5, '#eef2f5');
    wg.addColorStop(0.75, '#8a939b');
    wg.addColorStop(1, '#30363c');
    ctx.fillStyle = wg;
    ctx.fillRect(x0, cy - R, x1 - x0, R * 2);
    const toolX = 300 + ((t * 26) % 380);
    // finished section slightly smaller diameter look: draw groove lines
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 1;
    for (let x = x0 + 4; x < toolX; x += 5) {
      ctx.beginPath();
      ctx.moveTo(x, cy - R + 2);
      ctx.lineTo(x, cy + R - 2);
      ctx.stroke();
    }
    // chatter bands
    if (sev > 0.15) {
      ctx.fillStyle = `rgba(30,30,30,${0.25 * sev})`;
      for (let x = x0 + 20; x < toolX - 10; x += 22) ctx.fillRect(x, cy - R, 6, R * 2);
    }
    // rotating surface marks
    for (let i = 0; i < 6; i++) {
      const a = this.phase * 1.6 + i;
      const vis = Math.cos(a);
      if (vis < 0.1) continue;
      const yy = cy + Math.sin(a) * R * 0.9;
      ctx.strokeStyle = `rgba(255,255,255,${0.18 * vis})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(toolX + 20, yy);
      ctx.lineTo(x1 - 10, yy);
      ctx.stroke();
    }
    // tailstock
    ctx.fillStyle = '#58616a';
    ctx.beginPath();
    ctx.moveTo(x1, cy - 22);
    ctx.lineTo(x1 + 50, cy - 40);
    ctx.lineTo(x1 + 50, cy + 40);
    ctx.lineTo(x1, cy + 22);
    ctx.fill();
    ctx.fillStyle = '#3a4148';
    ctx.fillRect(x1 + 50, cy - 70, 170, 140);

    // tool
    const tipY = cy + R + 2;
    ctx.fillStyle = '#4b535b';
    ctx.fillRect(toolX - 20, tipY + 18, 60, 120);
    ctx.fillStyle = '#d4a13a';
    ctx.beginPath();
    ctx.moveTo(toolX, tipY);
    ctx.lineTo(toolX + 26, tipY + 22);
    ctx.lineTo(toolX - 14, tipY + 22);
    ctx.fill();

    // coolant
    ctx.strokeStyle = 'rgba(160,210,255,0.25)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(toolX + 120, 40);
    ctx.quadraticCurveTo(toolX + 60, 120, toolX + 6, tipY - 4);
    ctx.stroke();

    // sparks / chips
    for (let i = 0; i < 4; i++) this.sparks.push({ x: toolX, y: tipY, vx: rand(-60, 220), vy: rand(-260, -40), life: rand(0.3, 0.8) });
    this.sparks = this.sparks.filter((s) => (s.life -= dt) > 0);
    ctx.lineWidth = 2;
    for (const s of this.sparks) {
      s.vy += 600 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      ctx.strokeStyle = `rgba(255,${180 + Math.random() * 60},90,${s.life})`;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.02, s.y - s.vy * 0.02);
      ctx.stroke();
    }

    const bad = sev > 0.35 && Math.sin(t * 0.9) > -0.4;
    const dets: Det[] = [
      { x: x0 - 4, y: cy - R - 8, w: x1 - x0 + 8, h: R * 2 + 16, label: bad ? f.defect : f.part === 'pump' ? 'shaft_rotation' : 'bore_surface', score: bad ? badScore() : okScore(f), bad },
    ];
    const blobs: Blob[] = [
      { x: toolX, y: tipY - 10, r: 70, v: 0.25 + sev * 0.4 },
      ...(sev > 0.15 ? [{ x: (x0 + toolX) / 2, y: cy, r: 120, v: sev }] : []),
    ];
    const dia = 42 + (f.baseline - f.conf) * 0.09 + rand(-0.0015, 0.0015);
    return {
      dets,
      blobs,
      extra: (c) => {
        // diameter callout
        const mx = toolX - 70;
        c.strokeStyle = bad ? '#ff5d6c' : '#5cc8ff';
        c.fillStyle = c.strokeStyle;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(mx, cy - R);
        c.lineTo(mx, cy + R);
        c.stroke();
        for (const yy of [cy - R, cy + R]) {
          c.beginPath();
          c.moveTo(mx - 8, yy);
          c.lineTo(mx + 8, yy);
          c.stroke();
        }
        c.font = '600 15px "JetBrains Mono", monospace';
        c.fillText(`Ø ${dia.toFixed(3)} mm`, mx + 12, cy - 6);
        c.font = '12px "JetBrains Mono", monospace';
        c.fillStyle = 'rgba(220,230,240,0.7)';
        c.fillText('tol 42.000 +0.025', mx + 12, cy + 12);
        // tool keypoint
        c.strokeStyle = '#a78bfa';
        c.beginPath();
        c.arc(toolX, tipY, 9, 0, Math.PI * 2);
        c.moveTo(toolX - 16, tipY);
        c.lineTo(toolX + 16, tipY);
        c.moveTo(toolX, tipY - 16);
        c.lineTo(toolX, tipY + 16);
        c.stroke();
        // vibration trace
        const bx = 24;
        const by = 96;
        c.fillStyle = 'rgba(5,10,16,0.65)';
        c.fillRect(bx, by, 220, 64);
        c.strokeStyle = 'rgba(255,255,255,0.12)';
        c.strokeRect(bx, by, 220, 64);
        c.fillStyle = 'rgba(220,230,240,0.75)';
        c.font = '11px "JetBrains Mono", monospace';
        c.fillText(`SPINDLE VIB  ${(1.1 + sev * 2.8).toFixed(2)} mm/s RMS`, bx + 8, by + 15);
        c.strokeStyle = sev > 0.3 ? '#ff5d6c' : '#2fe0a5';
        c.beginPath();
        for (let i = 0; i < 200; i++) {
          const xx = bx + 10 + i;
          const yy = by + 42 + Math.sin(i * 0.35 + t * 30) * (3 + sev * 12) * (0.6 + 0.4 * Math.sin(i * 0.05 + t)) + rand(-1, 1) * (1 + sev * 4);
          if (i) c.lineTo(xx, yy);
          else c.moveTo(xx, yy);
        }
        c.stroke();
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Press station (top-down): seal press, bearing press, torque
// ---------------------------------------------------------------------------

class PressScene implements Scene {
  cycle = 3.2;
  lastCycle = -1;
  bad = false;
  ecc = 0;
  ang = 0;
  score = 0.97;
  draw(ctx: CanvasRenderingContext2D, f: FrameIn): FrameOut {
    const { t } = f;
    const c = Math.floor(t / this.cycle);
    const ph = (t % this.cycle) / this.cycle;
    if (c !== this.lastCycle) {
      this.lastCycle = c;
      this.bad = Math.random() < pDefect(f) * 1.1;
      this.ecc = this.bad ? rand(7, 12) : rand(0, 1.5);
      this.ang = rand(0, Math.PI * 2);
      this.score = this.bad ? badScore() : okScore(f);
    }
    // fixture plate
    ctx.fillStyle = '#23292f';
    ctx.fillRect(0, 0, VW, VH);
    const pg = ctx.createRadialGradient(VW / 2, VH / 2, 40, VW / 2, VH / 2, 520);
    pg.addColorStop(0, '#3b434b');
    pg.addColorStop(1, '#1b2026');
    ctx.fillStyle = pg;
    ctx.fillRect(80, 30, VW - 160, VH - 60);
    ctx.fillStyle = '#151a1f';
    for (let x = 120; x < VW - 100; x += 80) for (let y = 70; y < VH - 50; y += 80) {
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // guide rails
    ctx.fillStyle = '#596370';
    ctx.fillRect(0, 120, VW, 12);
    ctx.fillRect(0, VH - 132, VW, 12);

    const ease = (x: number) => 1 - Math.pow(1 - x, 3);
    let px = VW / 2;
    if (ph < 0.22) px = -150 + (VW / 2 + 150) * ease(ph / 0.22);
    else if (ph > 0.8) px = VW / 2 + (VW / 2 + 200) * Math.pow((ph - 0.8) / 0.2, 2);
    const py = VH / 2;
    const pressing = ph > 0.28 && ph < 0.5;
    const seated = ph >= 0.42;
    const measuring = ph >= 0.5 && ph < 0.8;

    // housing (big)
    ctx.save();
    ctx.translate(px, py);
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = metal(ctx, 0, 0, 160);
    ctx.beginPath();
    ctx.arc(0, 0, 160, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#15191e';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 132, Math.sin(a) * 132, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#2a2f35';
    ctx.beginPath();
    ctx.arc(0, 0, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = metal(ctx, 0, 0, 84, 0.7);
    ctx.beginPath();
    ctx.arc(0, 0, 84, 0, Math.PI * 2);
    ctx.fill();
    const ex = Math.cos(this.ang) * this.ecc;
    const ey = Math.sin(this.ang) * this.ecc;
    if (seated) {
      if (f.part === 'seal') {
        ctx.fillStyle = '#121416';
        ctx.beginPath();
        ctx.ellipse(ex, ey, 78, this.bad ? 72 : 78, this.ang, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(ex, ey, 70, Math.PI * 1.05, Math.PI * 1.55);
        ctx.stroke();
        ctx.fillStyle = metal(ctx, ex, ey, 52, 0.8);
        ctx.beginPath();
        ctx.arc(ex, ey, 52, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.part === 'bearing') {
        ctx.fillStyle = metal(ctx, ex, ey, 78, 1.1);
        ctx.beginPath();
        ctx.arc(ex, ey, 78, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22262b';
        ctx.beginPath();
        ctx.arc(ex, ey, 64, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 13; i++) {
          const a = (i / 13) * Math.PI * 2;
          ctx.fillStyle = metal(ctx, ex + Math.cos(a) * 54, ey + Math.sin(a) * 54, 9, 1.1);
          ctx.beginPath();
          ctx.arc(ex + Math.cos(a) * 54, ey + Math.sin(a) * 54, 9, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = metal(ctx, ex, ey, 42, 0.9);
        ctx.beginPath();
        ctx.arc(ex, ey, 42, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#0b0d10';
    ctx.beginPath();
    ctx.arc(f.part === 'housing' ? 0 : ex, f.part === 'housing' ? 0 : ey, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // press ram shadow
    if (pressing) {
      const k = Math.sin(((ph - 0.28) / 0.22) * Math.PI);
      const g = ctx.createRadialGradient(px, py, 20, px, py, 230);
      g.addColorStop(0, `rgba(0,0,0,${0.55 * k})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);
      ctx.strokeStyle = `rgba(200,210,220,${0.35 * k})`;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(px, py, 100 - k * 12, 0, Math.PI * 2);
      ctx.stroke();
    }

    const dets: Det[] = [];
    const blobs: Blob[] = [];
    if (ph > 0.12 && ph < 0.92) {
      const lbl = f.part === 'seal' ? 'shaft_seal' : f.part === 'bearing' ? 'bearing_seat' : 'bolt_pattern';
      const show = seated || f.part === 'housing';
      dets.push({ x: px - 172, y: py - 172, w: 344, h: 344, label: show && this.bad ? f.defect : lbl, score: show ? this.score : okScore(f), bad: show && this.bad });
      blobs.push({ x: px + ex * 4, y: py + ey * 4, r: this.bad && show ? 90 : 70, v: this.bad && show ? 0.95 : 0.14 });
      if (this.bad && show) blobs.push({ x: px + Math.cos(this.ang) * 80, y: py + Math.sin(this.ang) * 80, r: 50, v: 0.8 });
    }
    const bad = this.bad;
    const ecc = this.ecc;
    const ang = this.ang;
    return {
      dets,
      blobs,
      extra: measuring
        ? (c) => {
            const col = bad ? '#ff5d6c' : '#2fe0a5';
            c.setLineDash([6, 5]);
            c.strokeStyle = '#5cc8ff';
            c.lineWidth = 1.5;
            c.beginPath();
            c.arc(px, py, 92, 0, Math.PI * 2);
            c.stroke();
            c.setLineDash([]);
            c.strokeStyle = col;
            c.lineWidth = 2;
            c.beginPath();
            if (f.part === 'housing') {
              for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2 + 0.2;
                const bx = px + Math.cos(a) * 132;
                const by = py + Math.sin(a) * 132;
                c.moveTo(bx + 15, by);
                c.arc(bx, by, 15, 0, Math.PI * 2);
              }
            } else c.arc(px + Math.cos(ang) * ecc, py + Math.sin(ang) * ecc, 78, 0, Math.PI * 2);
            c.stroke();
            // centre marks + eccentricity vector
            c.strokeStyle = '#5cc8ff';
            c.beginPath();
            c.moveTo(px - 10, py);
            c.lineTo(px + 10, py);
            c.moveTo(px, py - 10);
            c.lineTo(px, py + 10);
            c.stroke();
            if (f.part !== 'housing') {
              c.strokeStyle = col;
              c.beginPath();
              c.moveTo(px, py);
              c.lineTo(px + Math.cos(ang) * ecc * 6, py + Math.sin(ang) * ecc * 6);
              c.stroke();
            }
            c.font = '600 14px "JetBrains Mono", monospace';
            c.fillStyle = col;
            const tx = px + 190;
            if (f.part === 'housing') {
              c.fillText(bad ? 'BOLT 5  18.2 Nm ✗' : 'TORQUE 8/8  24.0 Nm ✓', tx, py - 20);
            } else {
              c.fillText(`ECC ${(ecc * 0.04).toFixed(2)} mm ${bad ? '✗' : '✓'}`, tx, py - 20);
              c.fillStyle = 'rgba(220,230,240,0.75)';
              c.font = '12px "JetBrains Mono", monospace';
              c.fillText(`seat depth ${(4.02 + (bad ? -0.21 : rand(-0.01, 0.01))).toFixed(2)} mm`, tx, py);
              c.fillText(`press force ${(bad ? 3.1 : 3.6 + rand(-0.05, 0.05)).toFixed(2)} kN`, tx, py + 18);
            }
          }
        : undefined,
    };
  }
}

// ---------------------------------------------------------------------------
// Robot cell (top-down)
// ---------------------------------------------------------------------------

class RobotScene implements Scene {
  trail: { x: number; y: number }[] = [];
  placed: { x: number; y: number; bad: boolean; score: number }[] = [];
  lastCycle = -1;
  bad = false;
  draw(ctx: CanvasRenderingContext2D, f: FrameIn): FrameOut {
    const { t } = f;
    ctx.fillStyle = '#1b2025';
    ctx.fillRect(0, 0, VW, VH);
    // floor tiles
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    for (let x = 0; x < VW; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, VH);
      ctx.stroke();
    }
    for (let y = 0; y < VH; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(VW, y);
      ctx.stroke();
    }
    // hazard zone
    ctx.save();
    ctx.beginPath();
    ctx.rect(150, 30, VW - 300, VH - 60);
    ctx.rect(170, 50, VW - 340, VH - 100);
    ctx.clip('evenodd');
    for (let i = -40; i < 80; i++) {
      ctx.fillStyle = i % 2 ? '#c9a227' : '#1a1a1a';
      ctx.beginPath();
      ctx.moveTo(i * 20, 0);
      ctx.lineTo(i * 20 + 20, 0);
      ctx.lineTo(i * 20 + 20 - VH, VH);
      ctx.lineTo(i * 20 - VH, VH);
      ctx.fill();
    }
    ctx.restore();
    // infeed conveyor (left) & fixture (right)
    ctx.fillStyle = '#2f353b';
    ctx.fillRect(40, 0, 150, VH);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    const off = (t * 60) % 50;
    for (let y = -50 + off; y < VH; y += 50) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(190, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#2a3138';
    ctx.fillRect(VW - 250, 150, 200, 240);
    ctx.strokeStyle = '#4d5965';
    ctx.lineWidth = 3;
    ctx.strokeRect(VW - 235, 165, 170, 210);

    // cycle
    const cyc = 3.6;
    const c = Math.floor(t / cyc);
    const ph = (t % cyc) / cyc;
    if (c !== this.lastCycle) {
      this.lastCycle = c;
      this.bad = Math.random() < pDefect(f);
    }
    const pickA = Math.PI;
    const placeA = 0;
    const e = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
    let a: number;
    let carrying = false;
    if (ph < 0.15) a = pickA;
    else if (ph < 0.5) {
      a = pickA + (placeA - pickA) * e((ph - 0.15) / 0.35);
      carrying = true;
    } else if (ph < 0.62) {
      a = placeA;
      carrying = ph < 0.56;
    } else a = placeA + (pickA - placeA) * e((ph - 0.62) / 0.38);
    const bx = VW / 2;
    const by = VH / 2 + 20;
    const reach = 0.82 + 0.18 * Math.abs(Math.cos(a));
    const L1 = 175;
    const L2 = 150;
    const ex = bx + Math.cos(a) * (L1 + L2) * reach * 0.96;
    const ey = by + Math.sin(a) * (L1 + L2) * reach * 0.6 - 10;
    // elbow from IK-ish
    const mx = (bx + ex) / 2 + Math.sin(a) * 60;
    const my = (by + ey) / 2 - Math.cos(a) * 60 - 30;

    if (ph >= 0.56 && ph < 0.6 && !this.placed.some((p) => p.x === ex)) {
      this.placed.push({ x: ex + (this.bad ? rand(-22, 22) : 0), y: ey + (this.bad ? rand(-18, 18) : 0), bad: this.bad, score: this.bad ? badScore() : okScore(f) });
      if (this.placed.length > 1) this.placed.shift();
    }
    // waiting part on infeed
    drawPart(ctx, f.part, 115, by - 10, 0, f.part === 'box' ? 0.75 : 0.85, null, 7);
    for (const p of this.placed) drawPart(ctx, f.part, p.x, p.y, p.bad ? 0.22 : 0, f.part === 'box' ? 0.75 : 0.85, null, 3);

    // arm
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#d88a1c';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 12;
    ctx.lineWidth = 46;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(mx, my);
    ctx.stroke();
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#3a3f45';
    ctx.beginPath();
    ctx.arc(bx, by, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0a43a';
    ctx.beginPath();
    ctx.arc(bx, by, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#25292e';
    ctx.beginPath();
    ctx.arc(mx, my, 22, 0, Math.PI * 2);
    ctx.fill();
    if (carrying) drawPart(ctx, f.part, ex, ey, a, f.part === 'box' ? 0.75 : 0.85, null, 5);
    ctx.fillStyle = '#2b3036';
    ctx.fillRect(ex - 22, ey - 22, 44, 44);
    ctx.lineCap = 'butt';

    this.trail.push({ x: ex, y: ey });
    if (this.trail.length > 46) this.trail.shift();

    const dets: Det[] = [];
    const blobs: Blob[] = [{ x: ex, y: ey, r: 70, v: 0.18 }];
    for (const p of this.placed) {
      dets.push({ x: p.x - 80, y: p.y - 80, w: 160, h: 160, label: p.bad ? f.defect : 'placement', score: p.score, bad: p.bad });
      if (p.bad) blobs.push({ x: p.x, y: p.y, r: 90, v: 0.95 });
    }
    const trail = this.trail.slice();
    return {
      dets,
      blobs,
      extra: (cx) => {
        cx.strokeStyle = 'rgba(167,139,250,0.65)';
        cx.lineWidth = 2;
        cx.beginPath();
        trail.forEach((p, i) => (i ? cx.lineTo(p.x, p.y) : cx.moveTo(p.x, p.y)));
        cx.stroke();
        cx.strokeStyle = '#5cc8ff';
        cx.lineWidth = 2;
        cx.beginPath();
        cx.moveTo(bx, by);
        cx.lineTo(mx, my);
        cx.lineTo(ex, ey);
        cx.stroke();
        for (const [x, y] of [[bx, by], [mx, my], [ex, ey]]) {
          cx.fillStyle = '#0b1220';
          cx.beginPath();
          cx.arc(x, y, 7, 0, Math.PI * 2);
          cx.fill();
          cx.strokeStyle = '#5cc8ff';
          cx.stroke();
        }
        cx.font = '12px "JetBrains Mono", monospace';
        cx.fillStyle = 'rgba(220,230,240,0.8)';
        cx.fillText(`J1 ${((a * 180) / Math.PI).toFixed(1)}°  TCP (${ex.toFixed(0)}, ${ey.toFixed(0)})`, ex + 26, ey - 26);
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Thermal (LWIR) — leak test, performance bench, curing oven
// ---------------------------------------------------------------------------

const IRON: [number, number, number][] = (() => {
  const stops: [number, [number, number, number]][] = [
    [0, [0, 0, 10]],
    [0.15, [30, 0, 90]],
    [0.35, [140, 0, 140]],
    [0.55, [220, 50, 40]],
    [0.75, [255, 150, 0]],
    [0.9, [255, 225, 80]],
    [1, [255, 255, 235]],
  ];
  const lut: [number, number, number][] = [];
  for (let i = 0; i < 256; i++) {
    const v = i / 255;
    let j = 0;
    while (j < stops.length - 2 && v > stops[j + 1][0]) j++;
    const [a, ca] = stops[j];
    const [b, cb] = stops[j + 1];
    const k = (v - a) / (b - a);
    lut.push([ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k]);
  }
  return lut;
})();

class ThermalScene implements Scene {
  lo = document.createElement('canvas');
  lctx: CanvasRenderingContext2D;
  out = document.createElement('canvas');
  octx: CanvasRenderingContext2D;
  mode: 'leak' | 'bench' | 'oven';
  racks: { x: number; bad: boolean; score: number; id: number }[] = [];
  next = 0;
  uid = 300;
  constructor(mode: 'leak' | 'bench' | 'oven') {
    this.mode = mode;
    this.lo.width = 192;
    this.lo.height = 108;
    this.out.width = 192;
    this.out.height = 108;
    this.lctx = this.lo.getContext('2d', { willReadFrequently: true })!;
    this.octx = this.out.getContext('2d')!;
  }
  draw(ctx: CanvasRenderingContext2D, f: FrameIn): FrameOut {
    const { t, dt } = f;
    const sev = clamp((f.baseline - f.conf) * 4, 0, 1);
    const l = this.lctx;
    const S = 192 / VW;
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.fillStyle = 'rgb(38,38,38)';
    l.fillRect(0, 0, 192, 108);
    l.setTransform(S, 0, 0, S, 0, 0);
    const heat = (v: number, a = 1) => `rgba(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)},${a})`;
    const dets: Det[] = [];
    const blobs: Blob[] = [];
    let spots: { x: number; y: number; temp: number; bad: boolean }[] = [];

    if (this.mode === 'oven') {
      // racks travelling through zones
      const bgG = l.createLinearGradient(0, 0, VW, 0);
      bgG.addColorStop(0, heat(0.22));
      bgG.addColorStop(1, heat(0.46));
      l.fillStyle = bgG;
      l.fillRect(0, 0, VW, VH);
      if (!this.racks.length && this.next === 0) {
        for (const x of [60, 230, 400, 570, 740, 910]) {
          const bad = Math.random() < pDefect(f) * 1.2;
          this.racks.push({ x, bad, score: bad ? badScore() : okScore(f), id: this.uid++ });
        }
        this.next = t + 1.2;
      }
      if (t >= this.next) {
        this.next = t + 2.43;
        const bad = Math.random() < pDefect(f) * 1.2;
        this.racks.push({ x: -120, bad, score: bad ? badScore() : okScore(f), id: this.uid++ });
      }
      this.racks = this.racks.filter((r) => r.x < VW + 140);
      // zone heaters
      for (let z = 0; z < 4; z++) {
        const v = z === 2 ? 0.62 - sev * 0.25 : 0.62;
        l.fillStyle = heat(v, 0.5);
        l.fillRect(z * 240 + 20, 20, 200, 26);
        l.fillRect(z * 240 + 20, VH - 46, 200, 26);
      }
      for (const r of this.racks) {
        r.x += 70 * dt;
        const prog = clamp(r.x / VW, 0, 1);
        let v = 0.35 + prog * 0.5;
        if (r.x > 480 && r.x < 720) v -= sev * 0.25 * (r.bad ? 1.4 : 1);
        if (r.x > 720) v -= sev * 0.18 * (r.bad ? 1.4 : 1);
        for (let i = 0; i < 3; i++) {
          l.fillStyle = heat(v);
          l.beginPath();
          l.arc(r.x, 150 + i * 120, 46, 0, Math.PI * 2);
          l.fill();
          l.fillStyle = heat(v * 0.8);
          l.beginPath();
          l.arc(r.x, 150 + i * 120, 16, 0, Math.PI * 2);
          l.fill();
        }
        l.fillStyle = heat(v * 0.7);
        l.fillRect(r.x - 4, 90, 8, 380);
        const temp = 120 + v * 110;
        if (r.x > 560 && r.x < VW - 60) {
          const bad = r.bad && sev > 0.2;
          dets.push({ x: r.x - 60, y: 92, w: 120, h: 356, label: bad ? f.defect : `rack #${r.id}`, score: bad ? r.score : okScore(f), bad });
          spots.push({ x: r.x, y: 270, temp, bad });
          if (bad) blobs.push({ x: r.x, y: 270, r: 110, v: 0.9 });
        }
      }
    } else {
      // pump on test stand
      const cx = VW / 2 - 40;
      const cy = VH / 2;
      const run = this.mode === 'bench' ? 0.72 : 0.5;
      // pipes
      l.fillStyle = heat(0.42);
      l.fillRect(0, cy - 26, cx - 120, 52);
      l.fillRect(cx + 90, cy - 200, 52, 140);
      l.fillRect(cx + 90, cy - 200, VW, 52);
      // motor
      const mg = l.createLinearGradient(cx + 60, 0, cx + 360, 0);
      mg.addColorStop(0, heat(run + 0.08));
      mg.addColorStop(1, heat(run - 0.05));
      l.fillStyle = mg;
      l.fillRect(cx + 70, cy - 74, 300, 148);
      // housing
      const hg = l.createRadialGradient(cx, cy, 10, cx, cy, 150);
      hg.addColorStop(0, heat(this.mode === 'leak' ? 0.52 : 0.6));
      hg.addColorStop(1, heat(0.34));
      l.fillStyle = hg;
      l.beginPath();
      l.arc(cx, cy, 140, 0, Math.PI * 2);
      l.fill();
      // bearing hotspots
      const hot = this.mode === 'bench' ? 0.85 + sev * 0.15 : 0.64;
      l.fillStyle = heat(hot);
      l.beginPath();
      l.arc(cx + 95, cy, 22, 0, Math.PI * 2);
      l.fill();
      spots.push({ x: cx + 95, y: cy, temp: 40 + hot * 50, bad: this.mode === 'bench' && sev > 0.3 });
      // leak plume (cool water jet at shaft seal)
      const leak = this.mode === 'leak' && Math.random() < 0.02 + sev * 1.2;
      const leakOn = this.mode === 'leak' && sev > 0.12 && Math.sin(t * 1.7) > -0.3;
      if (leakOn || leak) {
        for (let i = 0; i < 14; i++) {
          const k = (t * 1.6 + i / 14) % 1;
          l.fillStyle = heat(0.08, 0.5 * (1 - k));
          l.beginPath();
          l.arc(cx + 70 + k * 30, cy + 40 + k * 220, 10 + k * 26, 0, Math.PI * 2);
          l.fill();
        }
        spots.push({ x: cx + 74, y: cy + 60, temp: 12.4, bad: true });
        blobs.push({ x: cx + 80, y: cy + 90, r: 110, v: 0.95 });
      }
      const bad = (this.mode === 'leak' && leakOn) || (this.mode === 'bench' && sev > 0.3);
      dets.push({ x: cx - 160, y: cy - 160, w: 540, h: 320, label: bad ? f.defect : this.mode === 'leak' ? 'pump_under_pressure' : 'pump_running', score: bad ? badScore() : okScore(f), bad });
      blobs.push({ x: cx + 95, y: cy, r: 60, v: 0.18 });
      spots.push({ x: cx - 60, y: cy - 60, temp: 28 + run * 20, bad: false });
    }

    // sensor noise
    l.setTransform(1, 0, 0, 1, 0, 0);
    const img = l.getImageData(0, 0, 192, 108);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = clamp(d[i] + (Math.random() - 0.5) * 10, 0, 255) | 0;
      const c = IRON[v];
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
    }
    this.octx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.out, 0, 0, VW, VH);

    spots = spots.slice(0, 4);
    return {
      dets,
      blobs,
      extra: (c) => {
        // spot temps
        for (const s of spots) {
          c.strokeStyle = s.bad ? '#ff5d6c' : '#ffffff';
          c.lineWidth = 1.5;
          c.beginPath();
          c.moveTo(s.x - 12, s.y);
          c.lineTo(s.x + 12, s.y);
          c.moveTo(s.x, s.y - 12);
          c.lineTo(s.x, s.y + 12);
          c.stroke();
          c.font = '600 13px "JetBrains Mono", monospace';
          c.fillStyle = s.bad ? '#ff8a95' : '#ffffff';
          c.fillText(`${s.temp.toFixed(1)}°C`, s.x + 14, s.y - 8);
        }
        // colour scale
        const x = VW - 38;
        const y0 = 110;
        const h = 300;
        for (let i = 0; i < h; i++) {
          const col = IRON[Math.round((1 - i / h) * 255)];
          c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
          c.fillRect(x, y0 + i, 12, 1);
        }
        c.strokeStyle = 'rgba(255,255,255,0.4)';
        c.strokeRect(x, y0, 12, h);
        c.font = '11px "JetBrains Mono", monospace';
        c.fillStyle = 'rgba(255,255,255,0.8)';
        c.textAlign = 'right';
        const [hi, lo] = this.mode === 'oven' ? ['230°C', '120°C'] : ['90°C', '10°C'];
        c.fillText(hi, x - 6, y0 + 10);
        c.fillText(lo, x - 6, y0 + h);
        c.textAlign = 'left';
        c.fillStyle = 'rgba(255,255,255,0.75)';
        c.fillText('LWIR 8–14 µm · ε 0.92', 24, VH - 22);
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Powder coat booth (side view)
// ---------------------------------------------------------------------------

class PaintScene implements Scene {
  parts: { x: number; cov: number; bad: boolean; score: number; id: number; sw: number }[] = [];
  next = 0;
  uid = 7100;
  pts: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  draw(ctx: CanvasRenderingContext2D, f: FrameIn): FrameOut {
    const { t, dt } = f;
    const bg = ctx.createLinearGradient(0, 0, 0, VH);
    bg.addColorStop(0, '#5b6670');
    bg.addColorStop(1, '#2e353c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, VW, VH);
    // booth haze
    const hz = ctx.createRadialGradient(VW * 0.45, VH * 0.55, 30, VW * 0.45, VH * 0.55, 420);
    hz.addColorStop(0, 'rgba(120,170,220,0.35)');
    hz.addColorStop(1, 'rgba(120,170,220,0)');
    ctx.fillStyle = hz;
    ctx.fillRect(0, 0, VW, VH);
    // rail
    ctx.fillStyle = '#20262c';
    ctx.fillRect(0, 34, VW, 18);
    if (!this.parts.length && this.next === 0) {
      for (const x of [80, 260, 440, 620, 800]) {
        const bad = Math.random() < pDefect(f);
        this.parts.push({ x, cov: x > 300 ? 1 : 0, bad, score: bad ? badScore() : okScore(f), id: this.uid++, sw: rand(0, 6) });
      }
      this.next = t + 0.6;
    }
    if (t >= this.next) {
      this.next = t + 2.1;
      const bad = Math.random() < pDefect(f);
      this.parts.push({ x: -100, cov: 0, bad, score: bad ? badScore() : okScore(f), id: this.uid++, sw: rand(0, 6) });
    }
    this.parts = this.parts.filter((p) => p.x < VW + 120);
    const gunX = VW * 0.42;
    const dets: Det[] = [];
    const blobs: Blob[] = [];
    for (const p of this.parts) {
      p.x += 85 * dt;
      if (Math.abs(p.x - gunX) < 160) p.cov = Math.min(1, p.cov + dt * 0.7);
      const sway = Math.sin(t * 2 + p.sw) * 4;
      const px = p.x + sway;
      ctx.strokeStyle = '#9aa4ad';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x, 52);
      ctx.lineTo(px, 150);
      ctx.stroke();
      // housing side profile
      const base = [130, 138, 146];
      const coat = [34, 92, 168];
      const k = p.cov;
      const col = base.map((b, i) => Math.round(b + (coat[i] - b) * k));
      const g = ctx.createLinearGradient(px - 80, 0, px + 80, 0);
      g.addColorStop(0, `rgb(${col.map((c) => c * 0.55).join(',')})`);
      g.addColorStop(0.45, `rgb(${col.join(',')})`);
      g.addColorStop(1, `rgb(${col.map((c) => c * 0.5).join(',')})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(px - 80, 150, 160, 220, 30);
      ctx.fill();
      ctx.fillRect(px - 110, 230, 220, 40);
      if (p.bad && k > 0.5) {
        ctx.fillStyle = 'rgba(150,155,160,0.9)';
        ctx.beginPath();
        ctx.ellipse(px + 30, 300, 26, 16, 0.3, 0, Math.PI * 2);
        ctx.ellipse(px - 36, 200, 14, 9, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (px > 470 && px < VW - 80) {
        dets.push({ x: px - 120, y: 140, w: 240, h: 245, label: p.bad ? f.defect : `coverage ${(92 + k * 7.4).toFixed(1)}%`, score: p.score, bad: p.bad });
        blobs.push({ x: px, y: 260, r: p.bad ? 110 : 70, v: p.bad ? 0.92 : 0.1 });
      }
    }
    // spray guns + particles
    for (let i = 0; i < 14; i++) this.pts.push({ x: gunX - 220, y: rand(200, 360), vx: rand(380, 520), vy: rand(-60, 60), life: rand(0.4, 0.8) });
    this.pts = this.pts.filter((p) => (p.life -= dt) > 0);
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.pts) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.fillStyle = `rgba(110,160,230,${p.life * 0.3})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2 + (1 - p.life) * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#1b2025';
    ctx.fillRect(gunX - 290, 250, 80, 34);
    ctx.fillRect(gunX - 250, 284, 18, 200);
    return { dets, blobs };
  }
}

export function createScene(kind: SceneKind, stationId: string): Scene {
  switch (kind) {
    case 'conveyor':
      return new ConveyorScene();
    case 'cnc':
      return new CncScene();
    case 'press':
      return new PressScene();
    case 'robot':
      return new RobotScene();
    case 'paint':
      return new PaintScene();
    case 'thermal':
      return new ThermalScene(stationId === 'C3' ? 'oven' : stationId === 'E1' ? 'leak' : 'bench');
  }
}

// ---------------------------------------------------------------------------
// Post FX + HUD
// ---------------------------------------------------------------------------

let grain: HTMLCanvasElement[] | null = null;
function grains() {
  if (grain) return grain;
  grain = Array.from({ length: 4 }, () => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const x = c.getContext('2d')!;
    const img = x.createImageData(256, 256);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return c;
  });
  return grain;
}

export function postFX(ctx: CanvasRenderingContext2D, thermal: boolean) {
  // colour grade
  if (!thermal) {
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = 'rgba(40,110,130,0.35)';
    ctx.fillRect(0, 0, VW, VH);
    ctx.globalCompositeOperation = 'source-over';
  }
  // grain
  const g = grains()[Math.floor(Math.random() * 4)];
  ctx.globalAlpha = 0.07;
  ctx.globalCompositeOperation = 'overlay';
  const ox = Math.random() * 256;
  const oy = Math.random() * 256;
  for (let x = -ox; x < VW; x += 256) for (let y = -oy; y < VH; y += 256) ctx.drawImage(g, x, y);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  // scanlines
  ctx.fillStyle = 'rgba(0,0,0,0.09)';
  for (let y = 0; y < VH; y += 3) ctx.fillRect(0, y, VW, 1);
  // vignette
  const v = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.35, VW / 2, VH / 2, VW * 0.62);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, VW, VH);
}

export function drawHeat(ctx: CanvasRenderingContext2D, blobs: Blob[], t: number) {
  const cell = 32;
  const cols = Math.ceil(VW / cell);
  const rows = Math.ceil(VH / cell);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const x = i * cell + cell / 2;
      const y = j * cell + cell / 2;
      let v = 0.03 + 0.03 * Math.sin(i * 1.7 + j * 2.3 + t * 2);
      for (const b of blobs) {
        const d2 = (x - b.x) ** 2 + (y - b.y) ** 2;
        v += b.v * Math.exp(-d2 / (2 * b.r * b.r));
      }
      v = Math.min(1, v);
      if (v < 0.08) continue;
      const r = 255;
      const g = Math.round(220 * (1 - v));
      const bl = Math.round(60 * (1 - v));
      ctx.fillStyle = `rgba(${r},${g},${bl},${v * 0.5})`;
      ctx.fillRect(i * cell + 1, j * cell + 1, cell - 2, cell - 2);
    }
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= cols; i++) {
    ctx.moveTo(i * cell, 0);
    ctx.lineTo(i * cell, VH);
  }
  for (let j = 0; j <= rows; j++) {
    ctx.moveTo(0, j * cell);
    ctx.lineTo(VW, j * cell);
  }
  ctx.stroke();
}

export function drawDets(ctx: CanvasRenderingContext2D, dets: Det[]) {
  for (const d of dets) {
    const col = d.bad ? '#ff4d5e' : '#2fe0a5';
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    const L = Math.min(22, d.w / 4, d.h / 4);
    ctx.beginPath();
    // corner brackets
    ctx.moveTo(d.x, d.y + L);
    ctx.lineTo(d.x, d.y);
    ctx.lineTo(d.x + L, d.y);
    ctx.moveTo(d.x + d.w - L, d.y);
    ctx.lineTo(d.x + d.w, d.y);
    ctx.lineTo(d.x + d.w, d.y + L);
    ctx.moveTo(d.x + d.w, d.y + d.h - L);
    ctx.lineTo(d.x + d.w, d.y + d.h);
    ctx.lineTo(d.x + d.w - L, d.y + d.h);
    ctx.moveTo(d.x + L, d.y + d.h);
    ctx.lineTo(d.x, d.y + d.h);
    ctx.lineTo(d.x, d.y + d.h - L);
    ctx.stroke();
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    ctx.strokeRect(d.x, d.y, d.w, d.h);
    ctx.globalAlpha = 1;
    // tag
    ctx.font = '600 16px "JetBrains Mono", monospace';
    const text = `${d.label}  ${d.score.toFixed(2)}`;
    const tw = ctx.measureText(text).width + 14;
    const ty = d.y - 27 < 4 ? d.y + 4 : d.y - 27;
    ctx.fillStyle = d.bad ? 'rgba(255,77,94,0.92)' : 'rgba(10,30,26,0.85)';
    ctx.fillRect(d.x, ty, tw, 24);
    ctx.fillStyle = d.bad ? '#fff' : '#2fe0a5';
    ctx.fillText(text, d.x + 7, ty + 17.5);
  }
}

export function drawHUD(
  ctx: CanvasRenderingContext2D,
  o: { cam: string; name: string; clock: string; conf: number; thr: number; t: number; alert: boolean; latency: number; thermal: boolean },
) {
  ctx.save();
  // viewfinder corners
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  const m = 16;
  const L = 34;
  ctx.beginPath();
  ctx.moveTo(m, m + L);
  ctx.lineTo(m, m);
  ctx.lineTo(m + L, m);
  ctx.moveTo(VW - m - L, m);
  ctx.lineTo(VW - m, m);
  ctx.lineTo(VW - m, m + L);
  ctx.moveTo(VW - m, VH - m - L);
  ctx.lineTo(VW - m, VH - m);
  ctx.lineTo(VW - m - L, VH - m);
  ctx.moveTo(m + L, VH - m);
  ctx.lineTo(m, VH - m);
  ctx.lineTo(m, VH - m - L);
  ctx.stroke();

  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(`${o.cam}  ▸  ${o.name.toUpperCase()}`, 32, 46);
  ctx.font = '15px "JetBrains Mono", monospace';
  const blink = Math.floor(o.t * 1.6) % 2 === 0;
  ctx.fillStyle = blink ? '#ff4d5e' : 'rgba(255,77,94,0.25)';
  ctx.beginPath();
  ctx.arc(38, 66, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(`REC  ${o.clock}`, 52, 71);

  ctx.textAlign = 'right';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(167,139,250,0.95)';
  ctx.fillText('V-JEPA 2 · ViT-L/16 · attentive probe', VW - 32, 46);
  ctx.font = '14px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText(`${o.thermal ? 'LWIR 30 fps' : '1920×1080 · 30 fps'} · clip 16f · ${o.latency} ms`, VW - 32, 69);
  ctx.textAlign = 'left';

  // confidence readout
  const col = o.conf < o.thr ? '#ff4d5e' : o.conf < o.thr + 0.05 ? '#f5c542' : '#2fe0a5';
  const bx = 32;
  const by = VH - 70;
  ctx.fillStyle = 'rgba(5,10,16,0.7)';
  ctx.fillRect(bx - 8, by - 30, 290, 64);
  ctx.font = '13px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillText('QUALITY CONFIDENCE', bx, by - 11);
  ctx.font = '700 27px "JetBrains Mono", monospace';
  ctx.fillStyle = col;
  ctx.fillText(o.conf.toFixed(3), bx, by + 16);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(bx + 116, by + 6, 150, 9);
  ctx.fillStyle = col;
  ctx.fillRect(bx + 116, by + 6, 150 * Math.max(0, (o.conf - 0.5) / 0.5), 9);
  ctx.fillStyle = '#fff';
  ctx.fillRect(bx + 116 + 150 * ((o.thr - 0.5) / 0.5), by + 1, 2, 19);

  if (o.alert) {
    const a = 0.5 + 0.5 * Math.sin(o.t * 6);
    ctx.strokeStyle = `rgba(255,77,94,${0.4 + a * 0.5})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, VW - 6, VH - 6);
    ctx.fillStyle = `rgba(255,77,94,${0.75 + a * 0.25})`;
    ctx.font = '700 17px "Inter Variable", sans-serif';
    const txt = '⚠  QUALITY BELOW THRESHOLD';
    const w = ctx.measureText(txt).width + 28;
    ctx.fillRect(VW / 2 - w / 2, 90, w, 34);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(txt, VW / 2, 113);
    ctx.textAlign = 'left';
  }
  ctx.restore();
}
