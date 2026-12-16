import * as THREE from 'three';

const DISPLAY_FONT = 'Impact, "Arial Black", "Helvetica Neue", sans-serif';
const UI_FONT = '"Trebuchet MS", "Avenir Next", "Segoe UI", sans-serif';

function makeCanvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function finish(canvas: HTMLCanvasElement, opts: { repeat?: [number, number]; srgb?: boolean } = {}): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (opts.srgb !== false) tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Red-and-white gingham tablecloth. */
export function makeGinghamTexture(repeatX = 14, repeatY = 26): THREE.CanvasTexture | null {
  const c = makeCanvas(128, 128);
  if (!c) return null;
  const { ctx } = c;
  ctx.fillStyle = '#fff4e6';
  ctx.fillRect(0, 0, 128, 128);
  // soft warm shading bands
  ctx.fillStyle = 'rgba(255, 214, 150, 0.16)';
  for (let i = 0; i < 128; i += 16) ctx.fillRect(0, i, 128, 8);
  ctx.fillStyle = 'rgba(200, 16, 46, 0.42)';
  for (let i = 0; i < 128; i += 64) ctx.fillRect(i, 0, 32, 128);
  for (let i = 0; i < 128; i += 64) ctx.fillRect(0, i, 128, 32);
  ctx.fillStyle = 'rgba(140, 8, 30, 0.25)';
  for (let i = 0; i < 128; i += 64) for (let j = 0; j < 128; j += 64) ctx.fillRect(i, j, 32, 32);
  // woven noise
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '60,30,20'},${Math.random() * 0.05})`;
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 1);
  }
  return finish(c.canvas, { repeat: [repeatX, repeatY] });
}

/** Warm oak wood grain. */
export function makeWoodTexture(base = '#7a4a22', dark = '#4a2a10', light = '#a06a38'): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const { ctx } = c;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    const y = Math.random() * 256;
    const amp = 2 + Math.random() * 6;
    ctx.strokeStyle = Math.random() > 0.45 ? dark : light;
    ctx.globalAlpha = 0.12 + Math.random() * 0.22;
    ctx.lineWidth = 0.6 + Math.random() * 2.2;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const yy = y + Math.sin((x / 256) * Math.PI * 2 + i) * amp;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // knots
  for (let k = 0; k < 3; k++) {
    const kx = 30 + Math.random() * 196;
    const ky = 30 + Math.random() * 196;
    for (let r = 3; r < 16; r += 3) {
      ctx.strokeStyle = dark;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(kx, ky, r, r * 0.55, 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  return finish(c.canvas, { repeat: [2, 2] });
}

/** Brick wall for the oven housing. */
export function makeBrickTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(128, 128);
  if (!c) return null;
  const { ctx } = c;
  ctx.fillStyle = '#3b2a26';
  ctx.fillRect(0, 0, 128, 128);
  const bw = 32;
  const bh = 16;
  for (let row = 0; row < 128 / bh; row++) {
    for (let col = -1; col < 128 / bw + 1; col++) {
      const x = col * bw + (row % 2 ? bw / 2 : 0);
      const y = row * bh;
      ctx.fillStyle = row % 3 === 0 ? '#a4482f' : row % 3 === 1 ? '#8e3a28' : '#b4553a';
      ctx.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
      ctx.fillStyle = 'rgba(255,200,150,0.12)';
      ctx.fillRect(x + 1.5, y + 1.5, bw - 3, 2);
    }
  }
  return finish(c.canvas, { repeat: [2, 2] });
}

/** Top-down pepperoni pizza for the pop bumpers. */
export function makePizzaTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const { ctx } = c;
  const cx = 128;
  ctx.clearRect(0, 0, 256, 256);
  // crust
  ctx.fillStyle = '#c98336';
  ctx.beginPath();
  ctx.arc(cx, cx, 124, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a8631f';
  ctx.beginPath();
  ctx.arc(cx, cx, 121, 0, Math.PI * 2);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#8a4c14';
  ctx.stroke();
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    ctx.fillStyle = 'rgba(90,45,10,0.35)';
    ctx.beginPath();
    ctx.ellipse(cx + Math.cos(a) * 110, cx + Math.sin(a) * 110, 6, 3, a, 0, Math.PI * 2);
    ctx.fill();
  }
  // sauce + cheese
  ctx.fillStyle = '#d7263d';
  ctx.beginPath();
  ctx.arc(cx, cx, 104, 0, Math.PI * 2);
  ctx.fill();
  const cheese = ctx.createRadialGradient(110, 100, 10, cx, cx, 104);
  cheese.addColorStop(0, '#ffe9a8');
  cheese.addColorStop(0.7, '#f7cf6b');
  cheese.addColorStop(1, '#e8b04a');
  ctx.fillStyle = cheese;
  ctx.beginPath();
  ctx.arc(cx, cx, 100, 0, Math.PI * 2);
  ctx.fill();
  // cheese blobs + sauce peeking
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 84;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(214,38,61,0.5)' : 'rgba(255,245,200,0.55)';
    ctx.beginPath();
    ctx.ellipse(cx + Math.cos(a) * r, cx + Math.sin(a) * r, 8 + Math.random() * 10, 6 + Math.random() * 8, a, 0, Math.PI * 2);
    ctx.fill();
  }
  // pepperoni
  const pepperoni: [number, number][] = [
    [-48, -42],
    [40, -52],
    [58, 22],
    [-20, 38],
    [-62, 30],
    [6, -6],
    [-10, 74],
    [64, -14],
    [-38, -4],
  ];
  for (const [dx, dy] of pepperoni) {
    ctx.fillStyle = '#8f1d15';
    ctx.beginPath();
    ctx.arc(cx + dx + 2, cx + dy + 3, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c62f22';
    ctx.beginPath();
    ctx.arc(cx + dx, cx + dy, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,150,120,0.45)';
    ctx.beginPath();
    ctx.arc(cx + dx - 6, cx + dy - 6, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(120,20,15,0.5)';
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.arc(cx + dx + (Math.random() - 0.5) * 24, cx + dy + (Math.random() - 0.5) * 24, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // basil leaves
  for (const [dx, dy, a] of [
    [-12, -62, 0.6],
    [30, 56, -0.5],
    [-72, -8, 1.2],
  ] as [number, number, number][]) {
    ctx.fillStyle = '#3fa34d';
    ctx.save();
    ctx.translate(cx + dx, cx + dy);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return finish(c.canvas);
}

/** Neon rollover letter decal (H · O · T). */
export function makeLaneLetterTexture(letter: string): THREE.CanvasTexture | null {
  const c = makeCanvas(128, 128);
  if (!c) return null;
  const { ctx } = c;
  ctx.clearRect(0, 0, 128, 128);
  // circular ring
  ctx.strokeStyle = 'rgba(255, 214, 140, 0.95)';
  ctx.lineWidth = 7;
  ctx.shadowColor = '#ffb627';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(64, 64, 50, 0, Math.PI * 2);
  ctx.stroke();
  // letter
  ctx.font = `900 78px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff4d6';
  ctx.shadowColor = '#ffb627';
  ctx.shadowBlur = 22;
  ctx.fillText(letter, 64, 69);
  ctx.shadowBlur = 0;
  return finish(c.canvas);
}

/** Cream ingredient tile label. */
export function makeTargetLabelTexture(label: string, color: string): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 128);
  if (!c) return null;
  const { ctx } = c;
  const r = 18;
  ctx.fillStyle = '#fff4e6';
  ctx.beginPath();
  ctx.roundRect(4, 4, 248, 120, r);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 112, r - 4);
  ctx.stroke();
  // colored dot
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(48, 64, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.arc(41, 57, 7, 0, Math.PI * 2);
  ctx.fill();
  // label
  ctx.fillStyle = '#3a1d10';
  ctx.font = `900 ${label.length > 8 ? 40 : 48}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), 158, 68);
  return finish(c.canvas);
}

export interface NeonTextOptions {
  color?: string;
  glow?: string;
  width?: number;
  height?: number;
  fontSize?: number;
  background?: string;
  border?: string;
  letterSpacing?: number;
}

/** Glowing neon text on a transparent (or dark) canvas. */
export function makeNeonTextTexture(text: string, opts: NeonTextOptions = {}): THREE.CanvasTexture | null {
  const width = opts.width ?? 512;
  const height = opts.height ?? 128;
  const color = opts.color ?? '#ffe9b8';
  const glow = opts.glow ?? '#ff3d7f';
  const c = makeCanvas(width, height);
  if (!c) return null;
  const { ctx } = c;
  if (opts.background) {
    ctx.fillStyle = opts.background;
    ctx.fillRect(0, 0, width, height);
  }
  if (opts.border) {
    ctx.strokeStyle = opts.border;
    ctx.lineWidth = 6;
    ctx.shadowColor = opts.border;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.roundRect(8, 8, width - 16, height - 16, 18);
    ctx.stroke();
  }
  let size = opts.fontSize ?? Math.floor(height * 0.62);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // shrink to fit
  for (let i = 0; i < 8; i++) {
    ctx.font = `900 ${size}px ${DISPLAY_FONT}`;
    if (ctx.measureText(text).width <= width * 0.86) break;
    size = Math.floor(size * 0.9);
  }
  const draw = (blur: number, fill: string, stroke?: string) => {
    ctx.shadowColor = glow;
    ctx.shadowBlur = blur;
    if (stroke) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = stroke;
      ctx.strokeText(text, width / 2, height / 2 + size * 0.04);
    }
    ctx.fillStyle = fill;
    ctx.fillText(text, width / 2, height / 2 + size * 0.04);
  };
  draw(26, glow);
  draw(14, glow);
  draw(8, color, 'rgba(255,255,255,0.85)');
  ctx.shadowBlur = 0;
  return finish(c.canvas);
}

/** Procedural backglass shown until/unless the generated art loads. */
export function makeBackglassFallbackTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(1024, 420);
  if (!c) return null;
  const { ctx } = c;
  const w = 1024;
  const h = 420;
  // night-sky gradient
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#1b2140');
  g.addColorStop(0.65, '#3a1f3f');
  g.addColorStop(1, '#c8102e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // glow pools
  for (const [x, y, r, color] of [
    [180, 120, 190, 'rgba(255,61,127,0.35)'],
    [840, 140, 210, 'rgba(255,182,39,0.32)'],
    [512, 250, 250, 'rgba(255,244,230,0.12)'],
  ] as [number, number, number, string][]) {
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, color);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }
  // checker floor band
  for (let x = 0; x < w; x += 52) {
    ctx.fillStyle = (x / 52) % 2 === 0 ? 'rgba(255,244,230,0.9)' : 'rgba(200,16,46,0.9)';
    ctx.fillRect(x, h - 58, 52, 58);
  }
  // giant pizza slice
  ctx.save();
  ctx.translate(512, 225);
  ctx.fillStyle = '#f6d58b';
  ctx.strokeStyle = '#b5651d';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(0, -140);
  ctx.lineTo(150, 96);
  ctx.quadraticCurveTo(0, 140, -150, 96);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f7cf6b';
  ctx.beginPath();
  ctx.moveTo(0, -112);
  ctx.lineTo(122, 82);
  ctx.quadraticCurveTo(0, 116, -122, 82);
  ctx.closePath();
  ctx.fill();
  for (const [dx, dy] of [
    [-36, 10],
    [34, -6],
    [0, -58],
    [-8, 62],
    [58, 52],
  ] as [number, number][]) {
    ctx.fillStyle = '#c62f22';
    ctx.beginPath();
    ctx.arc(dx, dy, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,150,120,0.4)';
    ctx.beginPath();
    ctx.arc(dx - 6, dy - 6, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // neon title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 108px ${DISPLAY_FONT}`;
  ctx.shadowColor = '#ff3d7f';
  ctx.shadowBlur = 34;
  ctx.fillStyle = '#ff3d7f';
  ctx.fillText('PIZZA CADET', 512, 92);
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#fff1d6';
  ctx.fillText('PIZZA CADET', 512, 92);
  ctx.shadowBlur = 0;
  ctx.font = `800 30px ${UI_FONT}`;
  ctx.fillStyle = '#ffd27a';
  ctx.fillText('HOT SLICES  ·  HOT FLIPPERS', 512, 160);
  return finish(c.canvas);
}

/** Round "Pizza Cadet" emblem decal on the center playfield. */
export function makeEmblemTexture(): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const { ctx } = c;
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(255, 244, 230, 0.82)';
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(200, 16, 46, 0.9)';
  ctx.setLineDash([18, 12]);
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#c8102e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 46px ${DISPLAY_FONT}`;
  ctx.fillText('PIZZA', 128, 108);
  ctx.fillStyle = '#3a1d10';
  ctx.fillText('CADET', 128, 156);
  ctx.font = `800 20px ${UI_FONT}`;
  ctx.fillStyle = '#b5651d';
  ctx.fillText('★ EST. TONIGHT ★', 128, 194);
  return finish(c.canvas);
}

/** Tileable gingham with an alpha mask so decals can sit over the cloth. */
export function makeRadialGlowTexture(color = '#ffb627'): THREE.CanvasTexture | null {
  const c = makeCanvas(128, 128);
  if (!c) return null;
  const { ctx } = c;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, color);
  g.addColorStop(0.4, 'rgba(255, 182, 39, 0.45)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return finish(c.canvas);
}
