import { and, eq, ne } from 'drizzle-orm';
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

const WORD_RE = /[\p{L}\p{N}]+/gu;
const STEM_SUFFIXES = [
  'iho',
  'imu',
  'imi',
  'eho',
  'emu',
  'ych',
  'ich',
  'ach',
  'ech',
  'emi',
  'ami',
  'ymi',
  'ovi',
  'em',
  'im',
  'um',
  'am',
  'ou',
  'mi',
  'u',
  'y',
  'i',
  'e',
  'a',
  'o',
];

/** Lowercase a Czech word and remove diacritics (for safer comparisons). */
export function normalizeCzechWord(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Rough Czech stem: strip a common case ending, unify final k/c and h/z, and remove a fleeting e.
 * Used both for glossary terms and for words in article text, so inflace matches inflací, inflaci, inflacím…
 */
export function czechWordStem(value: string): string {
  let w = normalizeCzechWord(value).replace(/[^a-z0-9]/g, '');
  if (w.length >= 4) {
    for (const suffix of STEM_SUFFIXES) {
      if (w.length - suffix.length >= 3 && w.endsWith(suffix)) {
        w = w.slice(0, -suffix.length);
        break;
      }
    }
  }
  if (w.length >= 4) {
    const last = w[w.length - 1];
    const mid = w[w.length - 2];
    const prev = w[w.length - 3];
    if (mid === 'e' && /[bcdfghjklmnpqrstvwxz]/.test(prev) && /[bcdfghjklmnpqrstvwxz]/.test(last)) {
      w = w.slice(0, -2) + last;
    }
  }
  if (w.length >= 3) {
    if (w.endsWith('c')) w = w.slice(0, -1) + 'k';
    else if (w.endsWith('z')) w = w.slice(0, -1) + 'h';
  }
  return w;
}

/** Split a phrase into word tokens (letters and numbers). */
export function splitTermWords(value: string): string[] {
  return String(value || '').match(WORD_RE) ?? [];
}

/** True when a glossary word and a text word are the same word or a common Czech case form. */
export function czechWordMatches(termWord: string, textWord: string): boolean {
  const a = normalizeCzechWord(termWord);
  const b = normalizeCzechWord(textWord);
  if (!a || !b) return false;
  if (a === b) return true;
  const stem = czechWordStem(termWord);
  return stem.length >= 3 && stem === czechWordStem(textWord);
}

/** True when two term titles match word by word, including common Czech case forms. */
export function czechTermMatches(a: string, b: string): boolean {
  const ta = splitTermWords(a);
  const tb = splitTermWords(b);
  if (!ta.length || ta.length !== tb.length) return false;
  return ta.every((word, index) => czechWordMatches(word, tb[index]));
}

function isKnownTitle(title: string, excluded: Set<string>, titles: string[]): boolean {
  const key = normalizeTermTitle(title);
  if (!key || excluded.has(key)) return true;
  return titles.some((existing) => czechTermMatches(existing, title));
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

export type ExistingTermDefinition = {
  title: string;
  area: string;
  lead: string;
  example: string;
  source: 'term' | 'draft';
};

/** Find a glossary term or pending term draft with the same title (ignoring case, diacritics and punctuation). */
export async function findExistingTermDefinition(title: string): Promise<ExistingTermDefinition | null> {
  const key = normalizeTermTitle(title);
  if (!key) return null;
  const [termRows, draftRows] = await Promise.all([
    db
      .select({ title: terms.title, area: terms.area, lead: terms.lead, example: terms.example })
      .from(terms),
    db
      .select({ payload: adminDrafts.payload })
      .from(adminDrafts)
      .where(and(eq(adminDrafts.kind, 'term'), ne(adminDrafts.status, 'rejected'))),
  ]);
  for (const row of termRows) {
    if (czechTermMatches(row.title, title) && cleanText(row.lead, 4000)) {
      return {
        title: row.title,
        area: row.area,
        lead: row.lead,
        example: row.example,
        source: 'term',
      };
    }
  }
  for (const row of draftRows) {
    const payload = (row.payload ?? {}) as Record<string, unknown>;
    const draftTitle = typeof payload.title === 'string' ? payload.title : '';
    const lead = cleanText(payload.lead, 4000);
    if (czechTermMatches(draftTitle, title) && lead) {
      return {
        title: draftTitle,
        area: cleanText(payload.area, 80),
        lead,
        example: cleanText(payload.example, 2000),
        source: 'draft',
      };
    }
  }
  return null;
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
  const { excluded, titles } = await loadExistingTitles();
  if (!key || isKnownTitle(title, excluded, titles)) return { id: null, created: false };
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
    if (isKnownTitle(candidate.title, excluded, titles)) {
      excluded.add(key);
      titles.push(candidate.title);
      continue;
    }
    if (opts.dryRun) return { id: null, ...candidate };
    const id = await insertAiTermDraft(candidate);
    return { id, ...candidate };
  }
  throw new Error('Nepodařilo se vygenerovat nový pojem. Zkus to znovu později.');
}
