function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeUrl(url: string): string {
  const t = url.trim();
  if (/^https?:\/\//i.test(t) || /^mailto:/i.test(t)) return t;
  if (t.startsWith('/') || t.startsWith('#')) return t;
  return '';
}

type InlineToken = {
  html?: string;
  char?: '*' | '_';
  count?: number;
  orig?: number;
  canOpen?: boolean;
  canClose?: boolean;
};

const WS = /\s/;
const WORD = /[^\s\p{P}\p{S}]/u;

function isWs(ch: string | undefined): boolean {
  return ch === undefined || WS.test(ch);
}

function isWord(ch: string | undefined): boolean {
  return ch !== undefined && WORD.test(ch);
}

function tokenHtml(t: InlineToken): string {
  if (typeof t.html === 'string') return t.html;
  return escapeHtml((t.char ?? '').repeat(t.count ?? 0));
}

/**
 * Turn inline formatting syntax into safe HTML.
 * Supports **bold**, *italic* (or _italic_), __underline__, [label](url),
 * backslash escapes, and nested formatting produced by the Redakce editor.
 */
function parseInline(raw: string): string {
  const tokens: InlineToken[] = [];
  let text = '';
  const flush = () => {
    if (text) {
      tokens.push({ html: escapeHtml(text) });
      text = '';
    }
  };

  let i = 0;
  while (i < raw.length) {
    const c = raw[i];
    if (c === '\\' && i + 1 < raw.length) {
      text += raw[i + 1];
      i += 2;
      continue;
    }
    if (c === '[') {
      const m = /^\[((?:\\.|[^\]\\])*)\]\(([^()\s]+)\)/.exec(raw.slice(i));
      if (m) {
        const href = safeUrl(m[2]);
        if (href) {
          flush();
          const external = /^https?:\/\//i.test(href);
          const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
          tokens.push({ html: `<a href="${escapeHtml(href)}"${attrs}>${parseInline(m[1])}</a>` });
          i += m[0].length;
          continue;
        }
      }
      text += c;
      i++;
      continue;
    }
    if (c === '*' || c === '_') {
      let j = i;
      while (j < raw.length && raw[j] === c) j++;
      const run = j - i;
      const prev = i > 0 ? raw[i - 1] : undefined;
      const next = j < raw.length ? raw[j] : undefined;
      // A delimiter must touch the text it formats, but it may sit next to punctuation
      // or letters (the editor escapes literal * and _ and writes real markup).
      let canOpen = !isWs(next);
      let canClose = !isWs(prev);
      if (c === '_' && run === 1 && isWord(prev) && isWord(next)) {
        // Keep snake_case and words_with_underscores literal; double underscores mark underline.
        canOpen = false;
        canClose = false;
      }
      flush();
      tokens.push({ char: c, count: run, orig: run, canOpen, canClose });
      i = j;
      continue;
    }
    text += c;
    i++;
  }
  flush();

  // Resolve emphasis delimiters from the inside out.
  let ci = 0;
  while (ci < tokens.length) {
    const closer = tokens[ci];
    if (!closer.char || !closer.canClose || (closer.count ?? 0) === 0) {
      ci++;
      continue;
    }
    let found = -1;
    for (let oi = ci - 1; oi >= 0; oi--) {
      const op = tokens[oi];
      if (!op.char || op.char !== closer.char || !op.canOpen || (op.count ?? 0) === 0) continue;
              found = oi;
        break;
    }
    if (found < 0) {
      ci++;
      continue;
    }
    const op = tokens[found];
    const use = (op.count ?? 0) >= 2 && (closer.count ?? 0) >= 2 ? 2 : 1;
    const tag = use === 2 ? (op.char === '_' ? 'u' : 'strong') : 'em';
    let inner = '';
    for (let k = found + 1; k < ci; k++) inner += tokenHtml(tokens[k]);
    const wrapped: InlineToken = { html: `<${tag}>${inner}</${tag}>` };
    op.count = (op.count ?? 0) - use;
    closer.count = (closer.count ?? 0) - use;
    const replacement: InlineToken[] = [];
    if ((op.count ?? 0) > 0) replacement.push(op);
    replacement.push(wrapped);
    const closerLeft = (closer.count ?? 0) > 0;
    if (closerLeft) replacement.push(closer);
    tokens.splice(found, ci - found + 1, ...replacement);
    ci = found + replacement.length - (closerLeft ? 1 : 0);
  }

  return tokens.map(tokenHtml).join('');
}

export function renderInline(src: string): string {
  return parseInline(src);
}
