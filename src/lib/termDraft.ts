import { eq } from 'drizzle-orm';
import { db } from '../db';
import { adminDrafts, terms } from '../db/schema';
import { aiChat, type AiMessage } from './ai';
import { PRAGUE_TZ, pragueToday } from './dates';

/** Local Prague hour when the daily term draft is created (Cloudflare cron runs in UTC). */
export const TERM_DRAFT_HOUR = 6;
export const AI_DRAFT_EMAIL = 'ai@mindthegapcasopis.cz';

const MAX_ATTEMPTS = 4;
export const ALLOWED_AREAS = ['Ekonomika', 'Trhy', 'Firmy', 'Technologie', 'Umělá inteligence'] as const;

export type TermDraft = {
  id: number | null;
  title: string;
  area: string;
  lead: string;
  example: string;
};

export type AiTermDraftInput = {
  title: string;
  area?: string;
  lead: string;
  example?: string;
};

/** Prague wall-clock hour (0-23) for a UTC timestamp in milliseconds. */
export function pragueHour(ms: number): number {
  const hour = new Intl.DateTimeFormat('en-GB', {
    timeZone: PRAGUE_TZ,
    hour: '2-digit',
    hourCycle: 'h23',
  })
    .format(new Date(ms))
    .replace(/[^0-9]/g, '');
  return Number(hour);
}

/** Compare titles without case, diacritics, punctuation or extra spaces. */
export function normalizeTermTitle(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizeArea(value: string): string {
  const n = normalizeTermTitle(value);
  for (const area of ALLOWED_AREAS) {
    if (normalizeTermTitle(area) === n) return area;
  }
  if (/\b(ai|umel\w*|gpt|llm|model\w*|neuron\w*|strojov\w*|robot\w*)\b/.test(n)) return 'Umělá inteligence';
  if (/(technolog|software|hardware|chip|cip|kvant|data|kyber|internet)/.test(n)) return 'Technologie';
  if (/(trh|trhy|invest|akci|financ|krypto|mena|dluhopis|burza)/.test(n)) return 'Trhy';
  if (/(firm|podnik|manage|byznys|obchod|vyrob)/.test(n)) return 'Firmy';
  return 'Ekonomika';
}

export function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

export function parseJsonObject(raw: string): Record<string, unknown> | null {
  let text = String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  text = text.slice(start, end + 1);
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

async function loadExistingTitles(): Promise<{ excluded: Set<string>; titles: string[] }> {
  const [termRows, draftRows] = await Promise.all([
    db.select({ title: terms.title }).from(terms),
    db.select({ payload: adminDrafts.payload }).from(adminDrafts).where(eq(adminDrafts.kind, 'term')),
  ]);
  const excluded = new Set<string>();
  const titles: string[] = [];
  const add = (title: string) => {
    const clean = title.replace(/\s+/g, ' ').trim();
    const key = normalizeTermTitle(clean);
    if (!clean || !key || excluded.has(key)) return;
    excluded.add(key);
    titles.push(clean);
  };
  for (const row of termRows) add(row.title);
  for (const row of draftRows) {
    const payload = (row.payload ?? {}) as { title?: unknown };
    if (typeof payload.title === 'string') add(payload.title);
  }
  return { excluded, titles };
}

async function insertAiTermDraft(input: {
  title: string;
  area: string;
  lead: string;
  example: string;
}): Promise<number> {
  const payload = {
    editSlug: '',
    title: input.title,
    date: pragueToday(),
    area: input.area,
    lead: input.lead,
    example: input.example,
  };
  const [created] = await db
    .insert(adminDrafts)
    .values({
      kind: 'term',
      payload,
      status: 'pending',
      createdById: null,
      createdByEmail: AI_DRAFT_EMAIL,
    })
    .returning({ id: adminDrafts.id });
  return created.id;
}

/**
 * Save a term generated from the editor as a pending draft (návrh pojmu).
 * If a term with the same title already exists or is already a draft, it does nothing.
 */
export async function saveAiTermDraft(
  input: AiTermDraftInput,
  opts: { dryRun?: boolean } = {},
): Promise<{ id: number | null; created: boolean }> {
  const title = cleanText(input.title, 160);
  const lead = cleanText(input.lead, 2000);
  const example = cleanText(input.example ?? '', 2000);
  const area = normalizeArea(input.area ?? '');
  if (!title || !lead) throw new Error('Pojem musí mít název a vysvětlení.');
  const key = normalizeTermTitle(title);
  const { excluded } = await loadExistingTitles();
  if (!key || excluded.has(key)) return { id: null, created: false };
  if (opts.dryRun) return { id: null, created: true };
  const id = await insertAiTermDraft({ title, area, lead, example });
  return { id, created: true };
}

function parseDraftResponse(
  raw: string,
): { title: string; area: string; lead: string; example: string } | null {
  const obj = parseJsonObject(raw);
  if (!obj) return null;
  const title = cleanText(obj.title ?? obj.term ?? obj.pojem, 80);
  const lead = cleanText(obj.lead ?? obj.definition ?? obj.definice, 400);
  const example = cleanText(obj.example ?? obj.priklad ?? obj.příklad, 400);
  const area = normalizeArea(cleanText(obj.area ?? obj.oblast, 60));
  if (!title || !lead || !example) return null;
  return { title, area, lead, example };
}

function buildMessages(existingTitles: string[], today: string): AiMessage[] {
  const list = existingTitles.slice(0, 250).join(', ');
  return [
    {
      role: 'system',
      content:
        'Jsi redaktor českého ekonomického týdeníku MIND THE GAP. Připravuješ nové pojmy do slovníčku pro běžné čtenáře. ' +
        'Vybíráš obtížné, ale užitečné odborné pojmy z ekonomiky, technologií a zejména umělé inteligence. ' +
        'Vysvětluješ je česky, jasně, konkrétně a bez zbytečného žargonu.',
    },
    {
      role: 'user',
      content:
        `Dnešní datum: ${today}.\n` +
        'Vyber jeden nový obtížný pojem, který ještě není v tomto seznamu existujících pojmů:\n' +
        `${list || '(seznam je zatím prázdný)'}\n\n` +
        'Pojem musí být jiný než všechny v seznamu. Střídej oblasti: ekonomika, trhy, firmy, technologie a umělá inteligence. ' +
        'Vyhni se příliš obecným slovům a vyber pojem, který se hodí do seriózního ekonomického týdeníku.\n\n' +
        'Vrať jen jeden JSON objekt bez markdownu a bez dalšího textu, přesně v tomto tvaru:\n' +
        '{"title":"název pojmu (1 až 3 slova, max. 60 znaků)",' +
        `"area":"jedna z hodnot: ${ALLOWED_AREAS.join(', ')}",` +
        '"lead":"výstižná definice v češtině, 1 až 2 věty, max. 260 znaků",' +
        '"example":"konkrétní praktický příklad z praxe v češtině, 1 věta, max. 240 znaků"}',
    },
  ];
}

/**
 * Ask Workers AI for one new glossary term and save it as a pending draft (návrh).
 * Existing terms and term drafts are excluded so the same term is not created again.
 */
export async function generateTermDraft(opts: { dryRun?: boolean } = {}): Promise<TermDraft> {
  const { excluded, titles } = await loadExistingTitles();
  const today = pragueToday();
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const raw = await aiChat(buildMessages(titles, today), { maxTokens: 700, temperature: 0.85 });
    const candidate = parseDraftResponse(raw);
    if (!candidate) continue;
    const key = normalizeTermTitle(candidate.title);
    if (!key) continue;
    if (excluded.has(key)) {
      titles.push(candidate.title);
      continue;
    }
    if (opts.dryRun) return { id: null, ...candidate };
    const id = await insertAiTermDraft(candidate);
    return { id, ...candidate };
  }
  throw new Error('Nepodařilo se vygenerovat nový pojem. Zkus to znovu později.');
}
