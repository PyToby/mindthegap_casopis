import { and, eq, isNull, sql } from 'drizzle-orm';
import { db } from '../db';
import { newsletterSubscribers } from '../db/schema';
import { getArticles, issueNumberForDate, sectionLabel, type ArticleView } from './content';
import { addDays, fmtDate, monday } from './dates';
import type { NewsletterArticle, WeeklyNewsletterData } from './mail';
import { SECTIONS } from './staticContent';
import { newToken } from './tokens';

export type WeeklyIssue = {
  week: string;
  number: number;
  data: Omit<WeeklyNewsletterData, 'unsubscribeUrl' | 'siteUrl'> & {
    articles: NewsletterArticle[];
    feature: NewsletterArticle;
  };
};

function absoluteUrl(src: string, siteUrl: string): string | undefined {
  if (!src) return undefined;
  if (/^https?:\/\//i.test(src)) return src;
  return `${siteUrl}${src.startsWith('/') ? '' : '/'}${src}`;
}

function toNewsletterArticle(a: ArticleView, siteUrl: string): NewsletterArticle {
  const imageUrl = absoluteUrl(a.coverSrc || a.pic?.src || '', siteUrl);
  return {
    category: sectionLabel(SECTIONS, a.cat),
    title: a.title,
    annotation: a.lead,
    author: a.author,
    readTime: a.readTime,
    url: `${siteUrl}/clanek/${a.slug}`,
    ...(imageUrl ? { imageUrl, imageAlt: a.coverDesc || a.pic?.desc || a.title } : {}),
  };
}

/**
 * Build the weekly newsletter for the week that starts on Monday `week`.
 * Returns null when the week has no issue or no published articles.
 */
export async function buildWeeklyIssue(
  week: string,
  siteUrl: string,
): Promise<WeeklyIssue | null> {
  const start = monday(week);
  const number = issueNumberForDate(start);
  if (number == null) return null;
  const list = await getArticles({ from: start, to: addDays(start, 6) });
  if (list.length === 0) return null;
  const mapped = list.map((a) => toNewsletterArticle(a, siteUrl));
  const [feature, ...articles] = mapped;
  return {
    week: start,
    number,
    data: {
      issueNumber: number,
      issueDate: fmtDate(start),
      issueUrl: `${siteUrl}/vydani/${number}`,
      feature,
      articles,
    },
  };
}

/** Active subscribers with an unsubscribe token. Missing tokens are created once. */
export async function activeSubscribers(): Promise<{ email: string; unsubscribeToken: string }[]> {
  const missing = await db
    .select({ id: newsletterSubscribers.id })
    .from(newsletterSubscribers)
    .where(and(eq(newsletterSubscribers.isActive, true), isNull(newsletterSubscribers.unsubscribeToken)));
  if (missing.length > 0) {
    const rows = missing.map((row) => ({ id: row.id, token: newToken() }));
    await db.execute(sql`
      update newsletter_subscribers as ns
      set unsubscribe_token = v.token, updated_at = now()
      from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as v(id int, token text)
      where ns.id = v.id and ns.unsubscribe_token is null
    `);
  }
  const rows = await db
    .select({
      email: newsletterSubscribers.email,
      unsubscribeToken: newsletterSubscribers.unsubscribeToken,
    })
    .from(newsletterSubscribers)
    .where(eq(newsletterSubscribers.isActive, true));
  return rows.filter(
    (r): r is { email: string; unsubscribeToken: string } => r.unsubscribeToken != null,
  );
}
