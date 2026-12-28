import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  username: varchar('username', { length: 45 }).notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  recoveryCodeHash: varchar('recovery_code_hash', { length: 255 }),
  isAdmin: boolean('is_admin').notNull().default(false),
  adminRole: varchar('admin_role', { length: 20 }),
  ...timestamps,
});

export const adminGrants = pgTable('admin_grants', {
  id: serial('id').primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  role: varchar('role', { length: 20 }).notNull(),
  grantedById: uuid('granted_by_id').references(() => users.id, { onDelete: 'set null' }),
  ...timestamps,
});

export const adminDrafts = pgTable('admin_drafts', {
  id: serial('id').primaryKey(),
  kind: varchar('kind', { length: 20 }).notNull(),
  payload: jsonb('payload').notNull(),
  status: varchar('status', { length: 20 }).notNull().default('pending'),
  createdById: uuid('created_by_id').references(() => users.id, { onDelete: 'set null' }),
  createdByEmail: varchar('created_by_email', { length: 255 }).notNull().default(''),
  reviewedById: uuid('reviewed_by_id').references(() => users.id, { onDelete: 'set null' }),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  ...timestamps,
});

export const sessions = pgTable('sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  token: text('token').notNull().unique(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const newsletterSubscribers = pgTable('newsletter_subscribers', {
  id: serial('id').primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  isActive: boolean('is_active').notNull().default(true),
  unsubscribeToken: varchar('unsubscribe_token', { length: 64 }).unique(),
  ...timestamps,
});

/** One-time tokens sent by e-mail (account confirmation, password reset, newsletter confirmation). */
export const emailTokens = pgTable('email_tokens', {
  id: serial('id').primaryKey(),
  kind: varchar('kind', { length: 30 }).notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
  payload: jsonb('payload'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Weekly issues that the newsletter job has already sent. */
export const newsletterSends = pgTable('newsletter_sends', {
  issueNumber: integer('issue_number').primaryKey(),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
});

export const images = pgTable('images', {
  id: serial('id').primaryKey(),
  key: varchar('key', { length: 60 }).unique(),
  kind: varchar('kind', { length: 20 }).notNull().default('photo'),
  url: text('url'),
  alt: text('alt').notNull().default(''),
  creditUrl: text('credit_url'),
  creditLabel: varchar('credit_label', { length: 255 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const authors = pgTable('authors', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 120 }).notNull().unique(),
  bio: text('bio'),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'set null' })
    .unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const sources = pgTable('sources', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 255 }).notNull(),
  url: varchar('url', { length: 1000 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const articles = pgTable('articles', {
  id: serial('id').primaryKey(),
  slug: varchar('slug', { length: 140 }).notNull().unique(),
  title: varchar('title', { length: 180 }).notNull(),
  lead: text('lead').notNull(),
  sectionKey: varchar('section_key', { length: 40 }).notNull(),
  authorId: integer('author_id')
    .notNull()
    .references(() => authors.id, { onDelete: 'restrict' }),
  issueNumber: integer('issue_number'),
  publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
  isDraft: boolean('is_draft').notNull().default(false),
  isDemo: boolean('is_demo').notNull().default(false),
  coverId: integer('cover_id').references(() => images.id, { onDelete: 'set null' }),
  photoId: integer('photo_id').references(() => images.id, { onDelete: 'set null' }),
  sourceNote: text('source_note'),
  ...timestamps,
});

export const articleBlocks = pgTable(
  'article_blocks',
  {
    id: serial('id').primaryKey(),
    articleId: integer('article_id')
      .notNull()
      .references(() => articles.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    kind: varchar('kind', { length: 20 }).notNull().default('paragraph'),
    text: text('text').notNull().default(''),
    data: jsonb('data'),
  },
  (t) => [uniqueIndex('uq_article_block_position').on(t.articleId, t.position)],
);

export const articleSources = pgTable(
  'article_sources',
  {
    id: serial('id').primaryKey(),
    articleId: integer('article_id')
      .notNull()
      .references(() => articles.id, { onDelete: 'cascade' }),
    sourceId: integer('source_id')
      .notNull()
      .references(() => sources.id, { onDelete: 'cascade' }),
    position: integer('position').notNull().default(0),
  },
  (t) => [uniqueIndex('uq_article_source').on(t.articleId, t.sourceId)],
);

export const discussionMessages = pgTable(
  'discussion_messages',
  {
    id: serial('id').primaryKey(),
    articleId: integer('article_id')
      .notNull()
      .references(() => articles.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    parentId: integer('parent_id').references((): AnyPgColumn => discussionMessages.id, {
      onDelete: 'cascade',
    }),
    body: text('body').notNull(),
    ...timestamps,
  },
  (t) => [
    index('idx_discussion_message_article').on(t.articleId, t.createdAt),
    index('idx_discussion_message_parent').on(t.parentId),
  ],
);

export const discussionLikes = pgTable(
  'discussion_likes',
  {
    id: serial('id').primaryKey(),
    messageId: integer('message_id')
      .notNull()
      .references(() => discussionMessages.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('uq_discussion_like').on(t.messageId, t.userId)],
);

export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull().default(0),
  resetAt: timestamp('reset_at', { withTimezone: true }).notNull(),
});

export const terms = pgTable('terms', {
  id: serial('id').primaryKey(),
  slug: varchar('slug', { length: 40 }).notNull().unique(),
  title: varchar('title', { length: 160 }).notNull(),
  area: varchar('area', { length: 80 }).notNull(),
  lead: text('lead').notNull(),
  example: text('example').notNull(),
  publishedOn: date('published_on', { mode: 'string' }).notNull(),
  isDemo: boolean('is_demo').notNull().default(false),
  ...timestamps,
});

export const polls = pgTable(
  'polls',
  {
    id: serial('id').primaryKey(),
    weekStart: date('week_start', { mode: 'string' }).notNull().unique(),
    title: varchar('title', { length: 255 }).notNull(),
    startAt: timestamp('start_at', { withTimezone: true }).notNull(),
    endAt: timestamp('end_at', { withTimezone: true }).notNull(),
    isAuto: boolean('is_auto').notNull().default(false),
    createdById: uuid('created_by_id').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps,
  },
  (t) => [check('ck_poll_dates', sql`${t.endAt} > ${t.startAt}`)],
);

export const pollOptions = pgTable(
  'poll_options',
  {
    id: serial('id').primaryKey(),
    pollId: integer('poll_id')
      .notNull()
      .references(() => polls.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    text: varchar('text', { length: 120 }).notNull(),
  },
  (t) => [uniqueIndex('uq_poll_option_position').on(t.pollId, t.position)],
);

export const pollVotes = pgTable(
  'poll_votes',
  {
    id: serial('id').primaryKey(),
    pollId: integer('poll_id')
      .notNull()
      .references(() => polls.id, { onDelete: 'cascade' }),
    optionId: integer('option_id')
      .notNull()
      .references(() => pollOptions.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('uq_poll_vote_one_per_user').on(t.pollId, t.userId)],
);

