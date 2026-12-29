# MIND THE GAP

One Astro app (SSR) with Supabase PostgreSQL and Drizzle ORM. It builds with the Node standalone adapter (`@astrojs/node`) or with the Cloudflare Workers adapter (`@astrojs/cloudflare`).

## Stack

- Astro `output: 'server'`
- Node build: adapter `@astrojs/node` in `standalone` mode
- Cloudflare build: adapter `@astrojs/cloudflare` (dynamic Workers)
- TypeScript
- PostgreSQL (Supabase in testing), driver `pg`
- Drizzle ORM, SQL migrations in `drizzle/`
- Uploaded images are compressed with `sharp` (max 1600 px, WebP quality 78) and stored in a public Supabase Storage bucket (default `images`). Without a Supabase key on Node they fall back to `UPLOAD_DIR` and are served from `/uploads/...`

## Connect Supabase

1. Create a project in the Supabase dashboard.
2. Open **Connect** (top bar) and choose **ORMs → Drizzle**, or **Session pooler**.
3. Copy the connection string. It looks like:

   ```
   postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
   ```

   Use the **Session pooler** (port `5432`), not the transaction pooler (port `6543`). Migrations and the long-running Node server work best on session mode. If your machine has IPv6, the direct connection (`db.<project-ref>.supabase.co:5432`) also works.
4. Replace `<password>` with your database password.
5. Create `.env` in the project root:

   ```bash
   cp .env.example .env
   ```

   Then put your connection string in `DATABASE_URL`. For local dev keep `UPLOAD_DIR=./uploads` and `COOKIE_SECURE=false`.
6. Create the tables and import the demo content:

   ```bash
   npm install
   npm run db:migrate
   npm run db:seed
   ```

7. Start the app:

   ```bash
   npm run dev
   ```

The app adds `uselibpqcompat=true` automatically for Supabase hosts, so `sslmode=require` works without downloading the Supabase CA certificate.

The first registered user becomes an admin and can open `/redakce`.

## Environment variables

| Variable | Meaning |
| --- | --- |
| `DATABASE_URL` | Supabase (or any PostgreSQL) connection string |
| `SUPABASE_URL` | Supabase project URL, e.g. `https://<project-ref>.supabase.co`. If omitted, it is derived from `DATABASE_URL` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase secret key (`service_role` JWT or `sb_secret_...`). Needed to upload to Storage. Keep it server-side only |
| `SUPABASE_IMAGE_BUCKET` | Public storage bucket name, default `images` |
| `UPLOAD_DIR` | Local fallback directory for uploaded images, default `./uploads` (Node only) |
| `COOKIE_SECURE` | Set `false` for local HTTP dev; omit or `true` behind HTTPS in production |
| `PORT` / `HOST` | Server listen options (default `4321` / `0.0.0.0`) |
| `DATABASE_POOL_MAX` | Max Postgres pool connections on Node (default `10`) |
| `TRUST_PROXY_HEADER` | Header set by your verified reverse proxy for the client IP. `docker-compose.rosti.yml` defaults to `x-real-ip`: the Rosti proxy overwrites this header with the real client address. Leave empty to ignore all forwarded headers and use the connection address. Do not use `cf-connecting-ip` (the Rosti proxy passes client values through unchanged). |
| `TRUST_PROXY_HOPS` | Number of trusted proxy hops in front of the app when `TRUST_PROXY_HEADER=x-forwarded-for` (default `1`; takes the rightmost entry, which the proxy adds, never the leftmost client-supplied value) |
| `SITE_URL` | Public site address used for links in e-mails, e.g. `https://mindthegapcasopis.cz` (needed by `npm run newsletter:send`; web requests fall back to the request origin). `docker-compose.rosti.yml` defaults it to `https://mindthegapcasopis.cz` |
| `SMTP_HOST` | SMTP server for outgoing e-mail |
| `SMTP_PORT` | SMTP port (default `587`; port `465` uses TLS) |
| `SMTP_USER_SUPPORT` / `SMTP_PASS_SUPPORT` | SMTP login for `support@mindthegapcasopis.cz` (account confirmation, password reset) |
| `SMTP_USER_INFO` / `SMTP_PASS_INFO` | SMTP login for `info@mindthegapcasopis.cz` (newsletter confirmation, weekly newsletter) |
| `WORKER_API` | Cloudflare API token with Workers AI permission. The editor and the daily glossary draft use it (model `@cf/google/gemma-4-26b-a4b-it`) |
| `CLOUDFLARE_ACCOUNT_ID` | Optional Cloudflare account ID for Workers AI. Defaults to the project account |

The app reads variables through `getEnv()` from `astro/env/runtime` (see `src/lib/env.ts`). The adapter sets this getter:

- Node: reads `process.env`, with `.env` loaded by `dotenv`.
- Cloudflare: reads Worker **variables and secrets** from the `cloudflare:workers` env object.

Because of this, values in your local `.env` file or in GitHub/Cloudflare **build** settings are not available at runtime on Cloudflare. Set runtime values on the Worker too.

## Cloudflare Workers

The Worker connects to PostgreSQL through **Cloudflare Hyperdrive**. The binding is in `wrangler.jsonc`:

```jsonc
"hyperdrive": [{ "binding": "HYPERDRIVE", "id": "6f2238dafc1d4dcbb727dbf545bc9df0" }]
```

1. The Hyperdrive config stores the database connection string (this is not in Git). To change it:

   ```bash
   npx wrangler hyperdrive update 6f2238dafc1d4dcbb727dbf545bc9df0 --connection-string="postgresql://..."
   ```

   You can also edit it in the Cloudflare dashboard: **Storage & Databases → Hyperdrive**. Use the Supabase **Session pooler** connection string. Query caching is disabled on this config, because the site must show fresh data right after a write.
2. Build and deploy with the Cloudflare adapter:

   ```bash
   npm run deploy:cf
   ```

   On Cloudflare Workers Builds set the build command to `npm run build:cf` (or set `DEPLOY_TARGET=cloudflare` for the build).
3. `DATABASE_URL` on the Worker is only a fallback if the `HYPERDRIVE` binding is missing. The Hyperdrive binding is used first, so on Cloudflare the `DATABASE_URL` secret is not needed.
4. For local Cloudflare development, put runtime variables in `.dev.vars` (gitignored):

   ```
   DATABASE_URL=postgresql://...
   ```

   For local `wrangler dev` with the Hyperdrive binding, set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` to a connection string.

Limits on Cloudflare Workers:

- **Database:** sockets cannot be shared between requests. `src/db/index.ts` reads the connection string from the `HYPERDRIVE` binding, opens one `pg` Client per request on Cloudflare, and closes it when the response finishes. Hyperdrive pools the connections to PostgreSQL. On Node the app keeps one shared pool.
- **Uploads:** Workers have no writable disk. Image compression uses `sharp`, which needs Node, so `src/lib/uploads.ts` rejects image uploads on Cloudflare. Use the Node build for the admin photo form.
- **Astro sessions:** disabled in `astro.config.mjs` (`session: false`) because login sessions are stored in PostgreSQL, so no Cloudflare KV binding is needed.

## Scripts

- `npm run dev` – dev server on http://localhost:4321
- `npm run build` – Node production build to `dist/`
- `npm run build:cf` – Cloudflare Workers build to `dist/`
- `npm run deploy:cf` – Cloudflare build and `wrangler deploy`
- `npm start` – run the built standalone Node server (`node ./dist/server/entry.mjs`)
- `npm run check` – Astro + TypeScript check
- `npm run db:generate` – generate a migration after a schema change
- `npm run db:migrate` – apply migrations
- `npm run db:seed` – import demo content once (idempotent)
- `npm run term:draft` – generate one AI glossary term as a pending draft (`-- --dry-run` only prints it)

## Routes

Public pages keep the original Czech URLs: `/`, `/rubrika/<cat>`, `/archiv`, `/clanek/<slug>`, `/hledat`, `/slovnicek`, `/pojem/<slug>`, `/anketa`, `/ankety`, `/vydani/<number>`, `/o-nas`, `/kontakt`, `/soukromi`, `/podminky`.
Account: `/prihlasit`, `/registrace`, `/obnova`, `/ucet`.
E-mail links: `/potvrzeni-emailu` (account confirmation, 1 hour), `/obnova-hesla` (new password, 1 hour), `/potvrzeni-odberu` (newsletter confirmation, 24 hours), `/odhlaseni-odberu` (unsubscribe).
Admin panel: `/redakce/<article|author|term|poll|issue>`.

## E-mail

Templates live in `email-templates/` and are rendered by `src/lib/mail.ts` with nodemailer.
Registration does not create the user until the confirmation link is opened. Newsletter signup stores the address as inactive until the confirmation link is opened.

Send the weekly newsletter (articles published in the chosen week, default this week):

```bash
npm run newsletter:send                  # current week
npm run newsletter:send -- 2026-12-07    # chosen week (Monday date)
npm run newsletter:send -- --dry-run     # list recipients only
npm run newsletter:send -- --force       # send again after a successful send
```

Run it every Monday with cron or a scheduler, for example:

```
0 8 * * 1 cd /app && SITE_URL=https://mindthegap.cz npm run newsletter:send
```

Only active subscribers with a confirmed e-mail receive the newsletter. Each e-mail has an unsubscribe link. The command does not send the same issue twice unless you pass `--force`.

## AI glossary draft

Every day at 06:00 Prague time, Workers AI picks one difficult term from economics, technology or AI and saves it as a pending term draft (návrh pojmu) in `/redakce/draft`. An admin can edit it, publish it or delete it. The draft is created by `ai@mindthegapcasopis.cz` and is not published automatically.

The prompt gets the list of all existing terms and term drafts. The code checks the title again (ignoring case, diacritics and punctuation) and asks the model for another term if it is a duplicate. It tries up to 4 times.

- **Cloudflare:** the cron trigger is in `wrangler.jsonc` (`0 4 * * *` and `0 5 * * *` UTC, because 06:00 Prague is 04:00 UTC in summer and 05:00 UTC in winter). `src/worker.ts` runs the job only when the Prague hour is 6. The Worker needs the `WORKER_API` secret.
- **Node / rosti:** the running app starts the job by itself. No cron job on the server is needed. The first request after the server starts starts a timer that checks every 5 minutes. After 06:00 Prague time the job runs once and saves the draft. If the server is not running at 06:00, the first request later that day creates the draft. A database marker keeps it to one draft per day, even after restarts or when an admin deletes the draft. If the AI call fails, the app tries again up to 4 times a day. The container needs `WORKER_API`.

To try it by hand:

```bash
npm run term:draft -- --dry-run   # show the generated term, do not save
npm run term:draft                # save a new pending draft
```

When an editor generates a definition for a highlighted term (button **Definice** in the article editor), the app also saves a pending term draft with the definition, area and a practical example. If the term already exists in the glossary or is already a draft, it does not create another draft.

## Auto definitions in articles

When an article is saved (new draft, draft edit, direct edit or publish), the server goes through the article body. The first plain mention of each term that is already in the glossary gets a definition: `[term]{definition}`. The match also covers common Czech case forms (for example `inflace` matches `inflací`, `inflaci` and `inflacím`). Readers then see the definition on hover or click. Links, existing definitions, images, tables and charts are left as they are. The change is saved into the article body, so editors can edit or remove the added definitions in the article editor.
