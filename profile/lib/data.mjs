// Loads the fetched GitHub numbers, or builds clearly-labelled sample data.
import { existsSync, readFileSync } from 'node:fs';
import { rng } from './svg.mjs';

const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

export function loadData(file, username) {
  if (existsSync(file)) {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    if (raw.login?.toLowerCase() === username.toLowerCase()) {
      return {
        sample: false,
        totals: raw.totals,
        languages: raw.languages,
        calendar: {
          total: raw.calendar.total,
          days: raw.calendar.days.map((d) => ({ ...d, level: LEVELS[d.level] ?? d.level })),
        },
      };
    }
    console.warn(`profile/data/github.json is for "${raw.login}", not "${username}": using sample data.`);
  }
  return sampleData(username);
}

function sampleData(username) {
  const rand = rng('sample:' + username);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - 52 * 7 - today.getUTCDay());
  const days = [];
  let total = 0;
  for (let d = new Date(start); d <= today; d.setUTCDate(d.getUTCDate() + 1)) {
    const weekday = d.getUTCDay();
    const busy = weekday > 0 && weekday < 6 ? 0.78 : 0.45;
    const count = rand() < busy ? Math.ceil(rand() ** 2 * 14) : 0;
    total += count;
    days.push({ date: d.toISOString().slice(0, 10), count, level: count === 0 ? 0 : count < 3 ? 1 : count < 6 ? 2 : count < 10 ? 3 : 4 });
  }
  // Make a visible longest streak.
  const s = Math.floor(days.length * 0.55);
  for (let i = s; i < s + 38; i++) if (!days[i].count) {
    days[i].count = 2;
    days[i].level = 1;
    total += 2;
  }
  return {
    sample: true,
    totals: { commits: 1248, prs: 86, issues: 23, stars: 412, repos: 31, followers: 120 },
    languages: [
      { name: 'TypeScript', size: 420 },
      { name: 'JavaScript', size: 260 },
      { name: 'Python', size: 120 },
      { name: 'CSS', size: 90 },
      { name: 'HTML', size: 60 },
      { name: 'Shell', size: 20 },
    ],
    calendar: { total, days },
  };
}

// Longest and current streak from the calendar days (oldest first).
export function streaks(days) {
  let best = { len: 0, start: null, end: null, from: -1 };
  let run = 0;
  days.forEach((d, i) => {
    run = d.count > 0 ? run + 1 : 0;
    if (run > best.len) best = { len: run, start: days[i - run + 1].date, end: d.date, from: i - run + 1 };
  });
  // Current streak: today counts if it has contributions, otherwise start from yesterday.
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--;
  let cur = 0;
  while (i >= 0 && days[i].count > 0) {
    cur++;
    i--;
  }
  const curStart = cur ? days[i + 1].date : null;
  return { longest: best, current: { len: cur, start: curStart } };
}

// "2026-03-04" -> "Mar 4"
export function shortDate(iso, withYear = false) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00Z');
  const m = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return `${m} ${d.getUTCDate()}${withYear ? ', ' + d.getUTCFullYear() : ''}`;
}

export const fmt = (n) => (n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'k' : n.toLocaleString('en-US'));
