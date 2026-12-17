import { randomUUID } from 'node:crypto';
import { count, desc, eq } from 'drizzle-orm';
import { db } from '../db';
import {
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
import { monday, pragueLocalToDate } from './dates';
import { checked, field } from './forms';
import { saveUploadedImage } from './uploads';

function parseBody(text: string): { kind: string; text: string }[] {
  return text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      if (s.startsWith('!')) return { kind: 'quote', text: s.slice(1).trim() };
      if (s.startsWith('## ')) return { kind: 'heading', text: s.slice(3).trim() };
      return { kind: 'paragraph', text: s };
    })
    .filter((b) => b.text.length > 0);
}

async function saveArticle(fd: FormData) {
  const editSlug = field(fd, 'editSlug');
  const existing = editSlug
    ? (await db.select().from(articles).where(eq(articles.slug, editSlug)).limit(1))[0]
    : undefined;

  const title = field(fd, 'title');
  const lead = field(fd, 'lead');
  const cat = field(fd, 'cat');
  const authorName = field(fd, 'author');
  const date = field(fd, 'date');
  const issueNumber = field(fd, 'issue');
  const bodyText = field(fd, 'body');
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

  let coverId = existing?.coverId ?? null;
  let issueId = existing?.issueId ?? null;
  if (fd.has('issue')) {
    if (issueNumber) {
      const issueRow = (await db.select().from(issues).where(eq(issues.number, Number(issueNumber))).limit(1))[0];
      issueId = issueRow?.id ?? null;
    } else {
      issueId = null;
    }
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

  const values = {
    title,
    lead,
    sectionId: section.id,
    authorId: author!.id,
    issueId,
    publishedAt: pragueLocalToDate(date),
    isDraft: checked(fd, 'draft'),
    coverId,
    sourceNote: field(fd, 'sources') || null,
    updatedAt: new Date(),
  };

  const blocks = parseBody(bodyText);
  if (existing) {
    await db.update(articles).set(values).where(eq(articles.id, existing.id));
    await db.delete(articleBlocks).where(eq(articleBlocks.articleId, existing.id));
    if (blocks.length > 0) {
      await db.insert(articleBlocks).values(
        blocks.map((b, position) => ({
          articleId: existing.id,
          position,
          kind: b.kind,
          text: b.text,
        })),
      );
    }
  } else {
    const [created] = await db
      .insert(articles)
      .values({ ...values, slug: randomUUID(), isDemo: false })
      .returning({ id: articles.id });
    if (blocks.length > 0) {
      await db.insert(articleBlocks).values(
        blocks.map((b, position) => ({
          articleId: created.id,
          position,
          kind: b.kind,
          text: b.text,
        })),
      );
    }
  }
}

async function saveAuthor(fd: FormData) {
  const editName = field(fd, 'editName');
  const name = field(fd, 'name');
  if (!name || name.length > 120) throw new Error('Zadej jméno autora.');
  if (editName) {
    await db.update(authors).set({ name }).where(eq(authors.name, editName));
  } else {
    await db.insert(authors).values({ name }).onConflictDoNothing({ target: authors.name });
  }
}

async function saveTerm(fd: FormData) {
  const editSlug = field(fd, 'editSlug');
  const existing = editSlug
    ? (await db.select().from(terms).where(eq(terms.slug, editSlug)).limit(1))[0]
    : undefined;
  const title = field(fd, 'title');
  const date = field(fd, 'date');
  const area = field(fd, 'area');
  const lead = field(fd, 'lead');
  const example = field(fd, 'example');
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

async function savePoll(fd: FormData) {
  const editWeek = field(fd, 'editWeek');
  const title = field(fd, 'title');
  const start = field(fd, 'start');
  const end = field(fd, 'end');
  const options = field(fd, 'options')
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
    const votes = (await db
      .select({ n: count() })
      .from(pollVotes)
      .where(eq(pollVotes.pollId, existing.id)))[0]?.n ?? 0;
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


export async function saveAdmin(fd: FormData): Promise<string> {
  const type = field(fd, 'type');
  switch (type) {
    case 'article':
      await saveArticle(fd);
      break;
    case 'author':
      await saveAuthor(fd);
      break;
    case 'term':
      await saveTerm(fd);
      break;
    case 'poll':
      await savePoll(fd);
      break;
    default:
      throw new Error('Neznámý typ záznamu.');
  }
  return type;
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

