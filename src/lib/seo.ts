import { OPERATOR, SITE_MARK_URL } from './staticContent';

/** Canonical production origin (https + www). Keep in sync with the 301 redirect in middleware.ts. */
export const SITE_URL = 'https://www.mindthegapcasopis.cz';
export const SITE_NAME = 'MIND THE GAP';
export const SITE_LOCALE = 'cs_CZ';
export const SITE_LANG = 'cs-CZ';

export const DEFAULT_DESCRIPTION =
  'MIND THE GAP je nezávislý český týdeník o ekonomice, firmách a technologiích. Nové vydání vychází každé pondělí.';

/** Preview image used in Open Graph and Twitter cards (1200 × 630). */
export const OG_IMAGE = { path: '/img/og.png', width: 1200, height: 630, alt: 'MIND THE GAP' };

/** Public pages that search engines must not index. */
const NOINDEX_PREFIXES = [
  '/redakce',
  '/ucet',
  '/zmena-hesla',
  '/prihlasit',
  '/registrace',
  '/obnova',
  '/potvrzeni-emailu',
  '/potvrzeni-odberu',
  '/odhlaseni-odberu',
  '/hledat',
];

export function isNoindexPath(pathname: string): boolean {
  return NOINDEX_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Absolute URL for a site path. */
export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Canonical path: no query, no trailing slash (except the homepage). */
export function canonicalPath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.replace(/\/+$/, '');
}

/** Shorten text to a meta description length at a word boundary. */
export function metaDescription(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export function websiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    alternateName: 'MTG',
    url: `${SITE_URL}/`,
    inLanguage: SITE_LANG,
    publisher: {
      '@type': 'Person',
      name: OPERATOR.name,
      email: OPERATOR.email,
      address: OPERATOR.address,
    },
  };
}

export function articleJsonLd(article: {
  title: string;
  lead: string;
  date: string;
  author: string;
  url: string;
  image?: string | null;
  section?: string;
}) {
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: article.title,
    description: article.lead,
    datePublished: article.date,
    inLanguage: SITE_LANG,
    mainEntityOfPage: { '@type': 'WebPage', '@id': article.url },
    author: { '@type': 'Person', name: article.author },
    publisher: {
      '@type': 'Person',
      name: OPERATOR.name,
      email: OPERATOR.email,
      address: OPERATOR.address,
    },
  };
  if (article.section) data.articleSection = article.section;
  if (article.image) data.image = [article.image];
  return data;
}

export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export { SITE_MARK_URL };
