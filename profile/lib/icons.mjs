// Logos from simple-icons (24x24 paths), with simple line icons as a fallback.
import * as si from 'simple-icons';

const ALL = Object.values(si).filter((i) => i && i.slug && i.path);
const bySlug = new Map(ALL.map((i) => [i.slug, i]));
const byTitle = new Map(ALL.map((i) => [i.title.toLowerCase(), i]));

// Line icons drawn on a 24x24 box (stroke, no fill).
const LINE = {
  linkedin: '<rect x="2.5" y="2.5" width="19" height="19" rx="3"/><path d="M7.5 10.5v6M7.5 7.4v.1M11.5 16.5v-6M11.5 13c0-1.6 1.2-2.6 2.6-2.6s2.4 1 2.4 2.6v3.5"/>',
  email: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M3 6.5l9 6.5 9-6.5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  code: '<path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5"/>',
  'line-cloud': '<path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.6 9.1 4.75 4.75 0 0 0 7 18.5z"/>',
  'line-shield': '<path d="M12 2.8l7.5 3v5.7c0 4.6-3.1 8.4-7.5 9.7-4.4-1.3-7.5-5.1-7.5-9.7V5.8z"/><path d="M8.7 12l2.3 2.3 4.4-4.6"/>',
  'line-azure': '<path d="M10 3.5h4.2L7.6 20.5H3z"/><path d="M14.4 9.2l6.6 11.3H9.6l5-3.2-3-4.7z"/>',
  'line-badge': '<circle cx="12" cy="9.5" r="6"/><path d="M9.6 9.6l1.6 1.6 3.2-3.3M8.5 14.4L7.3 21.5 12 19l4.7 2.5-1.2-7.1"/>',
};

export function findIcon(nameOrSlug) {
  const key = String(nameOrSlug ?? '').toLowerCase();
  if (key.startsWith('line-')) return null;
  return bySlug.get(key) ?? byTitle.get(key) ?? bySlug.get(key.replace(/\./g, 'dot').replace(/[^a-z0-9]/g, '')) ?? null;
}

// Returns SVG markup for an icon of `size` at (x, y), drawn in `color`.
export function icon(nameOrSlug, x, y, size, color, fallback = 'code') {
  const s = size / 24;
  const found = findIcon(nameOrSlug);
  if (found) return `<path transform="translate(${x} ${y}) scale(${s})" fill="${color}" d="${found.path}"/>`;
  const line = LINE[String(nameOrSlug).toLowerCase()] ?? LINE[fallback];
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${line}</g>`;
}
