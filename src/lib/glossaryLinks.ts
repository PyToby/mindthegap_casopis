import { lte } from 'drizzle-orm';
import { db } from '../db';
import { terms } from '../db/schema';
import { pragueToday } from './dates';
import { normalizeTermTitle } from './termDraft';

export type GlossaryEntry = { title: string; lead: string };

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeDef(value: string): string {
  return value
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}');
}

const LINK_RE = /^\[((?:\\.|[^\]\\])*)\]\(([^()\s]+)\)/;
const DEF_RE = /^\[((?:\\.|[^\]\\])*)\]\{((?:\\.|[^\\}])*)\}/;

/**
 * Wrap the first plain mention of each glossary term in `[term]{definition}`.
 * Existing links and existing definitions are kept as they are.
 */
export function addGlossaryDefinitions(body: string, entries: GlossaryEntry[]): string {
  const usable = entries
    .map((e) => ({
      title: String(e.title || '').replace(/\s+/g, ' ').trim(),
      lead: String(e.lead || '').replace(/\s+/g, ' ').trim(),
    }))
    .filter((e) => e.title && e.lead && Array.from(e.title).length >= 2);
  if (!usable.length) return body;

  usable.sort((a, b) => b.title.length - a.title.length);
  const byLower = new Map(usable.map((e) => [e.title.toLowerCase(), e]));
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${usable.map((e) => escapeRegex(e.title)).join('|')})(?![\\p{L}\\p{N}])`,
    'giu',
  );

  const defined = new Set<string>();
  const existing = /\[((?:\\.|[^\]\\])*)\]\{(?:\\.|[^\\}])*\}/g;
  let m: RegExpExecArray | null;
  while ((m = existing.exec(body))) {
    const key = normalizeTermTitle(m[1].replace(/\\(.)/g, '$1'));
    if (key) defined.add(key);
  }

  const replacePlain = (text: string): string =>
    text.replace(pattern, (match) => {
      const entry = byLower.get(match.toLowerCase());
      if (!entry) return match;
      const key = normalizeTermTitle(entry.title);
      if (!key || defined.has(key)) return match;
      defined.add(key);
      return `[${match}]{${escapeDef(entry.lead)}}`;
    });

  const processLine = (line: string): string => {
    let result = '';
    let plain = '';
    const flush = () => {
      if (plain) {
        result += replacePlain(plain);
        plain = '';
      }
    };
    let i = 0;
    while (i < line.length) {
      const c = line[i];
      if (c === '\\' && i + 1 < line.length) {
        flush();
        result += line[i] + line[i + 1];
        i += 2;
        continue;
      }
      if (c === '[') {
        const rest = line.slice(i);
        const link = LINK_RE.exec(rest);
        if (link) {
          flush();
          result += link[0];
          i += link[0].length;
          continue;
        }
        const def = DEF_RE.exec(rest);
        if (def) {
          flush();
          result += def[0];
          i += def[0].length;
          continue;
        }
      }
      plain += c;
      i++;
    }
    flush();
    return result;
  };

  return body
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (/^(?:tabulka|graf|obr[áa]zek)\s*:/i.test(trimmed)) return line;
      if (trimmed.startsWith('|')) return line;
      return processLine(line);
    })
    .join('\n');
}

/** Load published glossary terms and add definition markup to the article body. */
export async function applyGlossaryDefinitions(body: string): Promise<string> {
  if (!body.trim()) return body;
  const rows = await db
    .select({ title: terms.title, lead: terms.lead })
    .from(terms)
    .where(lte(terms.publishedOn, pragueToday()));
  if (!rows.length) return body;
  return addGlossaryDefinitions(body, rows);
}
