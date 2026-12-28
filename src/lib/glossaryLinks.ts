import { lte } from 'drizzle-orm';
import { db } from '../db';
import { terms } from '../db/schema';
import { pragueToday } from './dates';
import { czechTermMatches, czechWordMatches, czechWordStem, normalizeTermTitle, splitTermWords } from './termDraft';

export type GlossaryEntry = { title: string; lead: string };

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
const WORD_RE = /[\p{L}\p{N}]+/gu;
const WORD_SEP_RE = /^[\s\u00a0-]+$/;

type PreparedEntry = GlossaryEntry & {
  key: string;
  words: string[];
  firstStem: string;
};

/** True when a term title is already used by a definition in the article body. */
function matchesDefinedTitle(title: string, defined: string[]): boolean {
  const key = normalizeTermTitle(title);
  if (!key) return true;
  return defined.some((existing) => normalizeTermTitle(existing) === key || czechTermMatches(existing, title));
}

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

  const prepared: PreparedEntry[] = usable
    .map((e) => {
      const words = splitTermWords(e.title);
      return {
        ...e,
        key: normalizeTermTitle(e.title),
        words,
        firstStem: words.length ? czechWordStem(words[0]) : '',
      };
    })
    .filter((e) => e.words.length > 0 && e.firstStem)
    .sort((a, b) => b.words.length - a.words.length || b.title.length - a.title.length);
  if (!prepared.length) return body;

  const byFirst = new Map<string, PreparedEntry[]>();
  for (const entry of prepared) {
    const list = byFirst.get(entry.firstStem);
    if (list) list.push(entry);
    else byFirst.set(entry.firstStem, [entry]);
  }

  const defined: string[] = [];
  const existing = /\[((?:\\.|[^\]\\])*)\]\{(?:\\.|[^\\}])*\}/g;
  let m: RegExpExecArray | null;
  while ((m = existing.exec(body))) {
    if (normalizeTermTitle(m[1].replace(/\\(.)/g, '$1'))) {
      defined.push(m[1].replace(/\\(.)/g, '$1'));
    }
  }

  const replacePlain = (text: string): string => {
    if (!text) return text;
    const tokens: { raw: string; start: number; end: number; stem: string }[] = [];
    const wordRe = new RegExp(WORD_RE.source, WORD_RE.flags);
    let word: RegExpExecArray | null;
    while ((word = wordRe.exec(text))) {
      tokens.push({
        raw: word[0],
        start: word.index,
        end: word.index + word[0].length,
        stem: czechWordStem(word[0]),
      });
    }
    if (!tokens.length) return text;

    let result = '';
    let last = 0;
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const candidates = byFirst.get(token.stem);
      if (!candidates) continue;
      let matched: PreparedEntry | null = null;
      for (const entry of candidates) {
        if (matchesDefinedTitle(entry.title, defined)) continue;
        if (i + entry.words.length > tokens.length) continue;
        let ok = true;
        for (let j = 0; j < entry.words.length; j++) {
          const next = tokens[i + j];
          if (!czechWordMatches(entry.words[j], next.raw)) {
            ok = false;
            break;
          }
          if (j > 0) {
            const sep = text.slice(tokens[i + j - 1].end, next.start);
            if (!WORD_SEP_RE.test(sep)) {
              ok = false;
              break;
            }
          }
        }
        if (ok) {
          matched = entry;
          break;
        }
      }
      if (!matched) continue;
      const endToken = tokens[i + matched.words.length - 1];
      const matchText = text.slice(token.start, endToken.end);
      result += text.slice(last, token.start) + `[${matchText}]{${escapeDef(matched.lead)}}`;
      last = endToken.end;
      defined.push(matched.title);
      i += matched.words.length - 1;
    }
    return result + text.slice(last);
  };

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
