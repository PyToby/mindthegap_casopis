import { and, desc, eq, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../db';
import { articles, discussionLikes, discussionMessages, images, users } from '../db/schema';
import { currentIssueNumber } from './content';
import { fmtDate, toPragueIso } from './dates';

export const DISCUSSION_MAX_LENGTH = 2000;
export const DISCUSSION_MAX_LINKS = 3;
export const DISCUSSION_PAGE_SIZE = 8;

export type DiscussionMessageView = {
  id: number;
  body: string;
  createdAt: string;
  timeLabel: string;
  authorId: string;
  authorName: string;
  likes: number;
  liked: boolean;
  replies: DiscussionMessageView[];
};

export type DiscussionView = {
  messages: DiscussionMessageView[];
  total: number;
  hasMore: boolean;
  nextCursor: number | null;
};

function timeLabel(date: Date): string {
  const iso = toPragueIso(date);
  return `${fmtDate(iso)} · ${iso.slice(11, 16)}`;
}

const likesCountExpr = sql<number>`(select count(*)::int from ${discussionLikes} where ${discussionLikes.messageId} = ${discussionMessages.id})`;

function likedExpr(viewerId: string | null) {
  return viewerId
    ? sql<boolean>`exists(select 1 from ${discussionLikes} where ${discussionLikes.messageId} = ${discussionMessages.id} and ${discussionLikes.userId} = ${viewerId})`
    : sql<boolean>`false`;
}

const messageColumns = (viewerId: string | null) => ({
  id: discussionMessages.id,
  parentId: discussionMessages.parentId,
  body: discussionMessages.body,
  createdAt: discussionMessages.createdAt,
  userId: discussionMessages.userId,
  username: users.username,
  likes: likesCountExpr,
  liked: likedExpr(viewerId),
});

type Row = {
  id: number;
  parentId: number | null;
  body: string;
  createdAt: Date;
  userId: string;
  username: string;
  likes: number;
  liked: boolean;
};

function toView(r: Row): DiscussionMessageView {
  const createdAt = toPragueIso(r.createdAt);
  return {
    id: r.id,
    body: r.body,
    createdAt,
    timeLabel: timeLabel(r.createdAt),
    authorId: r.userId,
    authorName: r.username,
    likes: r.likes,
    liked: r.liked,
    replies: [],
  };
}

/**
 * Load one page of top-level messages (newest first) with their replies.
 * Pass `beforeId` to load older messages, or `focusId` to start at the page
 * that contains a message (used for shareable links).
 */
export async function getDiscussionMessages(
  articleId: number,
  viewerId: string | null,
  opts: { beforeId?: number | null; focusId?: number | null; limit?: number } = {},
): Promise<DiscussionView> {
  const limit = Math.min(Math.max(opts.limit ?? DISCUSSION_PAGE_SIZE, 1), 50);
  let beforeId = opts.beforeId ?? null;
  if (opts.focusId != null && opts.focusId > 0) {
    const focus = (
      await db
        .select({ id: discussionMessages.id, parentId: discussionMessages.parentId })
        .from(discussionMessages)
        .where(
          and(eq(discussionMessages.id, opts.focusId), eq(discussionMessages.articleId, articleId)),
        )
        .limit(1)
    )[0];
    if (focus) beforeId = (focus.parentId ?? focus.id) + 1;
  }

  const topConditions = [eq(discussionMessages.articleId, articleId), isNull(discussionMessages.parentId)];
  if (beforeId != null) topConditions.push(lt(discussionMessages.id, beforeId));

  const [topRows, totalRows] = await Promise.all([
    db
      .select(messageColumns(viewerId))
      .from(discussionMessages)
      .innerJoin(users, eq(users.id, discussionMessages.userId))
      .where(and(...topConditions))
      .orderBy(desc(discussionMessages.id))
      .limit(limit + 1),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(discussionMessages)
      .where(eq(discussionMessages.articleId, articleId)),
  ]);

  const hasMore = topRows.length > limit;
  const pageRows = hasMore ? topRows.slice(0, limit) : topRows;
  const total = totalRows[0]?.total ?? 0;
  if (pageRows.length === 0) return { messages: [], total, hasMore: false, nextCursor: null };

  const topIds = pageRows.map((r) => r.id);
  const replyRows = await db
    .select(messageColumns(viewerId))
    .from(discussionMessages)
    .innerJoin(users, eq(users.id, discussionMessages.userId))
    .where(inArray(discussionMessages.parentId, topIds))
    .orderBy(discussionMessages.id);

  const byId = new Map<number, DiscussionMessageView>();
  const messages: DiscussionMessageView[] = [];
  for (const r of pageRows) {
    const view = toView(r);
    byId.set(r.id, view);
    messages.push(view);
  }
  for (const r of replyRows) {
    const rootId = r.parentId ?? r.id;
    const root = byId.get(rootId);
    if (root && root.id !== r.id) root.replies.push(toView(r));
  }
  return {
    messages,
    total,
    hasMore,
    nextCursor: pageRows[pageRows.length - 1]?.id ?? null,
  };
}

async function getDiscussionMessage(
  messageId: number,
  viewerId: string | null,
): Promise<DiscussionMessageView | null> {
  const row = (
    await db
      .select(messageColumns(viewerId))
      .from(discussionMessages)
      .innerJoin(users, eq(users.id, discussionMessages.userId))
      .where(eq(discussionMessages.id, messageId))
      .limit(1)
  )[0];
  return row ? toView(row) : null;
}

function countLinks(body: string): number {
  return (body.match(/\b(?:https?:\/\/|www\.)[^\s]+/gi) ?? []).length;
}

export async function createDiscussionMessage(input: {
  articleId: number;
  userId: string;
  body: string;
  parentId: number | null;
}): Promise<DiscussionMessageView> {
  const body = input.body.replace(/\r\n/g, '\n').trim();
  if (!body) throw new Error('Napiš prosím zprávu.');
  if (body.length > DISCUSSION_MAX_LENGTH) {
    throw new Error(`Zpráva může mít nejvýš ${DISCUSSION_MAX_LENGTH} znaků.`);
  }
  if (countLinks(body) > DISCUSSION_MAX_LINKS) {
    throw new Error(`Zpráva může mít nejvýš ${DISCUSSION_MAX_LINKS} odkazy.`);
  }
  const article = (
    await db
      .select({ id: articles.id })
      .from(articles)
      .where(
        and(
          eq(articles.id, input.articleId),
          eq(articles.isDraft, false),
          lte(articles.publishedAt, new Date()),
          or(isNull(articles.issueNumber), lte(articles.issueNumber, currentIssueNumber() ?? 0)),
        ),
      )
      .limit(1)
  )[0];
  if (!article) throw new Error('Článek neexistuje.');

  // Block the same text sent twice in a row within 10 minutes.
  const last = (
    await db
      .select({ body: discussionMessages.body, createdAt: discussionMessages.createdAt })
      .from(discussionMessages)
      .where(eq(discussionMessages.userId, input.userId))
      .orderBy(desc(discussionMessages.id))
      .limit(1)
  )[0];
  if (
    last &&
    last.body.trim().toLowerCase() === body.toLowerCase() &&
    Date.now() - last.createdAt.getTime() < 10 * 60_000
  ) {
    throw new Error('Tuhle zprávu jsi už poslal.');
  }

  let parentId: number | null = null;
  if (input.parentId != null) {
    const parent = (
      await db
        .select({
          id: discussionMessages.id,
          articleId: discussionMessages.articleId,
          parentId: discussionMessages.parentId,
        })
        .from(discussionMessages)
        .where(eq(discussionMessages.id, input.parentId))
        .limit(1)
    )[0];
    if (!parent || parent.articleId !== input.articleId) {
      throw new Error('Zpráva, na kterou odpovídáš, neexistuje.');
    }
    // Threads stay one level deep: a reply to a reply joins the same thread.
    parentId = parent.parentId ?? parent.id;
  }

  const inserted = (
    await db
      .insert(discussionMessages)
      .values({ articleId: input.articleId, userId: input.userId, parentId, body })
      .returning({ id: discussionMessages.id })
  )[0];
  const view = await getDiscussionMessage(inserted.id, input.userId);
  if (!view) throw new Error('Zprávu se nepodařilo uložit.');
  return view;
}

/** Toggle the viewer's like on a message and return the new state and count. */
export async function toggleDiscussionLike(
  messageId: number,
  userId: string,
): Promise<{ liked: boolean; likes: number }> {
  const message = (
    await db
      .select({ id: discussionMessages.id })
      .from(discussionMessages)
      .where(eq(discussionMessages.id, messageId))
      .limit(1)
  )[0];
  if (!message) throw new Error('Zpráva neexistuje.');

  const inserted = await db
    .insert(discussionLikes)
    .values({ messageId, userId })
    .onConflictDoNothing()
    .returning({ id: discussionLikes.id });
  const liked = inserted.length > 0;
  if (!liked) {
    await db
      .delete(discussionLikes)
      .where(and(eq(discussionLikes.messageId, messageId), eq(discussionLikes.userId, userId)));
  }
  const total = (
    await db
      .select({ likes: sql<number>`count(*)::int` })
      .from(discussionLikes)
      .where(eq(discussionLikes.messageId, messageId))
  )[0];
  return { liked, likes: total?.likes ?? 0 };
}

/** Delete a message (and its thread) when it belongs to the actor, or when the actor is staff. */
export async function deleteDiscussionMessage(
  messageId: number,
  actor: { id: string; adminRole: string | null },
): Promise<{ id: number; removed: number; parentId: number | null }> {
  const message = (
    await db
      .select({
        id: discussionMessages.id,
        userId: discussionMessages.userId,
        parentId: discussionMessages.parentId,
      })
      .from(discussionMessages)
      .where(eq(discussionMessages.id, messageId))
      .limit(1)
  )[0];
  if (!message) throw new Error('Zpráva neexistuje.');
  if (message.userId !== actor.id && !actor.adminRole) {
    throw new Error('Můžeš smazat jen vlastní zprávy.');
  }
  let removed = 1;
  if (message.parentId == null) {
    const replies = (
      await db
        .select({ n: sql<number>`count(*)::int` })
        .from(discussionMessages)
        .where(eq(discussionMessages.parentId, message.id))
    )[0];
    removed += replies?.n ?? 0;
  }
  await db.delete(discussionMessages).where(eq(discussionMessages.id, message.id));
  return { id: message.id, removed, parentId: message.parentId };
}

/** Recent messages across all articles for the Redakce moderation tab. */
export async function getAdminDiscussion(limit = 100) {
  const rows = await db
    .select({
      id: discussionMessages.id,
      body: discussionMessages.body,
      createdAt: discussionMessages.createdAt,
      parentId: discussionMessages.parentId,
      author: users.username,
      articleTitle: articles.title,
      articleSlug: articles.slug,
    })
    .from(discussionMessages)
    .innerJoin(users, eq(users.id, discussionMessages.userId))
    .innerJoin(articles, eq(articles.id, discussionMessages.articleId))
    .orderBy(desc(discussionMessages.createdAt), desc(discussionMessages.id))
    .limit(limit);
  return rows.map((r) => ({ ...r, timeLabel: timeLabel(r.createdAt) }));
}

/** Messages written by a user and messages the user likes, for the account page. */
export async function getUserDiscussionActivity(userId: string) {
  const cover = alias(images, 'article_cover');
  const [messages, likes] = await Promise.all([
    db
      .select({
        id: discussionMessages.id,
        body: discussionMessages.body,
        createdAt: discussionMessages.createdAt,
        parentId: discussionMessages.parentId,
        articleSlug: articles.slug,
        articleTitle: articles.title,
        articleSection: articles.sectionKey,
        articleCover: cover.url,
      })
      .from(discussionMessages)
      .innerJoin(articles, eq(articles.id, discussionMessages.articleId))
      .leftJoin(cover, eq(cover.id, articles.coverId))
      .where(eq(discussionMessages.userId, userId))
      .orderBy(desc(discussionMessages.createdAt), desc(discussionMessages.id))
      .limit(50),
    db
      .select({
        id: discussionMessages.id,
        body: discussionMessages.body,
        createdAt: discussionMessages.createdAt,
        author: users.username,
        articleSlug: articles.slug,
        articleTitle: articles.title,
        articleSection: articles.sectionKey,
        articleCover: cover.url,
      })
      .from(discussionLikes)
      .innerJoin(discussionMessages, eq(discussionMessages.id, discussionLikes.messageId))
      .innerJoin(users, eq(users.id, discussionMessages.userId))
      .innerJoin(articles, eq(articles.id, discussionMessages.articleId))
      .leftJoin(cover, eq(cover.id, articles.coverId))
      .where(eq(discussionLikes.userId, userId))
      .orderBy(desc(discussionLikes.createdAt))
      .limit(50),
  ]);
  const excerpt = (body: string) => {
    const flat = body.replace(/\s+/g, ' ').trim();
    return flat.length > 140 ? `${flat.slice(0, 137)}…` : flat;
  };
  return {
    messages: messages.map((m) => ({
      ...m,
      timeLabel: timeLabel(m.createdAt),
      excerpt: excerpt(m.body),
    })),
    likes: likes.map((l) => ({
      ...l,
      timeLabel: timeLabel(l.createdAt),
      excerpt: excerpt(l.body),
    })),
  };
}
