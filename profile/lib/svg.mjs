// Shared SVG building blocks: themes, the Card class, animation keyframes
// and the embedded (subset) JetBrains Mono font.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import subsetFont from 'subset-font';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// ---------- colours ----------
const BASE = {
  light: {
    name: 'light',
    card: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', sub: '#7A5E5A',
    sq: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
  },
  dark: {
    name: 'dark',
    card: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', sub: '#A98F8B',
    sq: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
  },
};

const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();

// Interpolate along a list of colour stops, t in [0,1].
export function ramp(stops, t) {
  const p = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
  const i = Math.min(Math.floor(p), stops.length - 2);
  const f = p - i;
  const a = hex2rgb(stops[i]);
  const b = hex2rgb(stops[i + 1]);
  return rgb2hex(a.map((v, k) => v + (b[k] - v) * f));
}

function makeTheme(base) {
  const full = base.sq.slice(1); // the four non-empty shades, weakest to strongest
  const shades7 = Array.from({ length: 7 }, (_, i) => ramp(full, i / 6));
  return { ...base, accent: base.sq[3], empty: base.sq[0], shades7 };
}

export const THEMES = { light: makeTheme(BASE.light), dark: makeTheme(BASE.dark) };

// ---------- helpers ----------
export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const r1 = (n) => Math.round(n * 10) / 10;

// JetBrains Mono advance width is 0.6em.
export const textWidth = (str, size) => [...String(str)].length * size * 0.6;

export function truncate(str, size, maxW) {
  const chars = [...String(str)];
  const max = Math.floor(maxW / (size * 0.6));
  return chars.length <= max ? chars.join('') : chars.slice(0, Math.max(1, max - 1)).join('') + '…';
}

export function wrap(str, size, maxW, maxLines = 3) {
  const max = Math.floor(maxW / (size * 0.6));
  const words = String(str).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? line + ' ' + w : w;
    if ([...next].length <= max) line = next;
    else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = truncate(kept[maxLines - 1] + ' …', size, maxW);
    return kept;
  }
  return lines;
}

// Small seeded random generator, so renders are stable between runs.
export function rng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) {
    h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- animation ----------
// Every animated element gets its own absolute-time keyframes, so a card
// really builds, holds, clears and builds again inside one loop.
const KINDS = {
  pop: { hid: 'opacity:0;transform:scale(.2)', over: 'opacity:1;transform:scale(1.18)', show: 'opacity:1;transform:scale(1)', origin: 'center', dur: 0.35 },
  fade: { hid: 'opacity:0', show: 'opacity:1', dur: 0.5 },
  rise: { hid: 'opacity:0;transform:translateY(14px)', show: 'opacity:1;transform:translateY(0)', origin: 'center', dur: 0.5 },
  drop: { hid: 'opacity:0;transform:translateY(-90px)', over: 'opacity:1;transform:translateY(5px)', show: 'opacity:1;transform:translateY(0)', origin: 'center', dur: 0.45 },
  flip: { hid: 'opacity:0;transform:scaleX(0)', over: 'opacity:1;transform:scaleX(1.06)', show: 'opacity:1;transform:scaleX(1)', origin: 'center', dur: 0.45 },
  grow: { hid: 'transform:scaleX(0)', show: 'transform:scaleX(1)', origin: 'left center', dur: 0.6 },
  growUp: { hid: 'transform:scaleY(0)', show: 'transform:scaleY(1)', origin: 'center top', dur: 0.6 },
  draw: { hid: 'stroke-dashoffset:1', show: 'stroke-dashoffset:0', dur: 0.8 },
};

// Animation speed: loop = seconds per build/hold/clear cycle,
// slow = multiplier on every build-up time (bigger = slower build).
const TIMING = { loop: 12, slow: 1 };
export function setTiming({ loopSeconds, slowdown } = {}) {
  if (loopSeconds > 0) TIMING.loop = loopSeconds;
  if (slowdown > 0) TIMING.slow = slowdown;
}

const pct = (t, T) => `${Math.round(Math.min(Math.max(t / T, 0), 1) * 10000) / 100}%`;

// ---------- font ----------
const fontCache = new Map();
async function fontFace(weight, chars) {
  const text = [...chars].sort().join('');
  const key = weight + '|' + text;
  if (!fontCache.has(key)) {
    const faces = [];
    const subsets = [['latin', null]];
    if ([...chars].some((c) => c.codePointAt(0) > 0xff)) subsets.push(['latin-ext', 'U+0100-024F,U+1E00-1EFF,U+2000-206F,U+20A0-20CF,U+2190-21FF,U+2500-259F']);
    for (const [subset, range] of subsets) {
      const file = path.join(ROOT, 'node_modules/@fontsource/jetbrains-mono/files', `jetbrains-mono-${subset}-${weight}-normal.woff2`);
      const buf = await subsetFont(await readFile(file), text, { targetFormat: 'woff2' });
      faces.push(
        `@font-face{font-family:JBM;font-weight:${weight};src:url(data:font/woff2;base64,${buf.toString('base64')}) format('woff2')${range ? `;unicode-range:${range}` : ''}}`,
      );
    }
    fontCache.set(key, faces.join(''));
  }
  return fontCache.get(key);
}

// ---------- Card ----------
export class Card {
  constructor({ w, h, theme, T = TIMING.loop, title = '', label = '' }) {
    Object.assign(this, { w, h, theme, T, title, label });
    this.parts = [];
    this.chars = { 400: new Set(), 700: new Set() };
    this.kf = new Map();
    this.css = [];
  }

  add(...markup) {
    this.parts.push(...markup);
    return this;
  }

  color(c) {
    return this.theme[c] ?? c;
  }

  // Returns the class list for an element that animates in at `start` seconds.
  // opts.until: element is only visible until then (it is hidden at rest).
  // opts.dur, opts.steps, opts.clear (when to clear).
  anim(kind, start, opts = {}) {
    const k = KINDS[kind];
    const T = this.T;
    const slow = TIMING.slow;
    const s = Math.round(start * slow * 20) / 20;
    const dur = (opts.dur ?? k.dur) * slow;
    if (opts.until) opts = { ...opts, until: opts.until * slow };
    const key = [kind, s, dur, opts.until ?? '', opts.steps ?? '', opts.clear ?? ''].join('|');
    if (!this.kf.has(key)) {
      const name = 'k' + this.kf.size.toString(36);
      const i = s + dur;
      const o = opts.until ?? opts.clear ?? Math.min(T * 0.84 + s * 0.12, T - 0.6);
      const oe = o + (opts.until ? 0.4 : 0.35);
      const stepFn = opts.steps ? `;animation-timing-function:steps(${opts.steps},end)` : '';
      let frames = `0%,${pct(s, T)}{${k.hid}${stepFn}}`;
      if (k.over && !opts.steps) frames += `${pct(s + dur * 0.6, T)}{${k.over}}`;
      frames += `${pct(i, T)},${pct(o, T)}{${k.show}}${pct(oe, T)},100%{${k.hid}}`;
      const origin = k.origin ? `transform-box:fill-box;transform-origin:${k.origin};` : '';
      this.css.push(
        `@keyframes ${name}{${frames}}`,
        `.${name}{${origin}animation:${name} ${T}s infinite cubic-bezier(.2,.7,.3,1)}`,
      );
      this.kf.set(key, name);
    }
    return 'a ' + this.kf.get(key);
  }

  // A one-off custom animation (e.g. a light sweep). Hidden at rest if `hiddenAtRest`.
  custom(name, frames, extra = '') {
    this.css.push(`@keyframes ${name}{${frames}}`, `.${name}{${extra}animation:${name} ${this.T}s infinite linear}`);
    return 'a ' + name;
  }

  text(x, y, str, o = {}) {
    const { size = 20, weight = 400, fill = 'text', anchor, cls, opacity, extra = '' } = o;
    const s = String(str);
    for (const ch of s) this.chars[weight].add(ch);
    return `<text x="${r1(x)}" y="${r1(y)}" font-size="${size}"${weight !== 400 ? ` font-weight="${weight}"` : ''} fill="${this.color(fill)}"${anchor ? ` text-anchor="${anchor}"` : ''}${cls ? ` class="${cls}"` : ''}${opacity != null ? ` opacity="${opacity}"` : ''}${extra}>${esc(s)}</text>`;
  }

  // Standard card background, title and optional "Sample data" badge.
  // Monospace "typing": one <text> per character, each fading in after the last.
  typed(x, y, str, start, o = {}) {
    const { size = 20, step = 0.04 } = o;
    const out = [];
    [...String(str)].forEach((ch, i) => {
      if (ch === ' ') return;
      out.push(this.text(x + i * size * 0.6, y, ch, { ...o, size, cls: this.anim('fade', start + i * step, { dur: 0.05 }) }));
    });
    return out.join('');
  }

  frame({ sample = false } = {}) {
    const t = this.theme;
    this.add(
      `<rect x="1" y="1" width="${this.w - 2}" height="${this.h - 2}" rx="18" fill="${t.card}" stroke="${t.border}" stroke-width="2"/>`,
    );
    if (this.title) {
      this.add(
        `<rect x="40" y="38" width="12" height="12" rx="2.5" fill="${t.accent}" class="${this.anim('pop', 0)}"/>`,
        this.text(62, 49, this.title, { size: 17, fill: 'sub', cls: this.anim('fade', 0.1) }),
      );
    }
    if (this.label) {
      this.add(this.text(this.w - 40, 49, this.label, { size: 15, fill: 'sub', anchor: 'end', cls: this.anim('fade', 0.15) }));
    }
    if (sample) {
      const label = 'Sample data';
      const w = textWidth(label, 13) + 20;
      const x = this.w - 40 - w;
      const y = this.h - 44;
      this.add(
        `<g class="${this.anim('fade', 0.2)}"><rect x="${r1(x)}" y="${y}" width="${r1(w)}" height="24" rx="6" fill="none" stroke="${t.border}" stroke-width="1.5"/>`,
        this.text(x + w / 2, y + 16.5, label, { size: 13, fill: 'sub', anchor: 'middle' }),
        '</g>',
      );
    }
    return this;
  }

  async render() {
    const faces = [];
    for (const wgt of [400, 700]) if (this.chars[wgt].size) faces.push(await fontFace(wgt, this.chars[wgt]));
    const style = [
      ...faces,
      `svg{font-family:JBM,ui-monospace,monospace}text{white-space:pre}`,
      ...this.css,
      `@media (prefers-reduced-motion:reduce){.a{animation:none!important}}`,
    ].join('');
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img">` +
      `<style>${style}</style>` +
      this.parts.join('') +
      `</svg>\n`
    );
  }
}
