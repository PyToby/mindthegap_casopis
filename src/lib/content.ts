import { alias } from 'drizzle-orm/pg-core';
import { and, asc, desc, eq, inArray, isNotNull, lte, ne, sql } from 'drizzle-orm';
import { db } from '../db';
import {
  articleBlocks,
  articleSources,
  articles,
  authors,
  images,
  pollOptions,
  polls,
  pollVotes,
  sources,
  terms,
  users,
} from '../db/schema';
import { POLL_QUESTIONS, SECTIONS } from './staticContent';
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
  authorId: number;
  authorUserId: string | null;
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

export function getSections(): SectionView[] {
  return SECTIONS;
}

export function sectionLabel(sectionList: SectionView[], key: string): string {
  return sectionList.find((s) => s.key === key)?.name ?? 'MĚSÍČNÍ SPECIALITA';
}

export function readTime(lead: string, blocks: BlockView[]): string {
  const words = [lead, ...blocks.map((b) => b.text)].join(' ').split(/\s+/).filter(Boolean);
  return `${Math.max(1, Math.ceil(words.length / 145))} min čtení`;
}

export type ArticleFilters = {
  includeDrafts?: boolean;
  now?: Date;
  section?: string;
  authorId?: number;
  issueNumber?: number;
  slug?: string;
  excludeId?: number;
  preferSection?: string;
  from?: string;
  to?: string;
  limit?: number;
  /** Diacritic-insensitive full-text filter on title, lead, author and blocks. */
  search?: string;
  /** Sections whose name matched a section search. */
  sectionKeys?: string[];
};

export async function getArticles(opts: ArticleFilters = {}): Promise<ArticleView[]> {
  const cover = alias(images, 'cover_img');
  const photo = alias(images, 'photo_img');
  const now = opts.now ?? new Date();
  const conditions = [];
  if (!opts.includeDrafts) {
    conditions.push(eq(articles.isDraft, false), lte(articles.publishedAt, now));
  }
  if (opts.section) conditions.push(eq(articles.sectionKey, opts.section));
  if (opts.authorId != null) conditions.push(eq(articles.authorId, opts.authorId));
  if (opts.issueNumber != null) conditions.push(eq(articles.issueNumber, opts.issueNumber));
  if (opts.slug) conditions.push(eq(articles.slug, opts.slug));
  if (opts.excludeId != null) conditions.push(ne(articles.id, opts.excludeId));
  const dayRe = /^\d{4}-\d{2}-\d{2}$/;
  if (opts.from && dayRe.test(opts.from)) {
    conditions.push(
      sql`(${articles.publishedAt} AT TIME ZONE 'Europe/Prague')::date >= ${opts.from}::date`,
    );
  }
  if (opts.to && dayRe.test(opts.to)) {
    conditions.push(
      sql`(${articles.publishedAt} AT TIME ZONE 'Europe/Prague')::date <= ${opts.to}::date`,
    );
  }
  const searchTerm = normalizeText(opts.search ?? '').trim();
  if (searchTerm) {
    const norm = (col: unknown) =>
      sql`translate(lower(coalesce(${col}, '')), 'áčďéěíňóřšťúůýž', 'acdeeinorstuuyz')`;
    const parts = [
      sql`strpos(${norm(articles.title)}, ${searchTerm}) > 0`,
      sql`strpos(${norm(articles.lead)}, ${searchTerm}) > 0`,
      sql`strpos(${norm(sql`coalesce(${users.username}, ${authors.name})`)}, ${searchTerm}) > 0`,
    ];
    if (opts.sectionKeys && opts.sectionKeys.length > 0) {
      parts.push(inArray(articles.sectionKey, opts.sectionKeys));
    }
    parts.push(
      sql`exists (select 1 from article_blocks ab where ab.article_id = ${articles.id} and strpos(translate(lower(coalesce(ab.text, '')), 'áčďéěíňóřšťúůýž', 'acdeeinorstuuyz'), ${searchTerm}) > 0)`,
    );
    conditions.push(sql`(${sql.join(parts, sql` or `)})`);
  }
  const query = db
    .select({
      id: articles.id,
      slug: articles.slug,
      title: articles.title,
      lead: articles.lead,
      publishedAt: articles.publishedAt,
      isDraft: articles.isDraft,
      isDemo: articles.isDemo,
      sourceNote: articles.sourceNote,
      sectionKey: articles.sectionKey,
      authorId: authors.id,
      authorUserId: authors.userId,
      authorName: sql<string>`coalesce(${users.username}, ${authors.name})`,
      coverUrl: cover.url,
      coverAlt: cover.alt,
      photoUrl: photo.url,
      photoAlt: photo.alt,
      photoCreditUrl: photo.creditUrl,
      issueNumber: articles.issueNumber,
    })
    .from(articles)
    .innerJoin(authors, eq(authors.id, articles.authorId))
    .leftJoin(users, eq(users.id, authors.userId))
    .leftJoin(cover, eq(cover.id, articles.coverId))
    .leftJoin(photo, eq(photo.id, articles.photoId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(
      ...(opts.preferSection
        ? [sql`case when ${articles.sectionKey} = ${opts.preferSection} then 0 else 1 end`]
        : []),
      desc(articles.publishedAt),
      desc(articles.id),
    );

  const rows = opts.limit ? await query.limit(opts.limit) : await query;
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);

  const [blocks, refs] = await Promise.all([
    db
      .select()
      .from(articleBlocks)
      .where(inArray(articleBlocks.articleId, ids))
      .orderBy(asc(articleBlocks.articleId), asc(articleBlocks.position)),
    db
      .select({
        articleId: articleSources.articleId,
        position: articleSources.position,
        title: sources.title,
        url: sources.url,
      })
      .from(articleSources)
      .innerJoin(sources, eq(sources.id, articleSources.sourceId))
      .where(inArray(articleSources.articleId, ids))
      .orderBy(asc(articleSources.articleId), asc(articleSources.position)),
  ]);

  const blocksBy: Record<number, BlockView[]> = {};
  for (const b of blocks) {
    (blocksBy[b.articleId] ??= []).push({ kind: b.kind, text: b.text, data: b.data });
  }
  const refsBy: Record<number, { title: string; url: string }[]> = {};
  for (const r of refs) {
    (refsBy[r.articleId] ??= []).push({ title: r.title, url: r.url });
  }

  return rows.map((r) => {
    const blockList = blocksBy[r.id] ?? [];
    return {
      id: r.id,
      slug: r.slug,
      cat: r.sectionKey,
      date: toPragueIso(r.publishedAt),
      title: r.title,
      lead: r.lead,
      author: r.authorName,
      authorId: r.authorId,
      authorUserId: r.authorUserId,
      blocks: blockList,
      refs: refsBy[r.id] ?? [],
      sourceNote: r.sourceNote,
      issueId: null,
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

export async function getAuthor(id: number): Promise<{ id: number; name: string; userId: string | null } | null> {
  const rows = await db
    .select({
      id: authors.id,
      name: sql<string>`coalesce(${users.username}, ${authors.name})`,
      userId: authors.userId,
    })
    .from(authors)
    .leftJoin(users, eq(users.id, authors.userId))
    .where(eq(authors.id, id))
    .limit(1);
  return rows[0] ?? null;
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

export function issueNumberForDate(day: string): number | null {
  const startMs = midnight(ISSUE_START);
  const targetMs = midnight(monday(day));
  const diff = Math.round((targetMs - startMs) / (7 * DAY_MS));
  return diff >= 0 ? diff + 1 : null;
}

/** Weekly issues are derived from the start date and the current week. */
export async function getIssues(): Promise<IssueView[]> {
  const today = pragueToday();
  const startMs = midnight(ISSUE_START);
  const endMs = midnight(monday(today));
  const count = Math.max(1, 1 + Math.round((endMs - startMs) / (7 * DAY_MS)));
  const list: IssueView[] = [];
  for (let i = 0; i < count; i++) {
    const id = isoDay(startMs + i * 7 * DAY_MS);
    const number = i + 1;
    list.push({
      id,
      date: id,
      number,
      title: `Číslo ${String(number).padStart(3, '0')}`,
      lead: null,
    });
  }
  return list;
}

export async function findIssueByNumber(n: number): Promise<IssueView | null> {
  const all = await getIssues();
  return all.find((i) => i.number === n) ?? null;
}

type PollRow = typeof polls.$inferSelect;

function autoPollValues(wk: string) {
  let title = 'Anketa týdne';
  let optionTexts: string[] = ['Ano', 'Ne'];
  if (POLL_QUESTIONS.length > 0) {
    const i = Math.round((midnight(wk) - midnight(ISSUE_START)) / (7 * DAY_MS));
    const tpl = POLL_QUESTIONS[((i % POLL_QUESTIONS.length) + POLL_QUESTIONS.length) % POLL_QUESTIONS.length];
    title = tpl.question;
    optionTexts = tpl.options;
  }
  return {
    weekStart: wk,
    title,
    startAt: pragueLocalToDate(`${wk}T00:00`),
    endAt: pragueLocalToDate(`${addDays(wk, 6)}T23:59`),
    isAuto: true,
    optionTexts,
  };
}

/** Load options, vote counts and the user's own vote for many polls with three queries. */
async function loadPollViews(pollRows: PollRow[], userId: string | null): Promise<PollView[]> {
  if (pollRows.length === 0) return [];
  const ids = pollRows.map((p) => p.id);
  const [optRows, countRows, mineRows] = await Promise.all([
    db
      .select()
      .from(pollOptions)
      .where(inArray(pollOptions.pollId, ids))
      .orderBy(asc(pollOptions.pollId), asc(pollOptions.position)),
    db
      .select({
        pollId: pollVotes.pollId,
        optionId: pollVotes.optionId,
        votes: sql<number>`count(*)::int`,
      })
      .from(pollVotes)
      .where(inArray(pollVotes.pollId, ids))
      .groupBy(pollVotes.pollId, pollVotes.optionId),
    userId
      ? db
          .select({ pollId: pollVotes.pollId, optionId: pollVotes.optionId })
          .from(pollVotes)
          .where(and(inArray(pollVotes.pollId, ids), eq(pollVotes.userId, userId)))
      : Promise.resolve([] as { pollId: number; optionId: number }[]),
  ]);
  const optsBy = new Map<number, typeof optRows>();
  for (const o of optRows) {
    const list = optsBy.get(o.pollId) ?? [];
    list.push(o);
    optsBy.set(o.pollId, list);
  }
  const countsBy = new Map<number, Map<number, number>>();
  const totalBy = new Map<number, number>();
  for (const c of countRows) {
    let counts = countsBy.get(c.pollId);
    if (!counts) countsBy.set(c.pollId, (counts = new Map()));
    counts.set(c.optionId, c.votes);
    totalBy.set(c.pollId, (totalBy.get(c.pollId) ?? 0) + c.votes);
  }
  const mineBy = new Map<number, number>();
  for (const v of mineRows) mineBy.set(v.pollId, v.optionId);
  const now = Date.now();
  return pollRows.map((pollRow) => {
    const total = totalBy.get(pollRow.id) ?? 0;
    const counts = countsBy.get(pollRow.id);
    return {
      id: pollRow.id,
      week: pollRow.weekStart,
      title: pollRow.title,
      start: toPragueIso(pollRow.startAt),
      end: toPragueIso(pollRow.endAt),
      options: (optsBy.get(pollRow.id) ?? []).map((o) => {
        const votes = counts?.get(o.id) ?? 0;
        return {
          id: o.id,
          text: o.text,
          votes,
          percent: total ? Math.round((votes / total) * 100) : 0,
        };
      }),
      total,
      isOpen: pollRow.startAt.getTime() <= now && pollRow.endAt.getTime() >= now,
      mine: mineBy.get(pollRow.id) ?? null,
    };
  });
}

async function loadPoll(pollId: number, userId: string | null): Promise<PollView | null> {
  const pollRow = (await db.select().from(polls).where(eq(polls.id, pollId)).limit(1))[0];
  if (!pollRow) return null;
  const [view] = await loadPollViews([pollRow], userId);
  return view ?? null;
}

/** Return polls for the given weeks, creating any automatic polls that are missing. */
async function ensurePolls(weeks: string[]): Promise<PollRow[]> {
  if (weeks.length === 0) return [];
  const existing = await db.select().from(polls).where(inArray(polls.weekStart, weeks));
  const have = new Set(existing.map((p) => p.weekStart));
  const missing = weeks.filter((w) => !have.has(w));
  if (missing.length === 0) return existing;
  const prepared = missing.map((wk) => autoPollValues(wk));
  const inserted = await db
    .insert(polls)
    .values(
      prepared.map((p) => ({
        weekStart: p.weekStart,
        title: p.title,
        startAt: p.startAt,
        endAt: p.endAt,
        isAuto: p.isAuto,
      })),
    )
    .onConflictDoNothing({ target: polls.weekStart })
    .returning();
  const optionValues = inserted.flatMap((row) => {
    const prep = prepared.find((p) => p.weekStart === row.weekStart);
    if (!prep) return [];
    return prep.optionTexts.map((text, position) => ({
      pollId: row.id,
      position,
      text: text.slice(0, 120),
    }));
  });
  if (optionValues.length > 0) await db.insert(pollOptions).values(optionValues);
  return db.select().from(polls).where(inArray(polls.weekStart, weeks));
}

/** Return the poll for a week (Monday date). Creates the automatic poll from the question bank if missing. */
export async function getOrCreatePoll(week: string, userId: string | null = null): Promise<PollView> {
  const wk = monday(week);
  const existing = (await db.select().from(polls).where(eq(polls.weekStart, wk)).limit(1))[0];
  if (existing) {
    return (await loadPollViews([existing], userId))[0]!;
  }
  const { optionTexts, ...values } = autoPollValues(wk);
  const inserted = await db
    .insert(polls)
    .values(values)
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
  const rows = await ensurePolls(issueList.map((issue) => issue.id));
  const views = await loadPollViews(rows, userId);
  const byWeek = new Map(views.map((v) => [v.week, v]));
  const reversed = [...issueList].reverse();
  const items = [];
  for (const issue of reversed) {
    const poll = byWeek.get(issue.id);
    if (!poll) throw new Error('Anketu se nepodařilo vytvořit.');
    items.push({ issue, poll });
  }
  return { issues: issueList, items };
}

export async function getImageById(id: number): Promise<{ url: string; alt: string } | null> {
  const row = (await db.select().from(images).where(eq(images.id, id)).limit(1))[0];
  return row ? { url: row.url ?? '', alt: row.alt } : null;
}

export async function getAdminData() {
  const articleList = await getArticles({ includeDrafts: true });
  const termList = await getTermList();
  const authorRows = await db
    .select({ id: authors.id, name: authors.name, userId: authors.userId })
    .from(authors)
    .orderBy(asc(authors.name));
  const staffRows = await db
    .select({ id: users.id, username: users.username, email: users.email })
    .from(users)
    .where(isNotNull(users.adminRole))
    .orderBy(asc(users.username));
  const authorIdByUser = new Map<string, number>();
  for (const a of authorRows) if (a.userId) authorIdByUser.set(a.userId, a.id);
  const issueList = await getIssues();
  const pollRows = await db.select().from(polls).orderBy(desc(polls.weekStart));
  const pollList: PollView[] = await loadPollViews(pollRows, null);
  return {
    articles: articleList,
    terms: termList,
    authorAccounts: staffRows.map((u) => ({
      userId: u.id,
      username: u.username,
      email: u.email,
      authorId: authorIdByUser.get(u.id) ?? null,
    })),
    legacyAuthors: authorRows.filter((a) => !a.userId).map((a) => ({ id: a.id, name: a.name })),
    issues: issueList,
    polls: pollList,
    pollCount: pollRows.length,
  };
}

/** Polls the user voted in, with full option results and the user's own choice. */
export async function getUserVotes(userId: string): Promise<PollView[]> {
  const voted = await db
    .select({ pollId: polls.id })
    .from(pollVotes)
    .innerJoin(polls, eq(polls.id, pollVotes.pollId))
    .where(eq(pollVotes.userId, userId))
    .orderBy(desc(polls.weekStart));
  if (voted.length === 0) return [];
  const pollRows = await db
    .select()
    .from(polls)
    .where(inArray(polls.id, voted.map((v) => v.pollId)));
  const views = await loadPollViews(pollRows, userId);
  return views.sort((a, b) => b.week.localeCompare(a.week));
}

export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

export { fmtDate, weekdayCs, weekNo, monday, isoDay, midnight, addDays, pragueNowIso, pragueToday, DAY_MS };
