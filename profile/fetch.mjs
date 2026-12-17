// Reads public GitHub numbers through the GraphQL API and saves profile/data/github.json.
// Needs GITHUB_TOKEN (GitHub Actions provides it). Without it, it just explains and exits.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(await readFile(path.join(DIR, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('No GITHUB_TOKEN set, so no real numbers were fetched. The cards will use sample data.');
  console.log('GitHub Actions sets the token for you. To try it locally: set GITHUB_TOKEN to a token (e.g. from "gh auth token").');
  process.exit(0);
}

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(`GitHub API error: ${JSON.stringify(json.errors ?? json)}`);
  return json.data;
}

const USER = `
query($login: String!) {
  user(login: $login) {
    login
    followers { totalCount }
    pullRequests { totalCount }
    issues { totalCount }
    contributionsCollection {
      totalCommitContributions
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel } }
      }
    }
  }
}`;

const REPOS = `
query($login: String!, $after: String) {
  user(login: $login) {
    repositories(first: 100, after: $after, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes {
        stargazerCount
        languages(first: 20, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name } } }
      }
    }
  }
}`;

const { user } = await gql(USER, { login: cfg.username });
if (!user) throw new Error(`No GitHub user called "${cfg.username}". Check username in profile/config.json.`);

let stars = 0;
let repoCount = 0;
const langs = new Map();
let after = null;
do {
  const { user: u } = await gql(REPOS, { login: cfg.username, after });
  const r = u.repositories;
  repoCount = r.totalCount;
  for (const n of r.nodes) {
    stars += n.stargazerCount;
    for (const e of n.languages.edges) langs.set(e.node.name, (langs.get(e.node.name) ?? 0) + e.size);
  }
  after = r.pageInfo.hasNextPage ? r.pageInfo.endCursor : null;
} while (after);

const cc = user.contributionsCollection;
const out = {
  login: user.login,
  fetchedAt: new Date().toISOString(),
  totals: {
    commits: cc.totalCommitContributions,
    prs: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars,
    repos: repoCount,
    followers: user.followers.totalCount,
  },
  languages: [...langs].map(([name, size]) => ({ name, size })).sort((a, b) => b.size - a.size),
  calendar: {
    total: cc.contributionCalendar.totalContributions,
    days: cc.contributionCalendar.weeks.flatMap((w) =>
      w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, level: d.contributionLevel })),
    ),
  },
};

await mkdir(path.join(DIR, 'data'), { recursive: true });
await writeFile(path.join(DIR, 'data', 'github.json'), JSON.stringify(out, null, 2));
console.log(`Fetched ${out.login}: ${out.totals.commits} commits, ${out.totals.repos} repos, ${out.calendar.total} contributions.`);
