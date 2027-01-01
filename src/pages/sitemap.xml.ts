import type { APIRoute } from 'astro';
import { getArticles, getIssues, getSections, getTermList } from '../lib/content';
import { SITE_URL } from '../lib/seo';

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

type Entry = { loc: string; lastmod?: string };

export const GET: APIRoute = async () => {
  const [articles, terms, issues, sections] = await Promise.all([
    getArticles(),
    getTermList(),
    getIssues(),
    Promise.resolve(getSections()),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const entries: Entry[] = [
    { loc: '/', lastmod: articles[0]?.date.slice(0, 10) ?? today },
    { loc: '/archiv' },
    { loc: '/anketa' },
    { loc: '/ankety' },
    { loc: '/slovnicek' },
    { loc: '/o-nas' },
    { loc: '/kontakt' },
    { loc: '/podminky' },
    { loc: '/soukromi' },
    { loc: '/cookies' },
  ];
  for (const s of sections) entries.push({ loc: `/rubrika/${s.key}` });
  for (const issue of issues) entries.push({ loc: `/vydani/${issue.number}` });
  for (const article of articles) {
    entries.push({ loc: `/clanek/${article.slug}`, lastmod: article.date.slice(0, 10) });
  }
  for (const term of terms) entries.push({ loc: `/pojem/${term.slug}`, lastmod: term.date });
  const authorIds = [...new Set(articles.map((a) => a.authorId))];
  for (const id of authorIds) entries.push({ loc: `/autor/${id}` });

  const urls = entries
    .map((e) => {
      const loc = escapeXml(`${SITE_URL}${e.loc}`);
      const lastmod = e.lastmod ? `<lastmod>${escapeXml(e.lastmod)}</lastmod>` : '';
      return `<url><loc>${loc}</loc>${lastmod}</url>`;
    })
    .join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
