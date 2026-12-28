import nodemailer, { type Transporter } from 'nodemailer';
import confirmEmailTpl from '../../email-templates/confirm-email.html?raw';
import confirmNewsletterTpl from '../../email-templates/confirm-newsletter.html?raw';
import resetPasswordTpl from '../../email-templates/reset-password.html?raw';
import weeklyNewsletterTpl from '../../email-templates/weekly-newsletter.html?raw';
import { env } from './env';

export type MailSender = 'support' | 'info';

const FROM: Record<MailSender, string> = {
  support: 'MIND THE GAP <support@mindthegapcasopis.cz>',
  info: 'MIND THE GAP <info@mindthegapcasopis.cz>',
};

const CREDENTIALS: Record<MailSender, { user: string; pass: string }> = {
  support: { user: 'SMTP_USER_SUPPORT', pass: 'SMTP_PASS_SUPPORT' },
  info: { user: 'SMTP_USER_INFO', pass: 'SMTP_PASS_INFO' },
};

const globalForMail = globalThis as unknown as {
  __mtgMailers?: Partial<Record<MailSender, Transporter>>;
};
const mailers = (globalForMail.__mtgMailers ??= {});

function getTransporter(sender: MailSender): Transporter {
  const cached = mailers[sender];
  if (cached) return cached;
  const host = env('SMTP_HOST')?.trim();
  const port = Number(env('SMTP_PORT') ?? '587') || 587;
  const names = CREDENTIALS[sender];
  const user = env(names.user)?.trim();
  const pass = env(names.pass);
  if (!host || !user || !pass) {
    throw new Error('Odesílání e-mailů není nastavené. Chybí údaje SMTP.');
  }
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
  mailers[sender] = transport;
  return transport;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Replace {{token}} placeholders with HTML-escaped values. Unknown tokens stay as they are. */
export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/g, (match, key: string) =>
    key in vars ? escapeHtml(vars[key]) : match,
  );
}

type SendOptions = {
  to: string;
  subject: string;
  html: string;
  headers?: Record<string, string>;
};

export async function sendMail(sender: MailSender, opts: SendOptions): Promise<void> {
  // Some SMTP servers reject a sender address that the logged-in mailbox does not own.
  // The envelope sender is the SMTP login; the visible From header stays the public address.
  const envelopeFrom = env(CREDENTIALS[sender].user)?.trim();
  await getTransporter(sender).sendMail({
    from: FROM[sender],
    envelope: envelopeFrom ? { from: envelopeFrom, to: opts.to } : undefined,
    to: opts.to,
    subject: opts.subject,
    html: opts.html,
    headers: opts.headers,
  });
}

export async function sendConfirmEmail(opts: {
  to: string;
  name: string;
  confirmUrl: string;
  siteUrl: string;
}): Promise<void> {
  const html = renderTemplate(confirmEmailTpl, {
    name: opts.name,
    confirm_url: opts.confirmUrl,
    site_url: opts.siteUrl,
  });
  await sendMail('support', {
    to: opts.to,
    subject: 'Potvrď svůj e-mail | MIND THE GAP',
    html,
  });
}

export async function sendResetPasswordEmail(opts: {
  to: string;
  name: string;
  resetUrl: string;
  siteUrl: string;
}): Promise<void> {
  const html = renderTemplate(resetPasswordTpl, {
    name: opts.name,
    reset_url: opts.resetUrl,
    site_url: opts.siteUrl,
  });
  await sendMail('support', {
    to: opts.to,
    subject: 'Obnova hesla | MIND THE GAP',
    html,
  });
}

export async function sendConfirmNewsletterEmail(opts: {
  to: string;
  confirmUrl: string;
  siteUrl: string;
}): Promise<void> {
  const html = renderTemplate(confirmNewsletterTpl, {
    confirm_url: opts.confirmUrl,
    site_url: opts.siteUrl,
  });
  await sendMail('info', {
    to: opts.to,
    subject: 'Potvrď odběr newsletteru | MIND THE GAP',
    html,
  });
}

export type NewsletterArticle = {
  category: string;
  title: string;
  annotation: string;
  author: string;
  readTime: string;
  url: string;
  imageUrl?: string;
  imageAlt?: string;
};

export type WeeklyNewsletterData = {
  issueNumber: number;
  issueDate: string;
  issueUrl: string;
  feature: NewsletterArticle;
  articles: NewsletterArticle[];
  siteUrl: string;
  unsubscribeUrl: string;
};

const COMMENT_1 = '<!-- ČLÁNEK 1';
const COMMENT_2 = '<!-- ČLÁNEK 2';
const COMMENT_ISSUE = '<!-- Odkaz na celé vydání';

const PHOTO_BOX = /<table role="presentation" width="180"[\s\S]*?<\/table>/;

function articleVars(prefix: string, a: NewsletterArticle): Record<string, string> {
  return {
    [`${prefix}_category`]: a.category,
    [`${prefix}_title`]: a.title,
    [`${prefix}_annotation`]: a.annotation,
    [`${prefix}_author`]: a.author,
    [`${prefix}_read_time`]: a.readTime,
    [`${prefix}_url`]: a.url,
  };
}

function renderPhotoArticle(block: string, a: NewsletterArticle): string {
  let row = block;
  if (a.imageUrl) {
    const img = `<img src="${escapeHtml(a.imageUrl)}" width="180" height="118" alt="${escapeHtml(a.imageAlt ?? '')}" style="display:block;width:180px;height:118px;object-fit:cover;border:2px solid #111111;background-color:#E9ECFF;">`;
    row = row.replace(PHOTO_BOX, img);
  }
  return renderTemplate(row, articleVars('article_1', a));
}

/** Fill the weekly newsletter template: one feature, one article with photo, then text rows. */
export function renderWeeklyNewsletter(data: WeeklyNewsletterData): string {
  const start1 = weeklyNewsletterTpl.indexOf(COMMENT_1);
  const start2 = weeklyNewsletterTpl.indexOf(COMMENT_2);
  const startIssue = weeklyNewsletterTpl.indexOf(COMMENT_ISSUE);
  if (start1 < 0 || start2 < 0 || startIssue < 0) {
    throw new Error('Šablona newsletteru nemá očekávané značky.');
  }
  const issueNumber = String(data.issueNumber).padStart(3, '0');
  const head = weeklyNewsletterTpl.slice(0, start1);
  const photoBlock = weeklyNewsletterTpl.slice(start1, start2);
  const textBlock = weeklyNewsletterTpl.slice(start2, startIssue);
  const tail = weeklyNewsletterTpl.slice(startIssue);

  const feature = data.feature;
  let html = renderTemplate(head, {
    issue_number: issueNumber,
    issue_date: data.issueDate,
    issue_url: data.issueUrl,
    site_url: data.siteUrl,
    unsubscribe_url: data.unsubscribeUrl,
    feature_category: feature.category,
    feature_title: feature.title,
    feature_annotation: feature.annotation,
    feature_author: feature.author,
    feature_read_time: feature.readTime,
    feature_url: feature.url,
  });

  const [first, ...others] = data.articles;
  if (first) html += renderPhotoArticle(photoBlock, first);
  for (const a of others) {
    html += renderTemplate(textBlock, articleVars('article_2', a));
  }
  html += renderTemplate(tail, {
    issue_number: issueNumber,
    issue_url: data.issueUrl,
    site_url: data.siteUrl,
    unsubscribe_url: data.unsubscribeUrl,
  });
  return html;
}

export async function sendWeeklyNewsletterEmail(
  to: string,
  data: WeeklyNewsletterData,
): Promise<void> {
  const html = renderWeeklyNewsletter(data);
  await sendMail('info', {
    to,
    subject: `MIND THE GAP – číslo ${String(data.issueNumber).padStart(3, '0')}`,
    html,
    headers: {
      'List-Unsubscribe': `<${data.unsubscribeUrl}>`,
    },
  });
}
