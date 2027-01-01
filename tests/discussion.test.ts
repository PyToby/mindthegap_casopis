import 'dotenv/config';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { after, before, test } from 'node:test';
import pg from 'pg';

const PORT = 4399;
const BASE = `http://127.0.0.1:${PORT}`;

let server: ChildProcess | null = null;
let db: pg.Client;
let articleId = 0;
let createdAuthorId = 0;
let slug = '';
const emails: string[] = [];
const userIds: string[] = [];

class Session {
  cookie = '';

  async request(path: string, opts: RequestInit = {}): Promise<Response> {
    const headers = new Headers(opts.headers);
    if (this.cookie) headers.set('cookie', this.cookie);
    const res = await fetch(BASE + path, { ...opts, headers, redirect: 'manual' });
    const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const c of cookies) {
      const m = c.match(/^mtg_session=([^;]+)/);
      if (m) this.cookie = `mtg_session=${m[1]}`;
    }
    return res;
  }

  async postForm(path: string, fields: Record<string, string>, json = false): Promise<Response> {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    return this.request(path, {
      method: 'POST',
      body: fd,
      headers: json ? { 'x-requested-with': 'fetch' } : {},
    });
  }

  async postJson(path: string, fields: Record<string, string>) {
    const res = await this.postForm(path, fields, true);
    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    return { res, data };
  }
}

async function registerUser(username: string) {
  const session = new Session();
  const email = `disc-test-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
  emails.push(email);
  const password = 'TestPass123';
  const { hashPassword } = await import('../src/lib/auth');
  const passwordHash = await hashPassword(password);
  const row = (
    await db.query(
      'insert into users (email, username, password_hash) values ($1, $2, $3) returning id',
      [email, username, passwordHash],
    )
  ).rows[0];
  assert.ok(row, 'test user should exist');
  userIds.push(row.id);
  const res = await session.postForm('/api/auth/login', { email, pass: password });
  assert.equal(res.status, 302, 'login should redirect');
  return { session, email, id: row.id as string };
}

async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(BASE + '/');
      if (res.status < 500) return;
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Test server did not start');
}

before(async () => {
  db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const authorId =
    (await db.query('select id from authors order by id limit 1')).rows[0]?.id ??
    (
      await db.query(
        "insert into authors (name) values ('Testovací autor') returning id",
      )
    ).rows[0].id;
  createdAuthorId = (await db.query("select id from authors where name = 'Testovací autor' limit 1")).rows[0]?.id ?? 0;
  if (authorId !== createdAuthorId) createdAuthorId = 0;
  slug = `disc-test-${Date.now()}`;
  const article = (
    await db.query(
      `insert into articles (slug, title, lead, section_key, author_id, published_at, is_draft, is_demo)
       values ($1, 'Testovací článek diskuze', 'Perex', 'firma', $2, now() - interval '1 hour', false, false)
       returning id`,
      [slug, authorId],
    )
  ).rows[0];
  articleId = article.id;
  server = spawn(process.execPath, ['dist/server/entry.mjs'], {
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
    stdio: 'ignore',
  });
  await waitForServer();
});

after(async () => {
  try {
    if (articleId) await db.query('delete from articles where id = $1', [articleId]);
    if (createdAuthorId) await db.query('delete from authors where id = $1', [createdAuthorId]);
    if (userIds.length) await db.query('delete from users where id = any($1::uuid[])', [userIds]);
    if (emails.length) {
      await db.query('delete from newsletter_subscribers where email = any($1::text[])', [emails]);
    }
    for (const id of userIds) {
      await db.query('delete from rate_limits where "key" like $1', [`%${id}%`]);
    }
  } catch {
    // cleanup is best-effort
  }
  if (server) server.kill();
  await db.end();
});

let userA: Awaited<ReturnType<typeof registerUser>>;
let firstId = 0;
let replyId = 0;

test('guest can read the discussion but cannot write', async () => {
  const guest = new Session();
  const page = await guest.request(`/clanek/${slug}`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /Diskuse k článku/);
  assert.match(html, /data-dc-empty/);
  assert.match(html, /fonts\/inter-latin\.woff2/);
  assert.doesNotMatch(html, /fonts\.googleapis\.com/);
  assert.doesNotMatch(html, /data-dc-form/);
  assert.doesNotMatch(html, /data-dc-reply/);
  assert.doesNotMatch(html, /data-dc-delete/);

  const post = await guest.postJson('/api/discussion/post', {
    articleId: String(articleId),
    body: 'Zpráva od hosta',
  });
  assert.equal(post.res.status, 401);
  const like = await guest.postJson('/api/discussion/like', { messageId: '1' });
  assert.equal(like.res.status, 401);
  const del = await guest.postJson('/api/discussion/delete', { messageId: '1' });
  assert.equal(del.res.status, 401);
});

test('signed-in user sends a message, replies, replies to a reply, likes and unlikes', async () => {
  userA = await registerUser('Test A');

  const post = await userA.session.postJson('/api/discussion/post', {
    articleId: String(articleId),
    body: 'První zpráva',
  });
  assert.equal(post.res.status, 200);
  assert.equal(post.data.ok, true);
  assert.equal(post.data.message.authorName, 'Test A');
  firstId = post.data.message.id;

  const reply = await userA.session.postJson('/api/discussion/post', {
    articleId: String(articleId),
    body: 'Odpověď',
    parentId: String(firstId),
  });
  assert.equal(reply.res.status, 200);
  replyId = reply.data.message.id;

  const nested = await userA.session.postJson('/api/discussion/post', {
    articleId: String(articleId),
    body: 'Odpověď na odpověď',
    parentId: String(replyId),
  });
  assert.equal(nested.res.status, 200);
  const row = await db.query('select parent_id from discussion_messages where id = $1', [
    nested.data.message.id,
  ]);
  assert.equal(row.rows[0].parent_id, firstId, 'reply to reply joins the same thread');

  const page = await userA.session.request(`/clanek/${slug}`);
  const html = await page.text();
  assert.match(html, /První zpráva/);
  assert.match(html, /Odpověď na odpověď/);
  assert.match(html, /data-dc-form/);
  assert.match(html, /data-dc-share/);
  assert.match(html, new RegExp(`id="zprava-${firstId}"`));

  const like = await userA.session.postJson('/api/discussion/like', { messageId: String(firstId) });
  assert.equal(like.res.status, 200);
  assert.deepEqual([like.data.liked, like.data.likes], [true, 1]);
  const unlike = await userA.session.postJson('/api/discussion/like', { messageId: String(firstId) });
  assert.deepEqual([unlike.data.liked, unlike.data.likes], [false, 0]);
  const likeReply = await userA.session.postJson('/api/discussion/like', { messageId: String(replyId) });
  assert.deepEqual([likeReply.data.liked, likeReply.data.likes], [true, 1]);
});

test('message validation and anti-spam checks work', async () => {
  const empty = await userA.session.postJson('/api/discussion/post', {
    articleId: String(articleId),
    body: '   ',
  });
  assert.equal(empty.res.status, 400);

  const tooLong = await userA.session.postJson('/api/discussion/post', {
    articleId: String(articleId),
    body: 'a'.repeat(2001),
  });
  assert.equal(tooLong.res.status, 400);
  assert.match(String(tooLong.data.error), /2000/);

  const tooManyLinks = await userA.session.postJson('/api/discussion/post', {
    articleId: String(articleId),
    body: 'https://a.example https://b.example https://c.example https://d.example',
  });
  assert.equal(tooManyLinks.res.status, 400);
  assert.match(String(tooManyLinks.data.error), /odkazy/);

  const linksOk = await userA.session.postJson('/api/discussion/post', {
    articleId: String(articleId),
    body: 'https://a.example https://b.example https://c.example',
  });
  assert.equal(linksOk.res.status, 200);

  const same = await userA.session.postJson('/api/discussion/post', {
    articleId: String(articleId),
    body: 'Stejná zpráva',
  });
  assert.equal(same.res.status, 200);
  const duplicate = await userA.session.postJson('/api/discussion/post', {
    articleId: String(articleId),
    body: 'Stejná zpráva',
  });
  assert.equal(duplicate.res.status, 400);
  assert.match(String(duplicate.data.error), /už poslal/);
});

test('pagination, deep links and durable rate limit work', async () => {
  const userB = await registerUser('Test B');
  for (let i = 1; i <= 10; i++) {
    const res = await userB.session.postJson('/api/discussion/post', {
      articleId: String(articleId),
      body: `Zpráva číslo ${i}`,
    });
    assert.equal(res.res.status, 200, `post ${i} should pass`);
  }
  const limited = await userB.session.postJson('/api/discussion/post', {
    articleId: String(articleId),
    body: 'Zpráva číslo 11',
  });
  assert.equal(limited.res.status, 429);
  const rateRow = await db.query(
    "select count from rate_limits where \"key\" like $1",
    [`%${userB.id}%`],
  );
  assert.ok(rateRow.rows.length > 0, 'rate limit is stored in the database');

  const p1 = await fetch(`${BASE}/api/discussion/list?articleId=${articleId}`);
  assert.equal(p1.status, 200);
  const page1 = (await p1.json()) as any;
  assert.equal(page1.ok, true);
  assert.equal(page1.messages.length, 8);
  assert.equal(page1.hasMore, true);
  assert.ok(page1.nextCursor > 0);
  const ids = page1.messages.map((m: any) => m.id);
  assert.deepEqual(ids, [...ids].sort((a: number, b: number) => b - a), 'newest first');

  const p2 = await fetch(
    `${BASE}/api/discussion/list?articleId=${articleId}&before=${page1.nextCursor}`,
  );
  const page2 = (await p2.json()) as any;
  assert.equal(page2.ok, true);
  assert.ok(page2.messages.length > 0);
  for (const m of page2.messages) assert.ok(m.id < page1.nextCursor);
  assert.notEqual(page2.hasMore, undefined);

  const oldest = (
    await db.query(
      'select id from discussion_messages where article_id = $1 and parent_id is null order by id asc limit 1',
      [articleId],
    )
  ).rows[0].id;
  const deep = await (new Session()).request(`/clanek/${slug}?zprava=${oldest}`);
  const deepHtml = await deep.text();
  assert.match(deepHtml, new RegExp(`id="zprava-${oldest}"`));

  const bad = await fetch(`${BASE}/api/discussion/list?articleId=abc`);
  assert.equal(bad.status, 400);
});

test('own delete, admin delete, moderation tab and account activity work', async () => {
  const accountBefore = await userA.session.request('/ucet');
  const accountHtml = await accountBefore.text();
  assert.match(accountHtml, /Moje diskuse/);
  assert.match(accountHtml, /Zprávy, které se mi líbí/);
  assert.match(accountHtml, new RegExp(`zprava=${replyId}`));

  const ownDelete = await userA.session.postJson('/api/discussion/delete', {
    messageId: String(firstId),
  });
  assert.equal(ownDelete.res.status, 200);
  assert.equal(ownDelete.data.removed, 3, 'message plus two replies');

  const afterDelete = await (new Session()).request(`/clanek/${slug}`);
  const afterHtml = await afterDelete.text();
  assert.doesNotMatch(afterHtml, /První zpráva/);
  assert.doesNotMatch(afterHtml, /Odpověď na odpověď/);

  const userB = await registerUser('Test C');
  const sameRow = (
    await db.query(
      'select id from discussion_messages where article_id = $1 and body = $2 limit 1',
      [articleId, 'Stejná zpráva'],
    )
  ).rows[0];
  const notMine = await userB.session.postJson('/api/discussion/delete', {
    messageId: String(sameRow.id),
  });
  assert.equal(notMine.res.status, 400);

  const staffPageBefore = await userA.session.request('/redakce/discussion');
  const staffHtmlBefore = await staffPageBefore.text();
  assert.match(staffHtmlBefore, /Vstup je vyhrazený/);

  await db.query("update users set admin_role = 'admin', is_admin = true where id = $1", [
    userB.id,
  ]);
  const modPage = await userB.session.request('/redakce/discussion');
  const modHtml = await modPage.text();
  assert.match(modHtml, /Posledních 100 zpráv/);
  assert.match(modHtml, /Stejná zpráva/);

  const adminDelete = await userB.session.postForm('/api/admin/discussion/delete', {
    messageId: String(sameRow.id),
  });
  assert.equal(adminDelete.status, 302);
  assert.match(adminDelete.headers.get('location') ?? '', /\/redakce\/discussion\?saved=/);
  const gone = await db.query('select id from discussion_messages where id = $1', [sameRow.id]);
  assert.equal(gone.rows.length, 0);

  const missing = await userA.session.postJson('/api/discussion/delete', { messageId: '99999999' });
  assert.equal(missing.res.status, 400);
});
