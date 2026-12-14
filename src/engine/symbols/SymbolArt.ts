import { Container, Graphics, Text } from 'pixi.js';
import type { SymbolArt } from '../config/types';

/**
 * Procedural classic fruit-machine symbols. Every symbol is vector-drawn with Pixi Graphics
 * (plus a Text for "7" and "BAR"), baked once into a texture by SymbolTextureFactory and then
 * destroyed. No image assets are used.
 *
 * All drawing is relative to the cell centre (cx, cy) and a radius r ≈ 42% of the cell side.
 */

const LEAF = 0x3f9a2a;
const LEAF_DARK = 0x1d4d12;
const STEM = 0x6b4a1e;

interface Ctx {
  readonly g: Graphics;
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
  /** Outline width. */
  readonly lw: number;
}

function shine(c: Ctx, x: number, y: number, rx: number, ry: number, alpha = 0.55): void {
  c.g.ellipse(x, y, rx, ry).fill({ color: 0xffffff, alpha });
}

function leaf(c: Ctx, x: number, y: number, length: number, width: number, angle: number): void {
  const tx = x + Math.cos(angle) * length;
  const ty = y + Math.sin(angle) * length;
  const nx = -Math.sin(angle) * width;
  const ny = Math.cos(angle) * width;
  const mx = (x + tx) / 2;
  const my = (y + ty) / 2;
  c.g
    .moveTo(x, y)
    .quadraticCurveTo(mx + nx, my + ny, tx, ty)
    .quadraticCurveTo(mx - nx, my - ny, x, y)
    .closePath()
    .fill({ color: LEAF })
    .stroke({ width: c.lw * 0.8, color: LEAF_DARK, join: 'round' });
  c.g
    .moveTo(x, y)
    .lineTo(x + (tx - x) * 0.8, y + (ty - y) * 0.8)
    .stroke({ width: c.lw * 0.45, color: LEAF_DARK, alpha: 0.7, cap: 'round' });
}

function stem(c: Ctx, x1: number, y1: number, qx: number, qy: number, x2: number, y2: number, color = STEM): void {
  c.g.moveTo(x1, y1).quadraticCurveTo(qx, qy, x2, y2).stroke({ width: c.r * 0.09, color, cap: 'round' });
}

function sparkle(c: Ctx, x: number, y: number, s: number): void {
  c.g
    .poly([x, y - s, x + s * 0.25, y - s * 0.25, x + s, y, x + s * 0.25, y + s * 0.25, x, y + s, x - s * 0.25, y + s * 0.25, x - s, y, x - s * 0.25, y - s * 0.25])
    .fill({ color: 0xffffff, alpha: 0.9 });
}

// ---------------------------------------------------------------- fruits

function cherry(c: Ctx): void {
  const { cx, cy, r, lw } = c;
  const cr = r * 0.4;
  const L = { x: cx - r * 0.4, y: cy + r * 0.38 };
  const R = { x: cx + r * 0.38, y: cy + r * 0.48 };
  const J = { x: cx + r * 0.18, y: cy - r * 0.82 };
  stem(c, L.x + cr * 0.1, L.y - cr * 0.85, cx - r * 0.3, cy - r * 0.35, J.x, J.y, 0x4f7f1f);
  stem(c, R.x - cr * 0.05, R.y - cr * 0.85, cx + r * 0.5, cy - r * 0.2, J.x, J.y, 0x4f7f1f);
  leaf(c, J.x, J.y, r * 0.62, r * 0.2, -0.25);
  for (const p of [L, R]) {
    c.g.circle(p.x, p.y, cr).fill({ color: 0xd7192d }).stroke({ width: lw, color: 0x5e0711 });
    c.g.circle(p.x + cr * 0.18, p.y + cr * 0.2, cr * 0.62).fill({ color: 0xa50f20, alpha: 0.55 });
    shine(c, p.x - cr * 0.35, p.y - cr * 0.35, cr * 0.28, cr * 0.18);
  }
}

function lemon(c: Ctx): void {
  const { g, cx, cy, r, lw } = c;
  g.moveTo(cx - r * 1.0, cy + r * 0.05)
    .bezierCurveTo(cx - r * 0.7, cy - r * 0.78, cx + r * 0.6, cy - r * 0.82, cx + r * 1.0, cy - r * 0.05)
    .bezierCurveTo(cx + r * 0.7, cy + r * 0.78, cx - r * 0.6, cy + r * 0.82, cx - r * 1.0, cy + r * 0.05)
    .closePath()
    .fill({ color: 0xf7d21e })
    .stroke({ width: lw, color: 0x8a6a04, join: 'round' });
  g.ellipse(cx + r * 0.1, cy + r * 0.2, r * 0.62, r * 0.32).fill({ color: 0xe0b40c, alpha: 0.45 });
  for (let i = 0; i < 6; i++) g.circle(cx - r * 0.4 + i * r * 0.17, cy - r * 0.05 + (i % 2) * r * 0.2, r * 0.03).fill({ color: 0xb88c05, alpha: 0.5 });
  shine(c, cx - r * 0.3, cy - r * 0.3, r * 0.32, r * 0.12);
  leaf(c, cx + r * 0.55, cy - r * 0.45, r * 0.45, r * 0.15, -0.9);
}

function orange(c: Ctx): void {
  const { g, cx, cy, r, lw } = c;
  const or = r * 0.82;
  const oy = cy + r * 0.1;
  g.circle(cx, oy, or).fill({ color: 0xf7881e }).stroke({ width: lw, color: 0x7a3304 });
  g.circle(cx + or * 0.15, oy + or * 0.18, or * 0.7).fill({ color: 0xd9650a, alpha: 0.4 });
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4;
    const d = or * (0.25 + (i % 3) * 0.22);
    g.circle(cx + Math.cos(a) * d, oy + Math.sin(a) * d, r * 0.03).fill({ color: 0xa84a05, alpha: 0.45 });
  }
  g.rect(cx - r * 0.05, oy - or - r * 0.12, r * 0.1, r * 0.18).fill({ color: STEM });
  leaf(c, cx + r * 0.02, oy - or - r * 0.02, r * 0.55, r * 0.18, -0.55);
  shine(c, cx - or * 0.4, oy - or * 0.42, or * 0.28, or * 0.16);
}

function plum(c: Ctx): void {
  const { g, cx, cy, r, lw } = c;
  const py = cy + r * 0.12;
  g.ellipse(cx, py, r * 0.74, r * 0.84).fill({ color: 0x7b2d8e }).stroke({ width: lw, color: 0x2a0833 });
  g.ellipse(cx + r * 0.2, py + r * 0.15, r * 0.45, r * 0.6).fill({ color: 0x5a1a6b, alpha: 0.55 });
  g.moveTo(cx + r * 0.05, py - r * 0.8)
    .quadraticCurveTo(cx - r * 0.38, py, cx - r * 0.02, py + r * 0.82)
    .stroke({ width: lw * 0.7, color: 0x2a0833, alpha: 0.6, cap: 'round' });
  stem(c, cx + r * 0.05, py - r * 0.8, cx + r * 0.05, py - r * 1.0, cx + r * 0.2, py - r * 1.08);
  leaf(c, cx + r * 0.12, py - r * 0.95, r * 0.5, r * 0.16, -0.2);
  shine(c, cx - r * 0.35, py - r * 0.4, r * 0.18, r * 0.3, 0.45);
}

function grapes(c: Ctx): void {
  const { g, cx, cy, r, lw } = c;
  stem(c, cx, cy - r * 0.55, cx + r * 0.05, cy - r * 0.8, cx + r * 0.2, cy - r * 0.95);
  leaf(c, cx - r * 0.05, cy - r * 0.72, r * 0.6, r * 0.22, Math.PI + 0.45);
  const gr = r * 0.25;
  const rows = [3, 3, 2, 1];
  rows.forEach((n, k) => {
    const y = cy - r * 0.38 + k * r * 0.36;
    const x0 = cx - (n - 1) * r * 0.23;
    for (let i = 0; i < n; i++) {
      const x = x0 + i * r * 0.46;
      g.circle(x, y, gr).fill({ color: 0x8e44ad }).stroke({ width: lw * 0.8, color: 0x2f0d45 });
      g.circle(x + gr * 0.2, y + gr * 0.2, gr * 0.6).fill({ color: 0x6c2a8c, alpha: 0.5 });
      shine(c, x - gr * 0.35, y - gr * 0.35, gr * 0.28, gr * 0.18, 0.6);
    }
  });
}

function watermelon(c: Ctx): void {
  const { g, cx, r, lw } = c;
  const R = r * 1.0;
  const y0 = c.cy - R * 0.42;
  g.moveTo(cx + R, y0).arc(cx, y0, R, 0, Math.PI).closePath().fill({ color: 0x2e9e44 }).stroke({ width: lw, color: 0x0d3f18, join: 'round' });
  g.moveTo(cx + R * 0.9, y0).arc(cx, y0, R * 0.9, 0, Math.PI).closePath().fill({ color: 0xeaf7d0 });
  g.moveTo(cx + R * 0.82, y0).arc(cx, y0, R * 0.82, 0, Math.PI).closePath().fill({ color: 0xe8283f });
  g.rect(cx - R * 0.82, y0 - lw * 0.3, R * 1.64, lw * 0.9).fill({ color: 0xff5a6c });
  const seeds = [
    [-0.45, 0.22],
    [-0.15, 0.3],
    [0.15, 0.3],
    [0.45, 0.22],
    [-0.3, 0.52],
    [0, 0.6],
    [0.3, 0.52],
  ];
  for (const [sx, sy] of seeds) g.ellipse(cx + sx * R, y0 + sy * R, r * 0.045, r * 0.08).fill({ color: 0x1c1012 });
  shine(c, cx - R * 0.45, y0 + R * 0.12, R * 0.16, R * 0.05, 0.4);
}

function star(c: Ctx): void {
  const { g, cx, cy, r, lw } = c;
  g.circle(cx, cy, r * 1.02).fill({ color: 0xffd84a, alpha: 0.18 });
  g.star(cx, cy + r * 0.04, 5, r * 1.0, r * 0.47).fill({ color: 0xffc928 }).stroke({ width: lw, color: 0x7a4a00, join: 'round' });
  g.star(cx, cy + r * 0.04, 5, r * 0.6, r * 0.28).fill({ color: 0xffe98a });
  shine(c, cx - r * 0.18, cy - r * 0.2, r * 0.16, r * 0.08, 0.7);
  sparkle(c, cx + r * 0.78, cy - r * 0.7, r * 0.16);
  sparkle(c, cx - r * 0.8, cy + r * 0.55, r * 0.11);
}

function bell(c: Ctx): void {
  const { g, cx, cy, r, lw } = c;
  g.circle(cx, cy - r * 0.8, r * 0.13).fill({ color: 0xd99a0c }).stroke({ width: lw * 0.8, color: 0x6a4402 });
  g.moveTo(cx - r * 0.18, cy - r * 0.7)
    .bezierCurveTo(cx - r * 0.62, cy - r * 0.68, cx - r * 0.55, cy + r * 0.15, cx - r * 0.88, cy + r * 0.48)
    .lineTo(cx + r * 0.88, cy + r * 0.48)
    .bezierCurveTo(cx + r * 0.55, cy + r * 0.15, cx + r * 0.62, cy - r * 0.68, cx + r * 0.18, cy - r * 0.7)
    .closePath()
    .fill({ color: 0xf2b417 })
    .stroke({ width: lw, color: 0x6a4402, join: 'round' });
  g.circle(cx, cy + r * 0.72, r * 0.17).fill({ color: 0x9a6604 }).stroke({ width: lw * 0.8, color: 0x4a3001 });
  g.roundRect(cx - r * 0.95, cy + r * 0.4, r * 1.9, r * 0.22, r * 0.11).fill({ color: 0xdf9a0e }).stroke({ width: lw, color: 0x6a4402 });
  g.moveTo(cx - r * 0.42, cy - r * 0.05).lineTo(cx + r * 0.42, cy - r * 0.05).stroke({ width: lw * 0.8, color: 0xb57a08, alpha: 0.8 });
  shine(c, cx - r * 0.3, cy - r * 0.18, r * 0.09, r * 0.3, 0.6);
}

function strawberry(c: Ctx): void {
  const { g, cx, cy, r, lw } = c;
  g.moveTo(cx, cy + r * 0.92)
    .bezierCurveTo(cx - r * 0.95, cy + r * 0.3, cx - r * 0.9, cy - r * 0.55, cx, cy - r * 0.48)
    .bezierCurveTo(cx + r * 0.9, cy - r * 0.55, cx + r * 0.95, cy + r * 0.3, cx, cy + r * 0.92)
    .closePath()
    .fill({ color: 0xe8283f })
    .stroke({ width: lw, color: 0x5e0711, join: 'round' });
  const seeds = [
    [-0.45, -0.15],
    [0, -0.2],
    [0.45, -0.15],
    [-0.28, 0.15],
    [0.28, 0.15],
    [-0.5, 0.18],
    [0.5, 0.18],
    [0, 0.4],
    [-0.2, 0.55],
    [0.2, 0.55],
  ];
  for (const [sx, sy] of seeds) g.ellipse(cx + sx * r, cy + sy * r, r * 0.04, r * 0.065).fill({ color: 0xffe14d });
  g.star(cx, cy - r * 0.55, 6, r * 0.46, r * 0.17).fill({ color: LEAF }).stroke({ width: lw * 0.8, color: LEAF_DARK, join: 'round' });
  stem(c, cx, cy - r * 0.62, cx + r * 0.05, cy - r * 0.85, cx + r * 0.15, cy - r * 0.95, 0x4f7f1f);
  shine(c, cx - r * 0.4, cy - r * 0.15, r * 0.12, r * 0.22, 0.4);
}

function diamond(c: Ctx): void {
  const { g, cx, cy, r, lw } = c;
  const top = cy - r * 0.5;
  const girdle = cy - r * 0.12;
  const tip = cy + r * 0.92;
  const outline = [cx - r * 0.55, top, cx + r * 0.55, top, cx + r * 0.98, girdle, cx, tip, cx - r * 0.98, girdle];
  g.poly(outline).fill({ color: 0x52c8f5 }).stroke({ width: lw, color: 0x0b4a66, join: 'round' });
  g.poly([cx - r * 0.55, top, cx + r * 0.55, top, cx + r * 0.98, girdle, cx - r * 0.98, girdle]).fill({ color: 0xa6e8ff });
  g.poly([cx - r * 0.25, girdle, cx + r * 0.25, girdle, cx, tip]).fill({ color: 0x8adcff });
  const facet = { width: lw * 0.5, color: 0x0b4a66, alpha: 0.6 };
  g.moveTo(cx - r * 0.98, girdle).lineTo(cx + r * 0.98, girdle).stroke(facet);
  g.moveTo(cx - r * 0.55, top).lineTo(cx - r * 0.25, girdle).lineTo(cx, top).lineTo(cx + r * 0.25, girdle).lineTo(cx + r * 0.55, top).stroke(facet);
  g.moveTo(cx - r * 0.25, girdle).lineTo(cx, tip).lineTo(cx + r * 0.25, girdle).stroke(facet);
  sparkle(c, cx + r * 0.55, cy - r * 0.65, r * 0.18);
}

// ---------------------------------------------------------------- text symbols

function seven(root: Container, cx: number, cy: number, r: number): void {
  const style = { fontFamily: 'Arial Black, Impact, Segoe UI, sans-serif', fontSize: Math.round(r * 2.05), fontWeight: '900' as const };
  const back = new Text({ text: '7', style: { ...style, fill: 0x4a0008, stroke: { color: 0x4a0008, width: r * 0.34, join: 'round' } } });
  const front = new Text({ text: '7', style: { ...style, fill: 0xe0182d, stroke: { color: 0xffd84a, width: r * 0.12, join: 'round' } } });
  for (const t of [back, front]) {
    t.anchor.set(0.5);
    t.position.set(cx, cy + r * 0.06);
    root.addChild(t);
  }
  const g = new Graphics();
  g.ellipse(cx - r * 0.25, cy - r * 0.55, r * 0.3, r * 0.06).fill({ color: 0xffffff, alpha: 0.45 });
  root.addChild(g);
}

function bar(root: Container, c: Ctx): void {
  const { g, cx, cy, r, lw } = c;
  g.roundRect(cx - r * 0.98, cy - r * 0.44, r * 1.96, r * 0.88, r * 0.2).fill({ color: 0x23232b }).stroke({ width: lw * 1.2, color: 0xffcf3a });
  g.roundRect(cx - r * 0.84, cy - r * 0.32, r * 1.68, r * 0.64, r * 0.12).stroke({ width: lw * 0.6, color: 0xffcf3a, alpha: 0.6 });
  const text = new Text({
    text: 'BAR',
    style: {
      fontFamily: 'Arial Black, Impact, Segoe UI, sans-serif',
      fontSize: Math.round(r * 0.6),
      fontWeight: '900',
      fill: 0xffffff,
      stroke: { color: 0xd7192d, width: r * 0.08, join: 'round' },
      letterSpacing: r * 0.03,
    },
  });
  text.anchor.set(0.5);
  text.position.set(cx, cy + r * 0.02);
  root.addChild(text);
}

/** Builds the display tree of one symbol; the caller bakes it into a texture and destroys it. */
export function drawSymbolArt(art: SymbolArt, width: number, height: number): Container {
  const root = new Container();
  const g = new Graphics();
  root.addChild(g);
  const r = Math.min(width, height) * 0.42;
  const c: Ctx = { g, cx: width / 2, cy: height / 2, r, lw: Math.max(2, r * 0.075) };

  switch (art) {
    case 'cherry':
      cherry(c);
      break;
    case 'lemon':
      lemon(c);
      break;
    case 'orange':
      orange(c);
      break;
    case 'plum':
      plum(c);
      break;
    case 'grapes':
      grapes(c);
      break;
    case 'watermelon':
      watermelon(c);
      break;
    case 'star':
      star(c);
      break;
    case 'bell':
      bell(c);
      break;
    case 'seven':
      seven(root, c.cx, c.cy, r);
      break;
    case 'bar':
      bar(root, c);
      break;
    case 'strawberry':
      strawberry(c);
      break;
    case 'diamond':
      diamond(c);
      break;
  }
  return root;
}
