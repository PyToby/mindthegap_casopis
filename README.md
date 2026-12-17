# MIND THE GAP

One Astro app (SSR, Node standalone adapter) with Supabase PostgreSQL and Drizzle ORM.

## Stack

- Astro `output: 'server'`, adapter `@astrojs/node` in `standalone` mode
- TypeScript
- PostgreSQL (Supabase in testing), driver `pg`
- Drizzle ORM, SQL migrations in `drizzle/`
- Uploaded images are saved to the directory in `UPLOAD_DIR` and served from `/uploads/...`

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
| `UPLOAD_DIR` | Directory for uploaded images, default `./uploads`; use a persistent volume in production |
| `COOKIE_SECURE` | Set `false` for local HTTP dev; omit or `true` behind HTTPS in production |
| `PORT` / `HOST` | Server listen options (default `4321` / `0.0.0.0`) |
| `DATABASE_POOL_MAX` | Max Postgres pool connections (default `10`) |

## Scripts

- `npm run dev` – dev server on http://localhost:4321
- `npm run build` – production build to `dist/`
- `npm start` – run the built standalone server (`node ./dist/server/entry.mjs`)
- `npm run check` – Astro + TypeScript check
- `npm run db:generate` – generate a migration after a schema change
- `npm run db:migrate` – apply migrations
- `npm run db:seed` – import demo content once (idempotent)

## Routes

Public pages keep the original Czech URLs: `/`, `/rubrika/<cat>`, `/archiv`, `/clanek/<slug>`, `/hledat`, `/slovnicek`, `/pojem/<slug>`, `/anketa`, `/ankety`, `/vydani/<number>`, `/o-nas`, `/kontakt`, `/soukromi`, `/podminky`.
Account: `/prihlasit`, `/registrace`, `/obnova`, `/ucet`.
Admin panel: `/redakce/<article|author|term|poll|issue>`.
