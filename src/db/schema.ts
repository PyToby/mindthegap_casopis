import {
  boolean,
  check,
  date,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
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
  ...timestamps,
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

export const sections = pgTable('sections', {
  id: serial('id').primaryKey(),
  key: varchar('key', { length: 40 }).notNull().unique(),
  name: varchar('name', { length: 120 }).notNull(),
  description: text('description').notNull().default(''),
  isSpecial: boolean('is_special').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const authors = pgTable('authors', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 120 }).notNull().unique(),
  bio: text('bio'),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const issues = pgTable('issues', {
  id: serial('id').primaryKey(),
  date: date('date', { mode: 'string' }).notNull().unique(),
  number: integer('number').notNull().unique(),
  title: varchar('title', { length: 120 }).notNull(),
  lead: text('lead'),
  ...timestamps,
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
  sectionId: integer('section_id')
    .notNull()
    .references(() => sections.id, { onDelete: 'restrict' }),
  authorId: integer('author_id')
    .notNull()
    .references(() => authors.id, { onDelete: 'restrict' }),
  issueId: integer('issue_id').references(() => issues.id, { onDelete: 'set null' }),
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

export const pollTemplates = pgTable('poll_templates', {
  id: serial('id').primaryKey(),
  question: varchar('question', { length: 255 }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const pollTemplateOptions = pgTable(
  'poll_template_options',
  {
    id: serial('id').primaryKey(),
    templateId: integer('template_id')
      .notNull()
      .references(() => pollTemplates.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    text: varchar('text', { length: 120 }).notNull(),
  },
  (t) => [uniqueIndex('uq_poll_template_option_position').on(t.templateId, t.position)],
);

export const polls = pgTable(
  'polls',
  {
    id: serial('id').primaryKey(),
    weekStart: date('week_start', { mode: 'string' }).notNull().unique(),
    title: varchar('title', { length: 255 }).notNull(),
    startAt: timestamp('start_at', { withTimezone: true }).notNull(),
    endAt: timestamp('end_at', { withTimezone: true }).notNull(),
    isAuto: boolean('is_auto').notNull().default(false),
    templateId: integer('template_id').references(() => pollTemplates.id, { onDelete: 'set null' }),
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

export const pages = pgTable('pages', {
  id: serial('id').primaryKey(),
  slug: varchar('slug', { length: 80 }).notNull().unique(),
  title: varchar('title', { length: 180 }).notNull(),
  body: text('body').notNull().default(''),
  isPublished: boolean('is_published').notNull().default(true),
  ...timestamps,
});

export const siteSettings = pgTable('site_settings', {
  key: varchar('key', { length: 80 }).primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
