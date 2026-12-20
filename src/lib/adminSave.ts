import { randomUUID } from 'node:crypto';
import { and, count, desc, eq, ne } from 'drizzle-orm';
import { db } from '../db';
import {
  adminDrafts,
  articleBlocks,
  articles,
  authors,
  images,
  issues,
  pollOptions,
  polls,
  pollVotes,
  sections,
  terms,
} from '../db/schema';
import { asAdminRole, type AdminRole } from './admins';
import { monday, pragueLocalToDate } from './dates';
import { field } from './forms';
import { saveUploadedImage } from './uploads';

export const ADMIN_KINDS = ['article', 'author', 'term', 'poll'] as const;
export type AdminKind = (typeof ADMIN_KINDS)[number];

export type DraftPayload = Record<string, unknown>;

type ParsedBlock = { kind: string; text: string; data?: unknown };

type StaffRef = { id: string; email?: string; adminRole: AdminRole | null };

function splitRow(line: string): string[] {
  const inner = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells: string[] = [];
  let cur = '';
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (c === '\\' && inner[i + 1] === '|') {
      cur += '|';
      i++;
    } else if (c === '|') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += c;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function isSeparator(cells: string[]): boolean {
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function parseBody(text: string): ParsedBlock[] {
  const lines = text.split(/\r?\n/);
  const blocks: ParsedBlock[] = [];
  let caption = '';
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i].trim();
    if (!s) continue;
    if (/^tabulka:/i.test(s)) {
      caption = s.slice(8).trim();
      continue;
    }
    if (s.startsWith('|')) {
      const parsed: string[][] = [];
      let header = false;
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const cells = splitRow(lines[i].trim());
        if (isSeparator(cells)) {
          if (parsed.length === 1) header = true;
        } else {
          parsed.push(cells);
        }
        i++;
      }
      i--;
      if (parsed.length > 0) {
        const width = Math.max(...parsed.map((r) => r.length));
        const rows = parsed.map((r) => Array.from({ length: width }, (_, c) => r[c] ?? ''));
        const data: { caption?: string; header?: boolean; rows: string[][] } = { rows, header };
        if (caption) data.caption = caption;
        blocks.push({ kind: 'table', text: rows.flat().join(' '), data });
      }
      caption = '';
      continue;
    }
    if (caption) {
      blocks.push({ kind: 'paragraph', text: `Tabulka: ${caption}` });
      caption = '';
    }
    if (s.startsWith('!')) blocks.push({ kind: 'quote', text: s.slice(1).trim() });
    else if (s.startsWith('## ')) blocks.push({ kind: 'heading', text: s.slice(3).trim() });
    else blocks.push({ kind: 'paragraph', text: s });
  }
  if (caption) blocks.push({ kind: 'paragraph', text: `Tabulka: ${caption}` });
  return blocks.filter((b) => b.kind === 'table' || b.text.length > 0);
}

function str(payload: DraftPayload, key: string): string {
  const v = payload[key];
  return typeof v === 'string' ? v.trim() : '';
}

/** Read a submitted form into a JSON-safe payload. Photos are stored now and referenced by id. */
export async function collectPayload(
  kind: string,
  fd: FormData,
  fallbackCoverId: number | null = null,
): Promise<DraftPayload> {
  if (kind === 'article') {
    const editSlug = field(fd, 'editSlug');
    let coverId: number | null = fallbackCoverId;
    if (editSlug) {
      const existing = (
        await db.select({ coverId: articles.coverId }).from(articles).where(eq(articles.slug, editSlug)).limit(1)
      )[0];
      if (existing) coverId = existing.coverId ?? coverId;
    }
    const photo = fd.get('photo');
    if (photo && typeof photo !== 'string' && photo.size > 0) {
      const alt = field(fd, 'alt');
      if (!alt) throw new Error('Doplň popis fotografie.');
      const url = await saveUploadedImage(photo);
      const [img] = await db
        .insert(images)
        .values({ kind: 'upload', url, alt })
        .returning({ id: images.id });
      coverId = img.id;
    }
    return {
      editSlug,
      title: field(fd, 'title'),
      lead: field(fd, 'lead'),
      cat: field(fd, 'cat'),
      author: field(fd, 'author'),
      date: field(fd, 'date'),
      issue: field(fd, 'issue'),
      body: field(fd, 'body'),
      sources: field(fd, 'sources'),
      alt: field(fd, 'alt'),
      coverId,
    };
  }
  if (kind === 'author') {
    return { editName: field(fd, 'editName'), name: field(fd, 'name') };
  }
  if (kind === 'term') {
    return {
      editSlug: field(fd, 'editSlug'),
      title: field(fd, 'title'),
      date: field(fd, 'date'),
      area: field(fd, 'area'),
      lead: field(fd, 'lead'),
      example: field(fd, 'example'),
    };
  }
  if (kind === 'poll') {
    return {
      editWeek: field(fd, 'editWeek'),
      title: field(fd, 'title'),
      start: field(fd, 'start'),
      end: field(fd, 'end'),
      options: field(fd, 'options'),
    };
  }
  throw new Error('Neznámý typ záznamu.');
}

export function isEditPayload(kind: string, payload: DraftPayload): boolean {
  if (kind === 'article' || kind === 'term') return !!str(payload, 'editSlug');
  if (kind === 'author') return !!str(payload, 'editName');
  if (kind === 'poll') return !!str(payload, 'editWeek');
  return false;
}

async function applyArticle(payload: DraftPayload) {
  const editSlug = str(payload, 'editSlug');
  const existing = editSlug
    ? (await db.select().from(articles).where(eq(articles.slug, editSlug)).limit(1))[0]
    : undefined;
  if (editSlug && !existing) throw new Error('Původní článek už neexistuje.');

  const title = str(payload, 'title');
  const lead = str(payload, 'lead');
  const cat = str(payload, 'cat');
  const authorName = str(payload, 'author');
  const date = str(payload, 'date');
  const issueNumber = str(payload, 'issue');
  const bodyText = str(payload, 'body');
  if (!title || title.length > 180) throw new Error('Zadej název článku (max. 180 znaků).');
  if (!lead) throw new Error('Zadej perex.');
  if (!date) throw new Error('Zadej datum a čas vydání.');

  const section = (await db.select().from(sections).where(eq(sections.key, cat)).limit(1))[0];
  if (!section) throw new Error('Vyber rubriku.');

  let author = authorName
    ? (await db.select().from(authors).where(eq(authors.name, authorName)).limit(1))[0]
    : undefined;
  if (!author) {
    const [created] = await db
      .insert(authors)
      .values({ name: authorName || 'Redakce' })
      .onConflictDoNothing({ target: authors.name })
      .returning();
    author =
      created ?? (await db.select().from(authors).where(eq(authors.name, authorName || 'Redakce')).limit(1))[0];
  }

  let issueId: number | null = existing?.issueId ?? null;
  if (issueNumber) {
    const issueRow = (await db.select().from(issues).where(eq(issues.number, Number(issueNumber))).limit(1))[0];
    issueId = issueRow?.id ?? null;
  } else if (editSlug) {
    issueId = null;
  }

  const coverId =
    typeof payload.coverId === 'number' ? payload.coverId : existing?.coverId ?? null;

  const values = {
    title,
    lead,
    sectionId: section.id,
    authorId: author!.id,
    issueId,
    publishedAt: pragueLocalToDate(date),
    isDraft: false,
    coverId,
    sourceNote: str(payload, 'sources') || null,
    updatedAt: new Date(),
  };

  const blocks = parseBody(bodyText);
  let articleId: number;
  if (existing) {
    await db.update(articles).set(values).where(eq(articles.id, existing.id));
    await db.delete(articleBlocks).where(eq(articleBlocks.articleId, existing.id));
    articleId = existing.id;
  } else {
    const [created] = await db
      .insert(articles)
      .values({ ...values, slug: randomUUID(), isDemo: false })
      .returning({ id: articles.id });
    articleId = created.id;
  }
  if (blocks.length > 0) {
    await db.insert(articleBlocks).values(
      blocks.map((b, position) => ({
        articleId,
        position,
        kind: b.kind,
        text: b.text,
        data: b.data ?? null,
      })),
    );
  }
}

async function applyAuthor(payload: DraftPayload) {
  const editName = str(payload, 'editName');
  const name = str(payload, 'name');
  if (!name || name.length > 120) throw new Error('Zadej jméno autora.');
  if (editName) {
    const existing = (await db.select().from(authors).where(eq(authors.name, editName)).limit(1))[0];
    if (existing) {
      await db.update(authors).set({ name }).where(eq(authors.id, existing.id));
      return;
    }
  }
  await db.insert(authors).values({ name }).onConflictDoNothing({ target: authors.name });
}

async function applyTerm(payload: DraftPayload) {
  const editSlug = str(payload, 'editSlug');
  const existing = editSlug
    ? (await db.select().from(terms).where(eq(terms.slug, editSlug)).limit(1))[0]
    : undefined;
  if (editSlug && !existing) throw new Error('Původní pojem už neexistuje.');
  const title = str(payload, 'title');
  const date = str(payload, 'date');
  const area = str(payload, 'area');
  const lead = str(payload, 'lead');
  const example = str(payload, 'example');
  if (!title || !date || !area || !lead || !example) throw new Error('Vyplň všechna pole pojmu.');
  const values = {
    title,
    area,
    lead,
    example,
    publishedOn: date.slice(0, 10),
    updatedAt: new Date(),
  };
  if (existing) {
    await db.update(terms).set(values).where(eq(terms.id, existing.id));
  } else {
    await db.insert(terms).values({ ...values, slug: randomUUID(), isDemo: false });
  }
}

async function applyPoll(payload: DraftPayload) {
  const editWeek = str(payload, 'editWeek');
  const title = str(payload, 'title');
  const start = str(payload, 'start');
  const end = str(payload, 'end');
  const options = str(payload, 'options')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!title) throw new Error('Zadej otázku ankety.');
  if (!start || !end) throw new Error('Zadej začátek a konec hlasování.');
  const week = start.slice(0, 10);
  if (monday(week) !== week) throw new Error('Vyber pondělí. Pro jiný týden vytvoř nový záznam.');
  if (editWeek && editWeek !== week) throw new Error('Vyber pondělí. Pro jiný týden vytvoř nový záznam.');
  if (options.length < 2 || options.length > 10) throw new Error('Zadej 2 až 10 možností.');
  if (end <= start || monday(end.slice(0, 10)) !== week) {
    throw new Error('Zadej 2 až 10 možností a konec ve stejném týdnu.');
  }
  const existing = (await db.select().from(polls).where(eq(polls.weekStart, week)).limit(1))[0];
  if (existing) {
    const votes =
      (
        await db
          .select({ n: count() })
          .from(pollVotes)
          .where(eq(pollVotes.pollId, existing.id))
      )[0]?.n ?? 0;
    if (votes > 0) throw new Error('Anketu s hlasy nelze měnit.');
    await db
      .update(polls)
      .set({
        title,
        startAt: pragueLocalToDate(start),
        endAt: pragueLocalToDate(end),
        isAuto: false,
        updatedAt: new Date(),
      })
      .where(eq(polls.id, existing.id));
    await db.delete(pollOptions).where(eq(pollOptions.pollId, existing.id));
    await db.insert(pollOptions).values(
      options.map((text, position) => ({
        pollId: existing.id,
        position,
        text: text.slice(0, 120),
      })),
    );
  } else {
    const [created] = await db
      .insert(polls)
      .values({
        weekStart: week,
        title,
        startAt: pragueLocalToDate(start),
        endAt: pragueLocalToDate(end),
        isAuto: false,
      })
      .returning({ id: polls.id });
    await db.insert(pollOptions).values(
      options.map((text, position) => ({
        pollId: created.id,
        position,
        text: text.slice(0, 120),
      })),
    );
  }
}

export async function applyPayload(kind: string, payload: DraftPayload): Promise<void> {
  switch (kind) {
    case 'article':
      await applyArticle(payload);
      break;
    case 'author':
      await applyAuthor(payload);
      break;
    case 'term':
      await applyTerm(payload);
      break;
    case 'poll':
      await applyPoll(payload);
      break;
    default:
      throw new Error('Neznámý typ záznamu.');
  }
}

export async function createDraft(
  kind: string,
  payload: DraftPayload,
  user: { id: string; email: string },
): Promise<number> {
  const [row] = await db
    .insert(adminDrafts)
    .values({
      kind,
      payload,
      status: 'pending',
      createdById: user.id,
      createdByEmail: user.email,
    })
    .returning({ id: adminDrafts.id });
  return row.id;
}

export async function getDraftsForStaff(user: { id: string; adminRole: AdminRole | null }) {
  if (user.adminRole === 'admin') {
    const rows = await db
      .select()
      .from(adminDrafts)
      .where(ne(adminDrafts.status, 'rejected'))
      .orderBy(desc(adminDrafts.createdAt));
    return [...rows].sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (b.status === 'pending' && a.status !== 'pending') return 1;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });
  }
  return db
    .select()
    .from(adminDrafts)
    .where(and(eq(adminDrafts.createdById, user.id), ne(adminDrafts.status, 'rejected')))
    .orderBy(desc(adminDrafts.createdAt));
}

export async function editDraft(id: number, fd: FormData, user: StaffRef): Promise<void> {
  const draft = (await db.select().from(adminDrafts).where(eq(adminDrafts.id, id)).limit(1))[0];
  if (!draft) throw new Error('Návrh neexistuje.');
  if (draft.status !== 'pending') throw new Error('Vyřízený návrh nelze upravit.');
  if (user.adminRole !== 'admin' && draft.createdById !== user.id) throw new Error('Chybí oprávnění.');
  const existing = draft.payload as DraftPayload;
  const fallbackCover = typeof existing?.coverId === 'number' ? existing.coverId : null;
  const payload = await collectPayload(draft.kind, fd, fallbackCover);
  await db
    .update(adminDrafts)
    .set({ payload, updatedAt: new Date() })
    .where(eq(adminDrafts.id, id));
}

export async function publishDraft(id: number, user: StaffRef): Promise<void> {
  if (user.adminRole !== 'admin') throw new Error('Schvalovat návrhy může jen hlavní admin.');
  const draft = (await db.select().from(adminDrafts).where(eq(adminDrafts.id, id)).limit(1))[0];
  if (!draft) throw new Error('Návrh neexistuje.');
  if (draft.status !== 'pending') throw new Error('Návrh už je vyřízený.');
  if (draft.createdById === user.id) {
    throw new Error('Vlastní návrh musí schválit jiný hlavní admin.');
  }
  await applyPayload(draft.kind, (draft.payload ?? {}) as DraftPayload);
  await db
    .update(adminDrafts)
    .set({
      status: 'published',
      reviewedById: user.id,
      reviewedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(adminDrafts.id, id));
}

export async function rejectDraft(id: number, user: StaffRef): Promise<void> {
  if (user.adminRole !== 'admin') throw new Error('Zahazovat návrhy může jen hlavní admin.');
  const draft = (await db.select().from(adminDrafts).where(eq(adminDrafts.id, id)).limit(1))[0];
  if (!draft) throw new Error('Návrh neexistuje.');
  if (draft.status !== 'pending') throw new Error('Návrh už je vyřízený.');
  await db.delete(adminDrafts).where(eq(adminDrafts.id, id));
}

/** Save from the Redakce forms. Returns where the user should continue. */
export async function submitAdmin(
  type: string,
  fd: FormData,
  user: { id: string; email: string; adminRole: AdminRole | null },
): Promise<{ tab: string; message: string }> {
  if (!ADMIN_KINDS.includes(type as AdminKind)) throw new Error('Neznámý typ záznamu.');
  const payload = await collectPayload(type, fd);
  const role = asAdminRole(user.adminRole);
  if (role === 'admin' && isEditPayload(type, payload)) {
    await applyPayload(type, payload);
    return { tab: type, message: 'Změny jsou uložené.' };
  }
  await createDraft(type, payload, user);
  return { tab: 'draft', message: 'Návrh je odeslaný ke schválení.' };
}

export async function getPollCountsForCsv() {
  const pollRows = await db.select().from(polls).orderBy(desc(polls.weekStart));
  const allOptions = await db.select().from(pollOptions);
  const counts = await db
    .select({
      pollId: pollVotes.pollId,
      optionId: pollVotes.optionId,
      votes: count().mapWith(Number),
    })
    .from(pollVotes)
    .groupBy(pollVotes.pollId, pollVotes.optionId);
  return { pollRows, allOptions, counts };
}
