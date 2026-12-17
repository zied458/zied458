// Every card of the profile. Each function returns a Card for one theme.
import { createHash } from 'node:crypto';
import { Card, ramp, r1, rng, textWidth, truncate, wrap } from './svg.mjs';
import { pixelText } from './font5x7.mjs';
import { GRID } from './photo.mjs';
import { icon } from './icons.mjs';
import { fmt, shortDate, streaks } from './data.mjs';

const FULL = 1280;
const HALF = 630;
const sq = (x, y, s, fill, cls, extra = '') =>
  `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(s)}" height="${r1(s)}" rx="${r1(s * 0.22)}" fill="${fill}"${cls ? ` class="${cls}"` : ''}${extra}/>`;

// ---------- 1. Header ----------
export function header(theme, cfg, photo) {
  const c = new Card({ w: FULL, h: 420, theme, label: `github.com/${cfg.username}` });
  c.frame();

  const dark = theme.name === 'dark';
  if (photo) {
    // Photo as a 40x40 grid of squares, building diagonally from the top left.
    const cell = 8.5;
    const s = 7;
    const x0 = 44;
    const y0 = 40;
    photo.grid.forEach((v, k) => {
      const x = k % GRID;
      const y = Math.floor(k / GRID);
      const fill = v == null ? theme.empty : theme.shades7[Math.round((dark ? v : 1 - v) * 6)];
      c.add(sq(x0 + x * cell, y0 + y * cell, s, fill, c.anim('pop', 0.1 + (x + y) * 0.025)));
    });
    if (photo.placeholder) {
      c.add(c.text(x0 + (GRID * cell) / 2, 404, 'add profile/avatar.jpg', { size: 13, fill: 'sub', anchor: 'middle' }));
    }
  }

  // Name on a contribution graph. With a photo it sits on the right;
  // without one the graph spans the whole card and everything is centred.
  const name = [...cfg.headerName].slice(0, 8).join('');
  const pix = pixelText(name);
  const rows = 9;
  let cols, gx, cellN, gy, offX;
  if (photo) {
    cols = pix.cols + 2;
    gx = 436;
    cellN = Math.min(18, (FULL - 40 - gx) / cols);
    gy = 64;
    offX = 1;
  } else {
    cellN = Math.min(24, (FULL - 80) / (pix.cols + 2));
    cols = Math.floor((FULL - 80) / cellN);
    gx = (FULL - cols * cellN) / 2;
    gy = 64;
    offX = Math.floor((cols - pix.cols) / 2);
  }
  const sN = cellN * 0.8;
  const rand = rng('header:' + cfg.username + name);
  const lit = new Set(pix.on.map(([x, y]) => `${x + offX},${y + 1}`));
  const nameRects = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const px = gx + x * cellN;
      const py = gy + y * cellN;
      c.add(sq(px, py, sN, theme.empty, c.anim('pop', 0.2 + x * 0.02)));
      if (rand() < 0.55) {
        const lvl = 1 + Math.floor(rand() * 4);
        c.add(sq(px, py, sN, theme.sq[Math.min(lvl, 4)], c.anim('pop', 0.35 + x * 0.02, { until: 3.3 + x * 0.025 }), ' opacity="0"'));
      }
      if (lit.has(`${x},${y}`)) {
        c.add(sq(px, py, sN, theme.accent, c.anim('pop', 2.1 + x * 0.045)));
        nameRects.push(sq(px, py, sN, '#fff'));
      }
    }
  }
  // A soft light sweeping across the name.
  const gw = cols * cellN;
  const id = `n${theme.name}`;
  const sweepW = 180;
  const sweep = c.custom(
    `sw${theme.name}`,
    `0%,36%{opacity:0;transform:translateX(0)}37%{opacity:1;transform:translateX(0)}50%{opacity:1;transform:translateX(${r1(gw + sweepW)}px)}51%,100%{opacity:0;transform:translateX(${r1(gw + sweepW)}px)}`,
  );
  c.add(
    `<defs><clipPath id="${id}">${nameRects.join('')}</clipPath><linearGradient id="g${id}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="${dark ? 0.55 : 0.45}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>`,
    `<g clip-path="url(#${id})"><rect x="${r1(gx - sweepW)}" y="${gy}" width="${sweepW}" height="${r1(rows * cellN)}" fill="url(#g${id})" opacity="0" class="${sweep}"/></g>`,
  );

  // Role and location.
  let ty = gy + rows * cellN + 52;
  const roleStart = photo ? 3.4 : 4.2;
  if (photo) {
    for (const line of wrap(cfg.role, 22, FULL - 40 - gx, 2)) {
      c.add(c.text(gx, ty, line, { size: 22, weight: 700, cls: c.anim('rise', roleStart) }));
      ty += 32;
    }
    c.add(
      `<g class="${c.anim('rise', roleStart + 0.3)}">${sq(gx, ty - 2, 13, theme.accent)}`,
      c.text(gx + 24, ty + 10, cfg.location, { size: 18, fill: 'sub' }),
      '</g>',
    );
  } else {
    for (const line of wrap(cfg.role, 24, FULL - 120, 2)) {
      c.add(c.text(FULL / 2, ty, line, { size: 24, weight: 700, anchor: 'middle', cls: c.anim('rise', roleStart) }));
      ty += 34;
    }
    const lw = 24 + textWidth(cfg.location, 18);
    const lx = (FULL - lw) / 2;
    c.add(
      `<g class="${c.anim('rise', roleStart + 0.3)}">${sq(lx, ty - 2, 13, theme.accent)}`,
      c.text(lx + 24, ty + 10, cfg.location, { size: 18, fill: 'sub' }),
      '</g>',
    );
  }
  return c;
}

// ---------- 2. About (git log --graph) ----------
export function about(theme, cfg) {
  const items = cfg.about.slice(0, 7);
  const rowH = 60;
  const top = 150;
  const c = new Card({ w: FULL, h: top + items.length * rowH + 10, theme, title: 'about', label: '~/me' });
  c.frame();
  c.add(c.text(40, 100, '$', { size: 20, fill: 'accent', weight: 700, cls: c.anim('fade', 0.2) }));
  c.add(c.typed(64, 100, 'git log --graph --oneline', 0.3, { size: 20 }));

  const lx = 66;
  const start = 1.4;
  const step = 0.45;
  if (items.length > 1) {
    const y1 = top - 6;
    const y2 = top + (items.length - 1) * rowH - 6;
    c.add(
      `<path d="M${lx} ${y1}V${y2}" stroke="${theme.accent}" stroke-width="3" fill="none" pathLength="1" stroke-dasharray="1" class="${c.anim('draw', start, { dur: (items.length - 1) * step })}"/>`,
    );
  }
  const dateW = 150;
  items.forEach((it, i) => {
    const y = top + i * rowH;
    const t = start + i * step;
    const hash = createHash('sha1').update(`${it.message}|${it.date}`).digest('hex').slice(0, 7);
    c.add(sq(lx - 9, y - 15, 18, i === 0 ? theme.accent : theme.sq[2], c.anim('pop', t)));
    let x = 100;
    const parts = [c.text(x, y, hash, { size: 20, fill: 'sub' })];
    x += textWidth(hash, 20) + 16;
    if (i === 0) {
      const head = '(HEAD -> main)';
      parts.push(c.text(x, y, head, { size: 20, weight: 700, fill: 'accent' }));
      x += textWidth(head, 20) + 14;
    }
    parts.push(c.text(x, y, truncate(it.message, 20, FULL - 40 - dateW - x), { size: 20 }));
    parts.push(c.text(FULL - 40, y, it.date, { size: 17, fill: 'sub', anchor: 'end' }));
    c.add(`<g class="${c.anim('rise', t + 0.05)}">${parts.join('')}</g>`);
  });
  return c;
}

// ---------- 3. Stack ----------
export function stack(theme, cfg) {
  const tools = cfg.stack.slice(0, 24);
  const perRow = 8;
  const gap = 16;
  const tile = (FULL - 80 - (perRow - 1) * gap) / perRow;
  const rows = Math.ceil(tools.length / perRow);
  const c = new Card({ w: FULL, h: 86 + rows * (tile + gap) - gap + 40, theme, title: 'stack', label: `${tools.length} tools` });
  c.frame();
  tools.forEach((tool, i) => {
    const t = typeof tool === 'string' ? { name: tool } : tool;
    const row = Math.floor(i / perRow);
    // Centre a last row that isn't full.
    const inRow = Math.min(perRow, tools.length - row * perRow);
    const shift = ((perRow - inRow) * (tile + gap)) / 2;
    const x = 40 + shift + (i % perRow) * (tile + gap);
    const y = 86 + row * (tile + gap);
    const lbl = truncate(t.name, 15, tile - 16);
    c.add(
      `<g class="${c.anim('flip', 0.3 + i * 0.12)}">`,
      `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(tile)}" height="${r1(tile)}" rx="14" fill="${theme.empty}"/>`,
      icon(t.icon ?? t.name, r1(x + tile / 2 - 22), r1(y + 26), 44, theme.text),
      c.text(x + tile / 2, y + tile - 24, lbl, { size: 15, anchor: 'middle' }),
      sq(x + 12, y + 12, 8, theme.accent),
      '</g>',
    );
  });
  return c;
}

// ---------- 4. Stats ----------
export function stats(theme, data) {
  const c = new Card({ w: HALF, h: 420, theme, title: 'stats' });
  c.frame({ sample: data.sample });
  const items = [
    ['commits', data.totals.commits],
    ['PRs', data.totals.prs],
    ['issues', data.totals.issues],
    ['stars', data.totals.stars],
    ['repos', data.totals.repos],
  ];
  const max = Math.max(...items.map(([, n]) => n), 1);
  const slot = (HALF - 80) / items.length;
  const bw = 46;
  const bh = 16;
  const bgap = 4;
  const base = 322;
  items.forEach(([label, n], t) => {
    const cx = 40 + slot * t + slot / 2;
    const blocks = n > 0 ? Math.max(1, Math.round((10 * Math.log10(n + 1)) / Math.log10(max + 1))) : 0;
    for (let b = 0; b < blocks; b++) {
      const y = base - (b + 1) * (bh + bgap);
      const fill = theme.sq[1 + Math.min(3, Math.floor((b / 10) * 4))];
      c.add(`<rect x="${r1(cx - bw / 2)}" y="${y}" width="${bw}" height="${bh}" rx="3.5" fill="${fill}" class="${c.anim('drop', 0.4 + t * 0.3 + b * 0.09)}"/>`);
    }
    const topY = base - blocks * (bh + bgap) - 14;
    c.add(c.text(cx, topY, fmt(n), { size: 22, weight: 700, anchor: 'middle', cls: c.anim('rise', 0.5 + t * 0.3 + blocks * 0.09) }));
    c.add(c.text(cx, base + 30, label, { size: 15, fill: 'sub', anchor: 'middle', cls: c.anim('fade', 0.3 + t * 0.3) }));
  });
  c.add(`<rect x="40" y="${base}" width="${HALF - 80}" height="2" fill="${theme.border}"/>`);
  return c;
}

// ---------- 5. Languages ----------
export function languages(theme, data, label = '1 square = 1%') {
  const c = new Card({ w: HALF, h: 420, theme, title: 'languages', label });
  c.frame({ sample: data.sample });
  const langs = [...data.languages].sort((a, b) => b.size - a.size);
  const total = langs.reduce((s, l) => s + l.size, 0);
  if (!total) {
    c.add(c.text(HALF / 2, 220, 'No public code yet', { size: 18, fill: 'sub', anchor: 'middle' }));
    return c;
  }
  let list = langs.slice(0, 5);
  const rest = langs.slice(5).reduce((s, l) => s + l.size, 0);
  if (rest > 0) list.push({ name: 'Other', size: rest });
  // Largest remainder so the squares add up to exactly 100.
  const exact = list.map((l) => (l.size / total) * 100);
  const pcts = exact.map(Math.floor);
  let left = 100 - pcts.reduce((a, b) => a + b, 0);
  exact
    .map((v, i) => [v - Math.floor(v), i])
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => left-- > 0 && pcts[i]++);
  list = list.map((l, i) => ({ ...l, pct: pcts[i], color: ramp(theme.sq.slice(1), [1, 0.78, 0.58, 0.4, 0.22, 0.08][i]) }));

  const cell = 26;
  const x0 = 40;
  const y0 = 90;
  let k = 0;
  const firstSquare = [];
  list.forEach((l) => {
    firstSquare.push(k);
    for (let j = 0; j < l.pct; j++, k++) {
      const x = x0 + (k % 10) * cell;
      const y = y0 + Math.floor(k / 10) * cell;
      c.add(sq(x, y, 22, theme.empty));
      c.add(sq(x, y, 22, l.color, c.anim('pop', 0.4 + k * 0.03)));
    }
  });
  const lx = 340;
  list.forEach((l, i) => {
    const y = 112 + i * 40;
    c.add(
      `<g class="${c.anim('rise', 0.4 + firstSquare[i] * 0.03)}">`,
      sq(lx, y - 13, 16, l.color),
      c.text(lx + 28, y, truncate(l.name, 17, 160), { size: 17 }),
      c.text(HALF - 40, y, `${l.pct}%`, { size: 17, fill: 'sub', anchor: 'end' }),
      '</g>',
    );
  });
  return c;
}

// ---------- 6. Streak ----------
export function streak(theme, data) {
  const c = new Card({ w: FULL, h: 350, theme, title: 'streak', label: 'last 12 months' });
  c.frame({ sample: data.sample });
  const days = data.calendar.days;
  const { longest, current } = streaks(days);
  const cell = 15.5;
  const s = 12.5;
  const x0 = 40;
  const y0 = 112;
  const firstWd = days.length ? new Date(days[0].date + 'T00:00:00Z').getUTCDay() : 0;
  const pos = (i) => {
    const n = i + firstWd;
    return [x0 + Math.floor(n / 7) * cell, y0 + (n % 7) * cell, Math.floor(n / 7)];
  };
  days.forEach((d, i) => {
    const [x, y, col] = pos(i);
    c.add(sq(x, y, s, theme.sq[d.level] ?? theme.empty, c.anim('pop', 0.2 + col * 0.035)));
    const dom = new Date(d.date + 'T00:00:00Z').getUTCDate();
    if (dom === 1 && col < 52) {
      const m = shortDate(d.date).split(' ')[0];
      c.add(c.text(x0 + col * cell, y0 - 12, m, { size: 13, fill: 'sub', cls: c.anim('fade', 0.2 + col * 0.035) }));
    }
  });
  // Light up the longest streak one day at a time.
  if (longest.len) {
    const step = Math.min(0.08, 3.6 / longest.len);
    const litFill = theme.name === 'dark' ? '#FF5A5E' : '#E1141A';
    for (let j = 0; j < longest.len; j++) {
      const [x, y] = pos(longest.from + j);
      c.add(sq(x, y, s, litFill, c.anim('pop', 2.3 + j * step), ` stroke="${theme.text}" stroke-opacity=".55" stroke-width="1.5"`));
    }
  }
  // Legend.
  const ly = y0 + 7 * cell + 34;
  c.add(`<g class="${c.anim('fade', 2)}">`, c.text(x0, ly, 'less', { size: 13, fill: 'sub' }));
  theme.sq.forEach((col, i) => c.add(sq(x0 + 44 + i * 17, ly - 11, 12.5, col)));
  c.add(c.text(x0 + 44 + 5 * 17 + 6, ly, 'more', { size: 13, fill: 'sub' }));
  c.add(sq(x0 + 200, ly - 11, 12.5, theme.name === 'dark' ? '#FF5A5E' : '#E1141A', '', ` stroke="${theme.text}" stroke-opacity=".55" stroke-width="1.5"`));
  c.add(c.text(x0 + 222, ly, 'longest streak', { size: 13, fill: 'sub' }), '</g>');

  // Numbers on the right.
  const rx = 900;
  const range = (a, b) => (a ? `${shortDate(a)} – ${b === days.at(-1)?.date ? 'today' : shortDate(b)}` : '–');
  const rowsR = [
    [fmt(data.calendar.total), 'contributions', 'in the last year'],
    [`${current.len} ${current.len === 1 ? 'day' : 'days'}`, 'current streak', current.len ? range(current.start, days.at(-1)?.date) : 'start one today'],
    [`${longest.len} ${longest.len === 1 ? 'day' : 'days'}`, 'longest streak', range(longest.start, longest.end)],
  ];
  c.add(`<rect x="${rx - 30}" y="86" width="2" height="${r1(7 * cell + 40)}" fill="${theme.border}"/>`);
  rowsR.forEach(([big, label, sub], i) => {
    const y = 112 + i * 70;
    c.add(
      `<g class="${c.anim('rise', 0.6 + i * 0.35)}">`,
      c.text(rx, y, big, { size: 30, weight: 700, fill: i === 2 ? 'accent' : 'text' }),
      c.text(rx, y + 24, `${label} · ${sub}`, { size: 14, fill: 'sub' }),
      '</g>',
    );
  });
  return c;
}

// ---------- 7. Projects ----------
export function projectsHeading(theme, cfg) {
  const c = new Card({ w: FULL, h: 120, theme, title: 'projects', label: `${cfg.projects.length} repos` });
  c.frame();
  c.add(c.text(40, 90, '$', { size: 20, fill: 'accent', weight: 700, cls: c.anim('fade', 0.2) }));
  c.add(c.typed(64, 90, 'ls ~/projects   # click a card to open the repo', 0.3, { size: 20, step: 0.03 }));
  return c;
}

export function project(theme, p, i) {
  const c = new Card({ w: HALF, h: 230, theme });
  c.frame();
  // 2x2 squares "repo" mark.
  [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([x, y], k) =>
    c.add(sq(40 + x * 12, 36 + y * 12, 10, k === 0 ? theme.accent : theme.sq[2 - (k % 2)], c.anim('pop', 0.2 + k * 0.08))),
  );
  c.add(c.text(80, 56, truncate(p.name, 24, HALF - 80 - 80), { size: 24, weight: 700, cls: c.anim('rise', 0.4) }));
  // Arrow ↗ drawn as a path (no extra glyph needed).
  c.add(`<path d="M${HALF - 62} 52l16-16M${HALF - 58} 36h12v12" stroke="${theme.sub}" stroke-width="2.4" fill="none" stroke-linecap="round" class="${c.anim('fade', 0.5)}"/>`);
  wrap(p.description, 17, HALF - 80, 3).forEach((line, k) =>
    c.add(c.text(40, 100 + k * 26, line, { size: 17, fill: 'sub', cls: c.anim('rise', 0.6 + k * 0.12) })),
  );
  const y = 196;
  let x = 40;
  if (p.language) {
    c.add(`<g class="${c.anim('fade', 1)}">`, sq(x, y - 12, 13, theme.accent), c.text(x + 22, y, p.language, { size: 15 }), '</g>');
    x += 22 + textWidth(p.language, 15) + 20;
  }
  (p.tags ?? []).slice(0, 3).forEach((tag, k) => {
    const w = textWidth(tag, 13) + 20;
    if (x + w > HALF - 40) return;
    c.add(
      `<g class="${c.anim('pop', 1.1 + k * 0.12)}"><rect x="${r1(x)}" y="${y - 18}" width="${r1(w)}" height="25" rx="6" fill="${theme.empty}"/>`,
      c.text(x + w / 2, y - 1, tag, { size: 13, fill: 'sub', anchor: 'middle' }),
      '</g>',
    );
    x += w + 10;
  });
  return c;
}

// ---------- 8. Links ----------
const LINK_TITLES = { instagram: 'Instagram', github: 'GitHub', linkedin: 'LinkedIn', email: 'Email', credly: 'Credly', x: 'X', youtube: 'YouTube' };

export function linkButton(theme, kind, value) {
  const c = new Card({ w: 300, h: 96, theme });
  c.frame();
  const handle =
    kind === 'email' ? value : (value.replace(/\/+$/, '').split('/').pop() || value).replace(/^@?/, '@');
  c.add(`<g class="${c.anim('pop', 0.2)}">${icon(kind, 28, 30, 36, theme.accent, kind === 'email' ? 'email' : 'link')}</g>`);
  c.add(c.text(84, 46, LINK_TITLES[kind] ?? kind, { size: 22, weight: 700, cls: c.anim('rise', 0.35) }));
  c.add(c.text(84, 72, truncate(handle, 15, 300 - 84 - 20), { size: 15, fill: 'sub', cls: c.anim('rise', 0.5) }));
  return c;
}

export function linkHref(kind, value) {
  return kind === 'email' ? `mailto:${value}` : value;
}

// ---------- 9. Footer ----------
export function footer(theme) {
  const c = new Card({ w: FULL, h: 230, theme, title: 'terminal', label: 'updated daily' });
  c.frame();
  c.add(c.text(40, 96, '$', { size: 20, fill: 'accent', weight: 700, cls: c.anim('fade', 0.2) }));
  c.add(c.typed(64, 96, 'git push origin main', 0.3, { size: 20, step: 0.05 }));
  c.add(c.text(40, 132, 'Writing objects:', { size: 17, fill: 'sub', cls: c.anim('fade', 1.5) }));
  const n = 40;
  const bx = 40 + textWidth('Writing objects:', 17) + 18;
  const cellB = 18;
  for (let i = 0; i < n; i++) {
    c.add(sq(bx + i * cellB, 119, 14, theme.empty, c.anim('fade', 1.5)));
    c.add(sq(bx + i * cellB, 119, 14, theme.sq[1 + Math.min(3, Math.floor((i / n) * 4))], c.anim('pop', 1.7 + i * 0.06)));
  }
  c.add(c.text(bx + n * cellB + 12, 132, '100%', { size: 17, fill: 'sub', cls: c.anim('fade', 1.7 + n * 0.06) }));
  c.add(c.text(40, 176, 'Everything up-to-date', { size: 22, weight: 700, fill: 'accent', cls: c.anim('rise', 4.4) }));
  c.add(c.text(FULL - 40, 176, 'thanks for stopping by', { size: 15, fill: 'sub', anchor: 'end', cls: c.anim('fade', 4.7) }));
  return c;
}
