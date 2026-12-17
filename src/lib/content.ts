import { alias } from 'drizzle-orm/pg-core';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../db';
import {
  articleBlocks,
  articleSources,
  articles,
  authors,
  images,
  issues,
  newsletterSubscribers,
  pages,
  pollOptions,
  pollTemplates,
  pollTemplateOptions,
  polls,
  pollVotes,
  sections,
  siteSettings,
  sources,
  terms,
} from '../db/schema';
import {
  DAY_MS,
  ISSUE_START,
  addDays,
  fmtDate,
  isoDay,
  midnight,
  monday,
  pragueLocalToDate,
  pragueNowIso,
  pragueToday,
  toPragueIso,
  weekNo,
  weekdayCs,
} from './dates';

export type BlockView = { kind: string; text: string; data: unknown };

export type ArticleView = {
  id: number;
  slug: string;
  cat: string;
  date: string;
  title: string;
  lead: string;
  author: string;
  blocks: BlockView[];
  refs: { title: string; url: string }[];
  sourceNote: string | null;
  demo: boolean;
  draft: boolean;
  issueId: number | null;
  issueNumber: number | null;
  coverSrc: string;
  coverDesc: string;
  pic: { src: string; desc: string; creditUrl: string | null } | null;
  readTime: string;
};

export type SectionView = { key: string; name: string; description: string; isSpecial: boolean };
export type TermView = {
  id: number;
  slug: string;
  title: string;
  area: string;
  lead: string;
  example: string;
  date: string;
};
export type IssueView = { id: string; date: string; number: number; title: string; lead: string | null };

export type PollOptionView = { id: number; text: string; votes: number; percent: number };
export type PollView = {
  id: number;
  week: string;
  title: string;
  start: string;
  end: string;
  options: PollOptionView[];
  total: number;
  isOpen: boolean;
  mine: number | null;
};

export const SECTION_KEYS_MAIN = ['tech', 'trh', 'firma', 'tyden'];
export const SECTION_KEYS_SPECIAL = ['vyzkum', 'cesko', 'rozhovor'];

export async function getSections(): Promise<SectionView[]> {
  const rows = await db.select().from(sections).orderBy(asc(sections.sortOrder), asc(sections.id));
  return rows.map((r) => ({
    key: r.key,
    name: r.name,
    description: r.description,
    isSpecial: r.isSpecial,
  }));
}

export async function getSettings(): Promise<Record<string, string>> {
  const rows = await db.select().from(siteSettings);
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export function sectionLabel(sectionList: SectionView[], key: string): string {
  return sectionList.find((s) => s.key === key)?.name ?? 'MĚSÍČNÍ SPECIALITA';
}

export function readTime(lead: string, blocks: BlockView[]): string {
  const words = [lead, ...blocks.map((b) => b.text)].join(' ').split(/\s+/).filter(Boolean);
  return `${Math.max(1, Math.ceil(words.length / 145))} min čtení`;
}

export async function getArticles(opts: { includeDrafts?: boolean; now?: Date } = {}): Promise<
  ArticleView[]
> {
  const cover = alias(images, 'cover_img');
  const photo = alias(images, 'photo_img');
  const now = opts.now ?? new Date();
  const rows = await db
    .select({
      id: articles.id,
      slug: articles.slug,
      title: articles.title,
      lead: articles.lead,
      publishedAt: articles.publishedAt,
      isDraft: articles.isDraft,
      isDemo: articles.isDemo,
      sourceNote: articles.sourceNote,
      sectionKey: sections.key,
      authorName: authors.name,
      coverUrl: cover.url,
      coverAlt: cover.alt,
      photoUrl: photo.url,
      photoAlt: photo.alt,
      photoCreditUrl: photo.creditUrl,
      issueId: articles.issueId,
      issueNumber: issues.number,
    })
    .from(articles)
    .innerJoin(sections, eq(sections.id, articles.sectionId))
    .innerJoin(authors, eq(authors.id, articles.authorId))
    .leftJoin(issues, eq(issues.id, articles.issueId))
    .leftJoin(cover, eq(cover.id, articles.coverId))
    .leftJoin(photo, eq(photo.id, articles.photoId))
    .orderBy(desc(articles.publishedAt), desc(articles.id));

  const visible = opts.includeDrafts
    ? rows
    : rows.filter((r) => !r.isDraft && r.publishedAt.getTime() <= now.getTime());

  if (visible.length === 0) return [];
  const ids = visible.map((r) => r.id);

  const blocks = await db
    .select()
    .from(articleBlocks)
    .where(inArray(articleBlocks.articleId, ids))
    .orderBy(asc(articleBlocks.articleId), asc(articleBlocks.position));

  const refs = await db
    .select({
      articleId: articleSources.articleId,
      position: articleSources.position,
      title: sources.title,
      url: sources.url,
    })
    .from(articleSources)
    .innerJoin(sources, eq(sources.id, articleSources.sourceId))
    .where(inArray(articleSources.articleId, ids))
    .orderBy(asc(articleSources.articleId), asc(articleSources.position));

  const blocksBy: Record<number, BlockView[]> = {};
  for (const b of blocks) {
    (blocksBy[b.articleId] ??= []).push({ kind: b.kind, text: b.text, data: b.data });
  }
  const refsBy: Record<number, { title: string; url: string }[]> = {};
  for (const r of refs) {
    (refsBy[r.articleId] ??= []).push({ title: r.title, url: r.url });
  }

  return visible.map((r) => {
    const blockList = blocksBy[r.id] ?? [];
    return {
      id: r.id,
      slug: r.slug,
      cat: r.sectionKey,
      date: toPragueIso(r.publishedAt),
      title: r.title,
      lead: r.lead,
      author: r.authorName,
      blocks: blockList,
      refs: refsBy[r.id] ?? [],
      sourceNote: r.sourceNote,
      issueId: r.issueId ?? null,
      issueNumber: r.issueNumber ?? null,
      demo: r.isDemo,
      draft: r.isDraft,
      coverSrc: r.coverUrl ?? '',
      coverDesc: r.coverAlt ?? '',
      pic: r.photoUrl ? { src: r.photoUrl, desc: r.photoAlt ?? '', creditUrl: r.photoCreditUrl } : null,
      readTime: readTime(r.lead, blockList),
    };
  });
}

export async function getTermList(): Promise<TermView[]> {
  const rows = await db.select().from(terms).orderBy(desc(terms.publishedOn), desc(terms.id));
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    area: r.area,
    lead: r.lead,
    example: r.example,
    date: r.publishedOn,
  }));
}

export function glossaryPick(
  dict: TermView[],
  today: string,
  startDay = '2026-12-01',
): { list: TermView[]; wait: number } {
  const count = Math.floor((midnight(today) - midnight(startDay)) / DAY_MS);
  let wait = 3 - ((count % 3) + 3) % 3;
  if (wait === 0) wait = 3;
  const start = count >= 21 ? (Math.floor(count / 3) % 7) * 3 : 0;
  let list = [...dict.slice(start), ...dict.slice(0, start)].slice(0, 3);
  const recentCutoff = midnight(today) - 3 * DAY_MS;
  if (dict.some((t) => midnight(t.date) > recentCutoff)) list = dict.slice(0, 3);
  return { list, wait };
}

export async function getSetting(key: string, fallback = ''): Promise<string> {
  const rows = await db
    .select({ value: siteSettings.value })
    .from(siteSettings)
    .where(eq(siteSettings.key, key))
    .limit(1);
  return rows[0]?.value ?? fallback;
}

export async function getIssueStart(): Promise<string> {
  return getSetting('issue_start', ISSUE_START);
}

/**
 * Issues are stored in the database. If a week between issue_start and the
 * current week has no row yet, it is created here so every issue can be edited
 * in the admin panel and is always read back from the database.
 */
export async function getIssues(): Promise<IssueView[]> {
  const today = pragueToday();
  const startDay = await getIssueStart();
  const startMs = midnight(startDay);
  const endMs = midnight(monday(today));
  const count = Math.max(1, 1 + Math.round((endMs - startMs) / (7 * DAY_MS)));
  const ids: string[] = [];
  for (let i = 0; i < count; i++) ids.push(isoDay(startMs + i * 7 * DAY_MS));

  const dbRows = await db.select().from(issues);
  const byDate = new Map(dbRows.map((r) => [r.date, r]));
  const missing = ids
    .map((id, i) => ({ id, i }))
    .filter(({ id }) => !byDate.has(id))
    .map(({ id, i }) => ({
      date: id,
      number: i + 1,
      title: `Číslo ${String(i + 1).padStart(3, '0')}`,
    }));
  if (missing.length > 0) {
    await db.insert(issues).values(missing).onConflictDoNothing({ target: issues.date });
    const refreshed = await db.select().from(issues);
    for (const r of refreshed) byDate.set(r.date, r);
  }

  return ids.map((id, i) => {
    const row = byDate.get(id);
    return {
      id,
      date: id,
      number: row?.number ?? i + 1,
      title: row?.title ?? `Číslo ${String(i + 1).padStart(3, '0')}`,
      lead: row?.lead ?? null,
    };
  });
}

export async function findIssue(id: string): Promise<IssueView | null> {
  const all = await getIssues();
  return all.find((i) => i.id === id) ?? null;
}

export async function findIssueByNumber(n: number): Promise<IssueView | null> {
  const all = await getIssues();
  return all.find((i) => i.number === n) ?? null;
}

async function loadPoll(pollId: number, userId: string | null): Promise<PollView | null> {
  const pollRow = (await db.select().from(polls).where(eq(polls.id, pollId)).limit(1))[0];
  if (!pollRow) return null;
  const optRows = await db
    .select()
    .from(pollOptions)
    .where(eq(pollOptions.pollId, pollId))
    .orderBy(asc(pollOptions.position));
  const voteRows = await db
    .select({ optionId: pollVotes.optionId, userId: pollVotes.userId })
    .from(pollVotes)
    .where(eq(pollVotes.pollId, pollId));
  const counts = new Map<number, number>();
  let mine: number | null = null;
  for (const v of voteRows) {
    counts.set(v.optionId, (counts.get(v.optionId) ?? 0) + 1);
    if (userId && v.userId === userId) mine = v.optionId;
  }
  const total = voteRows.length;
  const now = Date.now();
  return {
    id: pollRow.id,
    week: pollRow.weekStart,
    title: pollRow.title,
    start: toPragueIso(pollRow.startAt),
    end: toPragueIso(pollRow.endAt),
    options: optRows.map((o) => {
      const votes = counts.get(o.id) ?? 0;
      return {
        id: o.id,
        text: o.text,
        votes,
        percent: total ? Math.round((votes / total) * 100) : 0,
      };
    }),
    total,
    isOpen: pollRow.startAt.getTime() <= now && pollRow.endAt.getTime() >= now,
    mine,
  };
}

/** Return the poll for a week (Monday date). Creates the automatic poll from the question bank if missing. */
export async function getOrCreatePoll(week: string, userId: string | null = null): Promise<PollView> {
  const wk = monday(week);
  const existing = (await db.select().from(polls).where(eq(polls.weekStart, wk)).limit(1))[0];
  if (existing) {
    return (await loadPoll(existing.id, userId))!;
  }

  const templates = await db
    .select()
    .from(pollTemplates)
    .where(eq(pollTemplates.isActive, true))
    .orderBy(asc(pollTemplates.sortOrder), asc(pollTemplates.id));

  let title = 'Anketa týdne';
  let optionTexts: string[] = ['Ano', 'Ne'];
  let templateId: number | null = null;

  if (templates.length > 0) {
    const issueStart = await getIssueStart();
    const i = Math.round((midnight(wk) - midnight(issueStart)) / (7 * DAY_MS));
    const tpl = templates[((i % templates.length) + templates.length) % templates.length];
    templateId = tpl.id;
    title = tpl.question;
    const opts = await db
      .select()
      .from(pollTemplateOptions)
      .where(eq(pollTemplateOptions.templateId, tpl.id))
      .orderBy(asc(pollTemplateOptions.position));
    optionTexts = opts.map((o) => o.text);
  }

  const inserted = await db
    .insert(polls)
    .values({
      weekStart: wk,
      title,
      startAt: pragueLocalToDate(`${wk}T00:00`),
      endAt: pragueLocalToDate(`${addDays(wk, 6)}T23:59`),
      isAuto: true,
      templateId,
    })
    .onConflictDoNothing({ target: polls.weekStart })
    .returning();

  let pollId = inserted[0]?.id;
  if (!pollId) {
    pollId = (await db.select().from(polls).where(eq(polls.weekStart, wk)).limit(1))[0]?.id;
  }
  if (!pollId) throw new Error('Anketu se nepodařilo vytvořit.');
  if (inserted[0]) {
    await db.insert(pollOptions).values(
      optionTexts.map((text, position) => ({ pollId: pollId!, position, text: text.slice(0, 120) })),
    );
  }
  return (await loadPoll(pollId, userId))!;
}

export async function getCurrentWeekPoll(userId: string | null = null): Promise<PollView> {
  return getOrCreatePoll(monday(pragueToday()), userId);
}

export async function getIssuesWithPolls(userId: string | null = null) {
  const issueList = await getIssues();
  const reversed = [...issueList].reverse();
  const items = [];
  for (const issue of reversed) {
    items.push({ issue, poll: await getOrCreatePoll(issue.id, userId) });
  }
  return { issues: issueList, items };
}

export async function getPages(): Promise<Record<string, { title: string; body: string }>> {
  const rows = await db.select().from(pages).where(eq(pages.isPublished, true));
  return Object.fromEntries(rows.map((r) => [r.slug, { title: r.title, body: r.body }]));
}

export async function getAdminData() {
  const articleList = await getArticles({ includeDrafts: true });
  const termList = await getTermList();
  const authorRows = await db.select().from(authors).orderBy(asc(authors.name));
  const issueList = await getIssues();
  const pollRows = await db
    .select({ week: polls.weekStart })
    .from(polls)
    .orderBy(desc(polls.weekStart));
  const pollList: PollView[] = [];
  for (const r of pollRows) {
    pollList.push(await getOrCreatePoll(r.week));
  }
  return {
    articles: articleList,
    terms: termList,
    authors: authorRows.map((a) => a.name),
    issues: issueList,
    polls: pollList,
    pollCount: pollRows.length,
  };
}

export async function getVoteCounts() {
  const rows = await db
    .select({
      pollId: pollVotes.pollId,
      optionId: pollVotes.optionId,
      votes: sql<number>`count(*)::int`,
    })
    .from(pollVotes)
    .groupBy(pollVotes.pollId, pollVotes.optionId);
  const out: Record<number, Record<number, number>> = {};
  for (const r of rows) {
    (out[r.pollId] ??= {})[r.optionId] = r.votes;
  }
  return out;
}

export async function getUserVotes(userId: string) {
  return db
    .select({ week: polls.weekStart, title: polls.title })
    .from(pollVotes)
    .innerJoin(polls, eq(polls.id, pollVotes.pollId))
    .where(eq(pollVotes.userId, userId))
    .orderBy(desc(polls.weekStart));
}

export async function getSubscribed(email: string): Promise<boolean> {
  const rows = await db
    .select({ id: newsletterSubscribers.id })
    .from(newsletterSubscribers)
    .where(
      and(eq(newsletterSubscribers.email, email.toLowerCase()), eq(newsletterSubscribers.isActive, true)),
    )
    .limit(1);
  return rows.length > 0;
}

export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

export { fmtDate, weekdayCs, weekNo, monday, isoDay, midnight, addDays, pragueNowIso, pragueToday, DAY_MS };
