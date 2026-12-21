import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { db, closeDb } from './index';
import {
  adminGrants,
  articleBlocks,
  articleSources,
  articles,
  authors,
  images,
  sources,
  terms,
} from './schema';
import { pragueLocalToDate, monday, midnight, isoDay, DAY_MS, pragueToday } from '../lib/dates';
import { uploadDir } from '../lib/uploads';

type RawArticle = {
  id: string;
  cat: string;
  date: string;
  title: string;
  lead: string;
  refs?: number[];
  pic?: string;
  body: string[];
  author?: string;
  demo?: boolean;
  draft?: boolean;
  source?: string;
};

type Content = {
  first: string;
  markURL: string;
  covers: Record<string, string>;
  photos: Record<string, [string, string, string]>;
  qBank: string[][];
  sections: Record<string, [string, string]>;
  sources: [string, string][];
  terms: { id: string; title: string; area: string; lead: string; example: string; date: string }[];
  baseArticles: RawArticle[];
  coverDescriptions: Record<string, string>;
};

function dataUriToFile(uri: string): { ext: string; bytes: Buffer } {
  const m = uri.match(/^data:([^;]+);base64,(.*)$/s);
  if (!m) throw new Error('Unsupported data URI');
  const mime = m[1];
  const ext = mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : mime === 'image/svg+xml' ? '.svg' : '.jpg';
  return { ext, bytes: Buffer.from(m[2], 'base64') };
}

async function main() {
  const contentPath = path.join(process.cwd(), 'seed-data', 'content.json');
  const content: Content = JSON.parse(await readFile(contentPath, 'utf-8'));

  const UPLOAD_DIR = uploadDir();
  await mkdir(UPLOAD_DIR, { recursive: true });

  const existingArticle = await db.select({ id: articles.id }).from(articles).limit(1);
  if (existingArticle.length > 0) {
    console.log('Seed already applied. Skipping.');
    await closeDb();
    return;
  }

  // 1. Images: save mark + covers to the uploads volume, keep remote photos as URLs.
  const markFile = dataUriToFile(content.markURL);
  const markName = `seed-mark${markFile.ext}`;
  await writeFile(path.join(UPLOAD_DIR, markName), markFile.bytes);


  const imageIdByKey = new Map<string, number>();
  for (const [key, uri] of Object.entries(content.covers)) {
    const file = dataUriToFile(uri);
    const name = `seed-cover-${key}${file.ext}`;
    await writeFile(path.join(UPLOAD_DIR, name), file.bytes);
    const desc = content.coverDescriptions[key]
      ? `Ilustrační snímek vytvořený pomocí AI · ${content.coverDescriptions[key]}`
      : '';
    const [row] = await db
      .insert(images)
      .values({ key: `cover-${key}`, kind: 'cover', url: `/uploads/${name}`, alt: desc })
      .returning({ id: images.id });
    imageIdByKey.set(`cover-${key}`, row.id);
  }
  for (const [key, photo] of Object.entries(content.photos)) {
    const [row] = await db
      .insert(images)
      .values({
        key: `photo-${key}`,
        kind: 'photo',
        url: photo[0],
        alt: photo[1],
        creditUrl: photo[2] ?? null,
        creditLabel: photo[1],
      })
      .returning({ id: images.id });
    imageIdByKey.set(`photo-${key}`, row.id);
  }

  // 3. Sources
  const sourceIds: number[] = [];
  for (const [title, url] of content.sources) {
    const [row] = await db.insert(sources).values({ title, url }).returning({ id: sources.id });
    sourceIds.push(row.id);
  }

  // 4. Authors
  const authorNames = [...new Set(content.baseArticles.map((a) => a.author || 'Redakce'))];
  const authorIdByName = new Map<string, number>();
  for (const name of authorNames) {
    const [row] = await db.insert(authors).values({ name }).returning({ id: authors.id });
    authorIdByName.set(name, row.id);
  }

  // 4b. Weekly issues are derived in code from the start date.
  const issueStartDay = content.first || '2026-11-30';
  const startMs = midnight(issueStartDay);
  const endMs = midnight(monday(pragueToday()));
  const issueCount = Math.max(1, 1 + Math.round((endMs - startMs) / (7 * DAY_MS)));
  const issueNumberByDate = new Map<string, number>();
  for (let i = 0; i < issueCount; i++) {
    issueNumberByDate.set(isoDay(startMs + i * 7 * DAY_MS), i + 1);
  }

  // 5. Articles + blocks + source links
  for (const a of content.baseArticles) {
    const coverName = Object.hasOwn(content.coverDescriptions, a.id)
      ? a.id
      : ['firma', 'cesko', 'rozhovor'].includes(a.cat)
        ? 'kancelare'
        : 'noviny';
    const coverId = imageIdByKey.get(`cover-${coverName}`) ?? null;
    const photoId = a.pic ? (imageIdByKey.get(`photo-${a.pic}`) ?? null) : null;

    const [row] = await db
      .insert(articles)
      .values({
        slug: a.id,
        title: a.title,
        lead: a.lead,
        sectionKey: a.cat,
        authorId: authorIdByName.get(a.author || 'Redakce')!,
        issueNumber: issueNumberByDate.get(monday(a.date.slice(0, 10))) ?? null,
        publishedAt: pragueLocalToDate(a.date),
        isDraft: !!a.draft,
        isDemo: a.demo ?? true,
        coverId,
        photoId,
        sourceNote: a.source ?? null,
      })
      .returning({ id: articles.id });

    let position = 0;
    const blocks: { kind: string; text: string; data?: unknown }[] = [];
    a.body.forEach((raw, idx) => {
      const s = raw.trim();
      if (!s) return;
      if (s.startsWith('!')) {
        blocks.push({ kind: 'quote', text: s.slice(1) });
      } else if (s.startsWith('## ')) {
        blocks.push({ kind: 'heading', text: s.slice(3) });
      } else if (a.demo && s.length < 72 && idx > 0 && !s.endsWith('.')) {
        blocks.push({ kind: 'heading', text: s });
      } else {
        blocks.push({ kind: 'paragraph', text: s });
      }
      if (a.id === 'ebitda' && idx === 4) {
        blocks.push({
          kind: 'table',
          text: '',
          data: {
            caption: 'Modelový rok pekárny',
            rows: [
              ['Tržby', '1 000 000 Kč'],
              ['Provozní náklady bez odpisů', '800 000 Kč'],
              ['EBITDA', '200 000 Kč'],
              ['Provozní zisk po odpisech', '120 000 Kč'],
            ],
          },
        });
      }
    });

    if (blocks.length > 0) {
      await db.insert(articleBlocks).values(
        blocks.map((b) => ({
          articleId: row.id,
          position: position++,
          kind: b.kind,
          text: b.text,
          data: b.data ?? null,
        })),
      );
    }

    if (a.refs && a.refs.length > 0) {
      const unique = [...new Set(a.refs)].filter((i) => sourceIds[i]);
      if (unique.length > 0) {
        await db.insert(articleSources).values(
          unique.map((idx, pos) => ({
            articleId: row.id,
            sourceId: sourceIds[idx],
            position: pos,
          })),
        );
      }
    }
  }

  // 6. Glossary terms
  for (const t of content.terms) {
    await db.insert(terms).values({
      slug: t.id,
      title: t.title,
      area: t.area,
      lead: t.lead,
      example: t.example,
      publishedOn: t.date,
      isDemo: true,
    });
  }

  // 10. Main admins by e-mail (tier 2)
  for (const email of ['toby.radkovsky@gmail.com', 'ucet1.random@gmail.com']) {
    await db
      .insert(adminGrants)
      .values({ email, role: 'admin' })
      .onConflictDoUpdate({ target: adminGrants.email, set: { role: 'admin', updatedAt: new Date() } });
  }

  console.log(
    `Seed done: ${content.baseArticles.length} articles, ${issueCount} issues, ${content.terms.length} terms. ` +
      `Current week starts ${monday(new Date().toISOString().slice(0, 10))}.`,
  );
  await closeDb();
}

main().catch(async (err) => {
  console.error(err);
  await closeDb();
  process.exit(1);
});
