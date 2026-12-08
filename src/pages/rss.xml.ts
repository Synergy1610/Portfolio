import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getCollection } from 'astro:content';
import site from '../data/site.json';
import { plain } from '../lib/format';

export async function GET(context: APIContext) {
  const entries = (await getCollection('log'))
    .filter((entry) => !entry.data.draft)
    .sort((a, b) => b.data.date.getTime() - a.data.date.getTime());

  return rss({
    title: `${site.handle}@${site.host} — log`,
    description: 'Dated notes on things built, broken and learned.',
    site: context.site ?? 'https://soorya.runs-on.dev',
    items: entries.map((entry) => ({
      title: entry.data.title,
      pubDate: entry.data.date,
      description: plain(entry.data.summary),
      link: new URL(`/log/#${entry.id}`, context.site ?? 'https://soorya.runs-on.dev').href,
    })),
  });
}
