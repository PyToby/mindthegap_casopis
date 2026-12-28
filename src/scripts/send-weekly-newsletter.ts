import { eq } from 'drizzle-orm';
import { closeDb, db } from '../db';
import { newsletterSends } from '../db/schema';
import { monday, pragueToday } from '../lib/dates';
import { env } from '../lib/env';
import { sendWeeklyNewsletterEmail } from '../lib/mail';
import { activeSubscribers, buildWeeklyIssue } from '../lib/newsletter';

/**
 * Send the weekly newsletter to every active subscriber.
 *
 *   npm run newsletter:send                 current week
 *   npm run newsletter:send -- 2026-12-07   a chosen week (Monday date)
 *   npm run newsletter:send -- --dry-run    only list recipients
 *   npm run newsletter:send -- --force      send again even if this issue was sent
 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const dryRun = args.includes('--dry-run');
  const weekArg = args.find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a));
  const siteUrl = (env('SITE_URL') ?? '').trim().replace(/\/+$/, '');
  if (!siteUrl) {
    throw new Error('Chybí SITE_URL. Nastav veřejnou adresu webu, například https://mindthegap.cz.');
  }
  const week = monday(weekArg ?? pragueToday());
  const issue = await buildWeeklyIssue(week, siteUrl);
  if (!issue) {
    console.log(`Týden ${week} nemá vydání ani žádné publikované články. Nic se neposílá.`);
    return;
  }
  const already = (
    await db
      .select()
      .from(newsletterSends)
      .where(eq(newsletterSends.issueNumber, issue.number))
      .limit(1)
  )[0];
  if (already && !force) {
    console.log(
      `Číslo ${issue.number} už bylo odeslané (${already.sentAt.toISOString()}). Pro opakované odeslání použij --force.`,
    );
    return;
  }
  const subscribers = await activeSubscribers();
  console.log(
    `Číslo ${issue.number} (${week}): ${issue.data.feature.title} + ${issue.data.articles.length} dalších článků, ${subscribers.length} odběratelů.`,
  );
  if (dryRun) {
    for (const s of subscribers) console.log(`  ${s.email}`);
    return;
  }
  let sent = 0;
  const failed: string[] = [];
  for (const s of subscribers) {
    const unsubscribeUrl = `${siteUrl}/odhlaseni-odberu?token=${encodeURIComponent(s.unsubscribeToken)}`;
    try {
      await sendWeeklyNewsletterEmail(s.email, { ...issue.data, siteUrl, unsubscribeUrl });
      sent++;
    } catch (err) {
      failed.push(s.email);
      console.error(`Chyba pro ${s.email}:`, err instanceof Error ? err.message : err);
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  if (failed.length === 0) {
    await db
      .insert(newsletterSends)
      .values({ issueNumber: issue.number })
      .onConflictDoUpdate({
        target: newsletterSends.issueNumber,
        set: { sentAt: new Date() },
      });
  }
  console.log(`Odesláno: ${sent}, chyba: ${failed.length}.`);
  if (failed.length > 0) {
    throw new Error(`Některé e-maily se nepodařilo odeslat: ${failed.join(', ')}`);
  }
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => closeDb().catch(() => {}));
