/**
 * Fetch the GitHub contribution calendar and bake it into
 * src/data/contributions.json so the site stays static.
 *
 * Runs before `astro build`. If GitHub is unreachable (or the markup
 * changes), it keeps the last good file and exits 0 so a deploy never
 * fails just because the graph is stale.
 */
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const USER = 'Synergy1610';
const URL = `https://github.com/users/${USER}/contributions`;
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'contributions.json');

function stripTags(value) {
  return value.replace(/<[^>]+>/g, '').trim();
}

function parseCalendar(html) {
  const idToDate = new Map();
  const dateToLevel = new Map();

  for (const td of html.match(/<td[^>]*>/g) ?? []) {
    const date = td.match(/data-date="(\d{4}-\d{2}-\d{2})"/)?.[1];
    const id = td.match(/id="([^"]+)"/)?.[1];
    const level = td.match(/data-level="(\d)"/)?.[1];
    if (date && id && level) {
      idToDate.set(id, date);
      dateToLevel.set(date, Number(level));
    }
  }

  const counts = new Map();
  for (const [, id, text] of html.matchAll(/<tool-tip[^>]*for="([^"]+)"[^>]*>([\s\S]*?)<\/tool-tip>/g)) {
    const label = stripTags(text);
    const match = label.match(/^(\d+|No) contributions? on /);
    if (match && idToDate.has(id)) {
      counts.set(idToDate.get(id), match[1] === 'No' ? 0 : Number(match[1]));
    }
  }

  const days = [...dateToLevel.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, level]) => ({ date, level, count: counts.get(date) ?? 0 }));

  const year = new Date().getFullYear();
  const total = days
    .filter((day) => day.date.startsWith(String(year)))
    .reduce((sum, day) => sum + day.count, 0);

  return { year, total, days };
}

try {
  const response = await fetch(URL, {
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; soorya-portfolio build)' },
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) throw new Error(`GitHub returned ${response.status}`);

  const data = parseCalendar(await response.text());
  if (data.days.length < 300) throw new Error(`unexpected calendar (${data.days.length} days)`);

  await writeFile(OUT, JSON.stringify(data, null, 0) + '\n');
  console.log(`contributions: ${data.total} in ${data.year} (${data.days.length} days)`);
} catch (error) {
  console.warn(`contributions: keeping existing data — ${error.message}`);
}
