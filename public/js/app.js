const $ = (s) => document.querySelector(s);
const mq = window.matchMedia('(max-width:880px)');

function syncThemeLabel() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const b = $('[data-theme-toggle]');
  if (!b) return;
  b.setAttribute('aria-pressed', String(dark));
  b.setAttribute('aria-label', dark ? 'Přepnout světlý režim' : 'Přepnout tmavý režim');
  b.title = b.getAttribute('aria-label');
}
function applyTheme(t, save) {
  document.documentElement.dataset.theme = t;
  if (save) {
    try {
      localStorage.setItem('mtg-theme', t);
    } catch {}
  }
  syncThemeLabel();
}
applyTheme(
  document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'),
  false,
);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
  let stored = null;
  try {
    stored = localStorage.getItem('mtg-theme');
  } catch {}
  if (!stored) applyTheme(e.matches ? 'dark' : 'light', false);
});

function closePop() {
  const p = $('#nl-pop');
  if (!p || p.hidden) return;
  p.hidden = true;
  try {
    sessionStorage.setItem('mtg-nl-dismissed', '1');
  } catch {}
}
function openPop() {
  const p = $('#nl-pop');
  if (!p) return;
  p.hidden = false;
  p.querySelector('input[type=email]')?.focus();
}
const pop = $('#nl-pop');
if (pop) {
  setTimeout(() => {
    if (location.pathname.startsWith('/redakce')) return;
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem('mtg-nl-dismissed') === '1';
    } catch {}
    if (dismissed) return;
    pop.hidden = false;
    pop.querySelector('input[type=email]')?.focus();
  }, 10000);
}

function drop(v) {
  const d = $('.drop');
  if (!d) return;
  d.classList.toggle('open', v);
  d.querySelector('button')?.setAttribute('aria-expanded', String(v));
}
function menu(v) {
  const n = $('nav');
  if (!n) return;
  n.classList.toggle('expanded', v);
  $('.hamb')?.setAttribute('aria-expanded', String(v));
}
function place() {
  for (const id of ['Gloss', 'Poll']) {
    const target = $(mq.matches ? '#mobile' + id : '#desk' + id) || $('#desk' + id);
    const el = $(id === 'Gloss' ? '[data-glossary]' : '[data-poll]');
    if (target && el && !target.contains(el)) target.replaceChildren(el);
  }
}
mq.addEventListener('change', place);

const TOAST_MS = 5000;
const toastEl = $('[data-toast]');
const toastText = $('[data-toast-text]');
const toastLabel = $('[data-toast-label]');
const toastBar = $('[data-toast-timer]');
let toastAnim = null;
let toastHideTimer = null;
let toastHover = false;
let toastFocus = false;

function stopToastBar() {
  if (toastHideTimer) clearTimeout(toastHideTimer);
  toastHideTimer = null;
  if (toastAnim) {
    toastAnim.onfinish = null;
    toastAnim.cancel();
  }
  toastAnim = null;
}

function syncToastBar() {
  if (!toastAnim) return;
  if (toastHover || toastFocus || document.hidden) toastAnim.pause();
  else toastAnim.play();
}

function hideToast() {
  stopToastBar();
  toastHover = false;
  toastFocus = false;
  if (!toastEl) return;
  toastEl.classList.remove('is-open');
  const token = String(performance.now());
  toastEl.dataset.token = token;
  setTimeout(() => {
    if (toastEl.classList.contains('is-open') || toastEl.dataset.token !== token) return;
    toastEl.dataset.kind = '';
    if (toastLabel) toastLabel.textContent = '';
    if (toastText) toastText.textContent = '';
  }, 220);
}

function notify(s, kind = 'success') {
  if (!toastEl) return;
  if (!s) {
    hideToast();
    return;
  }
  const isError = kind === 'error';
  if (toastText) toastText.textContent = s;
  else toastEl.textContent = s;
  if (toastLabel) toastLabel.textContent = isError ? 'Chyba' : 'Hotovo';
  toastEl.dataset.kind = isError ? 'error' : 'success';
  toastEl.dataset.token = '';
  toastEl.classList.add('is-open');
  toastEl.scrollTop = 0;
  stopToastBar();
  toastHover = false;
  toastFocus = false;
  if (toastBar && typeof toastBar.animate === 'function') {
    toastAnim = toastBar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], {
      duration: TOAST_MS,
      easing: 'linear',
      fill: 'forwards',
    });
    toastAnim.onfinish = () => hideToast();
    syncToastBar();
  } else {
    toastHideTimer = setTimeout(hideToast, TOAST_MS);
  }
}

if (toastEl) {
  const syncPause = () => syncToastBar();
  toastEl.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    toastHover = true;
    syncPause();
  });
  toastEl.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return;
    toastHover = false;
    syncPause();
  });
  toastEl.addEventListener('focusin', () => {
    toastFocus = true;
    syncPause();
  });
  toastEl.addEventListener('focusout', (e) => {
    if (toastEl.contains(e.relatedTarget)) return;
    toastFocus = false;
    syncPause();
  });
  document.addEventListener('visibilitychange', syncPause);
  $('[data-toast-close]')?.addEventListener('click', hideToast);
}

async function copy() {
  try {
    await navigator.clipboard.writeText(location.href);
    notify('Odkaz zkopírován.');
  } catch {
    prompt('Zkopíruj odkaz', location.href);
  }
}

function progress() {
  const bar = $('.progress');
  if (!bar) return;
  const end = $('.sources')?.getBoundingClientRect().bottom + window.scrollY || document.body.scrollHeight;
  bar.style.width = Math.max(0, Math.min(100, (100 * window.scrollY) / Math.max(1, end - window.innerHeight))) + '%';
}
window.addEventListener('scroll', progress, { passive: true });

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if ($('#nl-pop') && !$('#nl-pop').hidden) {
    closePop();
  } else if ($('.drop.open')) {
    drop(false);
    $('.drop button')?.focus();
  } else if ($('nav.expanded')) {
    menu(false);
    $('.hamb')?.focus();
  }
});

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-do]');
  const action = el?.dataset.do;
  if (!e.target.closest('.drop') || e.target.closest('a')) drop(false);
  if (e.target.closest('a') && $('nav.expanded')) menu(false);
  if (e.target.id === 'nl-pop') closePop();
  if (!action) return;
  if (action === 'nl-close') closePop();
  if (action === 'nl-open') openPop();
  if (action === 'theme') applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true);
  if (action === 'menu') menu(!$('nav.expanded'));
  if (action === 'dropdown') {
    drop(!$('.drop.open') || (e.detail > 0 && matchMedia('(hover:hover)').matches && !mq.matches));
  }
  if (action === 'reset') {
    document.querySelectorAll('.filter input[type=date]').forEach((i) => (i.value = ''));
    document.querySelector('.filter')?.closest('form')?.submit();
  }
  if (action === 'copy') await copy();
  if (action === 'share') {
    if (navigator.share && location.protocol !== 'file:') {
      try {
        await navigator.share({ title: document.title, url: location.href });
      } catch (err) {
        if (err.name !== 'AbortError') notify(err.message, 'error');
      }
    } else await copy();
  }
});

document.addEventListener('submit', async (e) => {
  const form = e.target;
  if (!(form instanceof HTMLFormElement) || form.action.indexOf('/api/newsletter') === -1) return;
  e.preventDefault();
  try {
    const res = await fetch(form.action, {
      method: 'POST',
      body: new FormData(form),
      headers: { 'x-requested-with': 'fetch' },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      notify(data.error || 'Odběr se nepodařilo uložit.', 'error');
      return;
    }
    closePop();
    form.reset();
    notify('Zájem o odběr uložen. Rozesílka zatím není aktivní.');
  } catch {
    notify('Odběr se nepodařilo uložit.', 'error');
  }
});

if (toastEl) {
  const initial = (toastText?.textContent || '').trim();
  if (initial) notify(initial, toastEl.dataset.kind || 'success');
  else toastEl.classList.remove('is-open');
}

const staffSide = $('.staff-side');
if (staffSide) {
  const mqSide = matchMedia('(min-width:881px)');
  const syncSide = () => {
    if (mqSide.matches) staffSide.open = true;
  };
  syncSide();
  mqSide.addEventListener('change', syncSide);
}

place();
progress();
if (matchMedia('(hover:hover)').matches && !mq.matches) {
  const d = $('.drop');
  if (d) {
    d.onmouseenter = () => drop(true);
    d.onmouseleave = () => drop(false);
  }
}

/* ---------- Redakce: photo crop popup ---------- */
(function setupPhotoCrop() {
  const input = $('[data-photo-input]');
  const panel = $('[data-photo-panel]');
  const preview = $('[data-photo-preview]');
  const reopen = $('[data-crop-reopen]');
  const modal = $('[data-crop-modal]');
  const stage = $('[data-crop-stage]');
  const img = $('[data-crop-image]');
  const frame = $('[data-crop-frame]');
  const applyBtn = $('[data-crop-apply]');
  const cancelBtn = $('[data-crop-cancel]');
  const fields = {
    x: $('[data-crop-x]'),
    y: $('[data-crop-y]'),
    w: $('[data-crop-w]'),
    h: $('[data-crop-h]'),
  };
  const drop = $('[data-photo-drop]');
  const dropTitle = $('[data-photo-drop-title]');
  const hint = $('[data-photo-hint]');
  const currentFig = $('[data-cover-current]');
  const replaceBtn = $('[data-photo-replace]');
  if (!input || !panel || !preview || !modal || !stage || !img || !frame) return;
  const showDrop = (on) => {
    if (drop) drop.hidden = !on;
    if (hint) hint.hidden = !on;
    if (currentFig) currentFig.hidden = on;
  };
  const RATIO = 374 / 246;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  let objectUrl = '';
  let loaded = false;
  let crop = null; // working crop, normalized {x,y,w,h}
  let saved = null; // applied crop, normalized
  let lastFocus = null;

  // Normalized height per normalized width so pixels keep RATIO.
  const kFactor = () => {
    const sw = stage.clientWidth || 1;
    const sh = stage.clientHeight || 1;
    return sw / (sh * RATIO);
  };
  const paint = () => {
    if (!crop) return;
    frame.style.left = crop.x * 100 + '%';
    frame.style.top = crop.y * 100 + '%';
    frame.style.width = crop.w * 100 + '%';
    frame.style.height = crop.h * 100 + '%';
  };
  const fitStage = () => {
    if (!img.naturalWidth) return;
    const maxW = Math.max(180, Math.min(window.innerWidth - 72, 860));
    const maxH = Math.max(140, Math.min(window.innerHeight - 300, 600));
    const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
    stage.style.width = Math.max(120, Math.round(img.naturalWidth * scale)) + 'px';
    stage.style.height = Math.max(80, Math.round(img.naturalHeight * scale)) + 'px';
  };
  const openModal = () => {
    if (!loaded || !img.naturalWidth) return;
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.documentElement.classList.add('crop-lock');
    fitStage();
    if (!crop) {
      const k = kFactor();
      const w = Math.min(1, 1 / k);
      crop = { x: (1 - w) / 2, y: (1 - w * k) / 2, w, h: w * k };
    }
    paint();
    applyBtn?.focus();
  };
  const closeModal = () => {
    modal.hidden = true;
    document.documentElement.classList.remove('crop-lock');
    lastFocus?.focus?.();
  };
  const drawPreview = () => {
    if (!saved || !img.naturalWidth || typeof preview.getContext !== 'function') return;
    const ctx = preview.getContext('2d');
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    ctx.clearRect(0, 0, preview.width, preview.height);
    ctx.drawImage(img, saved.x * nw, saved.y * nh, saved.w * nw, saved.h * nh, 0, 0, preview.width, preview.height);
  };
  const resetState = () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = '';
    loaded = false;
    crop = null;
    saved = null;
    img.removeAttribute('src');
    panel.hidden = true;
    showDrop(!currentFig);
    if (dropTitle) dropTitle.textContent = 'Vybrat fotografii';
    if (fields.x) fields.x.value = '';
    if (fields.y) fields.y.value = '';
    if (fields.w) fields.w.value = '';
    if (fields.h) fields.h.value = '';
  };
  const clearFile = () => {
    resetState();
    input.value = '';
  };
  const applyCrop = () => {
    if (!crop) return;
    saved = { ...crop };
    fields.x.value = crop.x.toFixed(4);
    fields.y.value = crop.y.toFixed(4);
    fields.w.value = crop.w.toFixed(4);
    fields.h.value = crop.h.toFixed(4);
    drawPreview();
    panel.hidden = false;
    showDrop(true);
    closeModal();
  };
  const drag = (onMove) => {
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };
  const stagePointer = (ev) => {
    const r = stage.getBoundingClientRect();
    return {
      x: clamp((ev.clientX - r.left) / r.width, 0, 1),
      y: clamp((ev.clientY - r.top) / r.height, 0, 1),
      sw: r.width,
    };
  };
  const startMove = (ev) => {
    const start = { x: ev.clientX, y: ev.clientY, crop: { ...crop } };
    drag((e) => {
      const r = stage.getBoundingClientRect();
      crop.x = clamp(start.crop.x + (e.clientX - start.x) / r.width, 0, 1 - start.crop.w);
      crop.y = clamp(start.crop.y + (e.clientY - start.y) / r.height, 0, 1 - start.crop.h);
      paint();
    });
  };
  const startResize = (ev, corner) => {
    const k = kFactor();
    const west = corner.includes('w');
    const north = corner.includes('n');
    // The opposite corner stays fixed.
    const ax = west ? crop.x + crop.w : crop.x;
    const ay = north ? crop.y + crop.h : crop.y;
    const maxW = west
      ? north
        ? Math.min(ax, ay / k)
        : Math.min(ax, (1 - ay) / k)
      : north
        ? Math.min(1 - ax, ay / k)
        : Math.min(1 - ax, (1 - ay) / k);
    drag((e) => {
      const p = stagePointer(e);
      const wx = west ? ax - p.x : p.x - ax;
      const wy = (north ? ay - p.y : p.y - ay) / k;
      const minW = Math.min(maxW, 44 / p.sw);
      const w = clamp(Math.max(wx, wy), minW, maxW);
      const h = w * k;
      crop.w = w;
      crop.h = h;
      crop.x = west ? ax - w : ax;
      crop.y = north ? ay - h : ay;
      paint();
    });
  };

  const MAX_BYTES = 15 * 1024 * 1024;
  const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
  const checkFile = (file) => {
    const isImage = OK_TYPES.includes(file.type) || /\.(jpe?g|png|webp|avif)$/i.test(file.name);
    if (!isImage) {
      notify('Povolené jsou jen obrázky JPG, PNG, WebP a AVIF.', 'error');
      return false;
    }
    if (file.size > MAX_BYTES) {
      notify('Obrázek může mít nejvýše 15 MB. Vyber menší soubor.', 'error');
      return false;
    }
    return true;
  };
  input.addEventListener('change', () => {
    resetState();
    const file = input.files && input.files[0];
    if (!file) return;
    if (!checkFile(file)) {
      clearFile();
      return;
    }
    if (dropTitle) dropTitle.textContent = file.name;
    objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      loaded = true;
      crop = null;
      openModal();
    };
    img.onerror = () => {
      clearFile();
      notify('Tento soubor se nepodařilo načíst jako obrázek.', 'error');
    };
    img.src = objectUrl;
  });
  replaceBtn?.addEventListener('click', () => {
    showDrop(true);
    input.click();
  });
  if (drop) {
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    drop.addEventListener('dragover', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      drop.classList.add('is-drag');
    });
    drop.addEventListener('dragleave', (e) => {
      if (drop.contains(e.relatedTarget)) return;
      drop.classList.remove('is-drag');
    });
    drop.addEventListener('drop', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      drop.classList.remove('is-drag');
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      try {
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        input.dispatchEvent(new Event('change'));
      } catch {}
    });
  }
  frame.addEventListener('pointerdown', (ev) => {
    if (!crop || ev.button > 0) return;
    ev.preventDefault();
    const handle = ev.target.closest('[data-crop-handle]');
    if (handle) startResize(ev, handle.dataset.cropHandle || 'se');
    else startMove(ev);
  });
  applyBtn?.addEventListener('click', applyCrop);
  cancelBtn?.addEventListener('click', () => {
    if (saved) {
      crop = { ...saved };
      closeModal();
    } else {
      clearFile();
      closeModal();
    }
  });
  reopen?.addEventListener('click', () => {
    if (saved) crop = { ...saved };
    openModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) {
      e.preventDefault();
      cancelBtn?.click();
    }
  });
  window.addEventListener('resize', () => {
    if (!modal.hidden) fitStage();
  });
})();

/* ---------- Redakce: full document editor ---------- */
(function setupDocEditor() {
  const root = $('#doc-editor');
  const openBtn = $('[data-doc-open]');
  if (!root || !openBtn) return;

  const form = openBtn.closest('form');
  const source = form?.querySelector('textarea[name="body"]');
  const titleInput = form?.querySelector('input[name="title"]');
  const sheet = root.querySelector('[data-doc]');
  const countEl = root.querySelector('[data-doc-count]');
  const titleEl = root.querySelector('[data-doc-title]');
  const tablebar = root.querySelector('[data-tablebar]');
  const linkPop = root.querySelector('[data-linkpop]');
  const tblPop = root.querySelector('[data-tblpop]');
  const linkBtn = root.querySelector('[data-doc-link]');
  const tblBtn = root.querySelector('[data-doc-table]');
  const linkUrl = root.querySelector('[data-link-url]');
  const linkMsg = root.querySelector('[data-link-msg]');
  const linkRemoveBtn = root.querySelector('[data-link-remove]');
  const tblGridEl = root.querySelector('[data-tbl-grid]');
  const tblLabelEl = root.querySelector('[data-tbl-label]');
  const docScroll = root.querySelector('.doc-scroll');
  if (!sheet) return;

  /* ---- inline formatting syntax <-> HTML ---- */
  const WS_RE = /\s/;
  const PUNCT_RE = /[\p{P}\p{S}]/u;
  const isWs = (c) => c === undefined || WS_RE.test(c);
  const isWord = (c) => c !== undefined && !WS_RE.test(c) && !PUNCT_RE.test(c);

  /* Keep leading/trailing spaces outside formatting delimiters so the markup reads back the same. */
  function splitEdgeWs(s) {
    const lead = (/^\s*/.exec(s) || [''])[0];
    const rest = s.slice(lead.length);
    const trail = (/\s*$/.exec(rest) || [''])[0];
    return [lead, rest.slice(0, rest.length - trail.length), trail];
  }

  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function escAttr(s) {
    return escHtml(s).replace(/'/g, '&#39;');
  }
  function escMd(s) {
    return String(s)
      .replace(/\u200b/g, '')
      .replace(/\u00a0/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\*/g, '\\*')
      .replace(/_/g, '\\_')
      .replace(/\[/g, '\\[')
      .replace(/\]/g, '\\]');
  }
  function safeUrl(url) {
    const t = String(url).trim();
    if (/^https?:\/\//i.test(t) || /^mailto:/i.test(t)) return t;
    if (t.startsWith('/') || t.startsWith('#')) return t;
    return '';
  }
  function normalizeUrl(v) {
    const t = String(v || '').trim();
    if (!t || /\s/.test(t)) return '';
    if (/^(https?:|mailto:)/i.test(t)) return t;
    if (t.startsWith('/') || t.startsWith('#')) return t;
    if (/^[^\s]+\.[^\s]+$/.test(t)) return 'https://' + t;
    return '';
  }

  function mdInline(src) {
    const tokens = [];
    let text = '';
    const flush = () => {
      if (text) {
        tokens.push({ html: escHtml(text) });
        text = '';
      }
    };
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === '\\' && i + 1 < src.length) {
        text += src[i + 1];
        i += 2;
        continue;
      }
      if (c === '[') {
        const m = /^\[((?:\\.|[^\]\\])*)\]\(([^()\s]+)\)/.exec(src.slice(i));
        if (m) {
          const href = safeUrl(m[2]);
          if (href) {
            flush();
            tokens.push({ html: `<a href="${escHtml(href)}">${mdInline(m[1])}</a>` });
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
        while (j < src.length && src[j] === c) j++;
        const run = j - i;
        const prev = i > 0 ? src[i - 1] : undefined;
        const next = j < src.length ? src[j] : undefined;
        // A delimiter must touch the text it formats, but it may sit next to punctuation
        // or letters (the serializer escapes literal * and _ and writes real markup).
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

    const tokHtml = (t) => (typeof t.html === 'string' ? t.html : escHtml((t.char || '').repeat(t.count || 0)));
    let ci = 0;
    while (ci < tokens.length) {
      const closer = tokens[ci];
      if (!closer.char || !closer.canClose || (closer.count || 0) === 0) {
        ci++;
        continue;
      }
      let found = -1;
      for (let oi = ci - 1; oi >= 0; oi--) {
        const op = tokens[oi];
        if (!op.char || op.char !== closer.char || !op.canOpen || (op.count || 0) === 0) continue;
        found = oi;
        break;
      }
      if (found < 0) {
        ci++;
        continue;
      }
      const op = tokens[found];
      const use = (op.count || 0) >= 2 && (closer.count || 0) >= 2 ? 2 : 1;
      const tag = use === 2 ? (op.char === '_' ? 'u' : 'strong') : 'em';
      let inner = '';
      for (let k = found + 1; k < ci; k++) inner += tokHtml(tokens[k]);
      const wrapped = { html: `<${tag}>${inner}</${tag}>` };
      op.count = (op.count || 0) - use;
      closer.count = (closer.count || 0) - use;
      const replacement = [];
      if ((op.count || 0) > 0) replacement.push(op);
      replacement.push(wrapped);
      const closerLeft = (closer.count || 0) > 0;
      if (closerLeft) replacement.push(closer);
      tokens.splice(found, ci - found + 1, ...replacement);
      ci = found + replacement.length - (closerLeft ? 1 : 0);
    }
    return tokens.map(tokHtml).join('');
  }

  /* ---- markup -> editor blocks ---- */
  function splitRow(line) {
    const inner = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    const cells = [];
    let cur = '';
    for (let i = 0; i < inner.length; i++) {
      const c = inner[i];
      if (c === '\\' && inner[i + 1] === '|') {
        cur += '|';
        i++;
      } else if (c === '|') {
        cells.push(cur.trim());
        cur = '';
      } else cur += c;
    }
    cells.push(cur.trim());
    return cells;
  }
  const isSeparatorRow = (cells) => cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));

  function tableHtmlFromData(rows, header, caption) {
    const body = rows
      .map((row, r) => {
        const isHead = header && r === 0;
        const tag = isHead ? 'th' : 'td';
        const scope = isHead ? ' scope="col"' : '';
        return `<tr>${row.map((c) => `<${tag}${scope}>${mdInline(c)}</${tag}>`).join('')}</tr>`;
      })
      .join('');
    const cap = caption ? caption : '';
    return `<table class="doc-tbl" data-header="${header ? '1' : '0'}"><caption data-empty="${cap ? '0' : '1'}">${mdInline(cap)}</caption><tbody>${body}</tbody></table>`;
  }

  function mdToEditorHtml(src) {
    const lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let caption = '';
    for (let i = 0; i < lines.length; i++) {
      const s = lines[i].trim();
      if (!s) continue;
      if (/^tabulka:/i.test(s)) {
        caption = s.slice(8).trim();
        continue;
      }
      if (s.startsWith('|')) {
        const parsed = [];
        let header = false;
        while (i < lines.length && lines[i].trim().startsWith('|')) {
          const cells = splitRow(lines[i].trim());
          if (isSeparatorRow(cells)) {
            if (parsed.length === 1) header = true;
          } else parsed.push(cells);
          i++;
        }
        i--;
        if (parsed.length) {
          const width = Math.max(...parsed.map((r) => r.length));
          const rows = parsed.map((r) => Array.from({ length: width }, (_, c) => r[c] ?? ''));
          out.push(tableHtmlFromData(rows, header, caption));
        }
        caption = '';
        continue;
      }
      if (caption) {
        out.push(`<p>${mdInline('Tabulka: ' + caption)}</p>`);
        caption = '';
      }
      if (s.startsWith('!')) out.push(`<blockquote>${mdInline(s.slice(1).trim())}</blockquote>`);
      else if (s.startsWith('## ')) out.push(`<h2>${mdInline(s.slice(3).trim())}</h2>`);
      else out.push(`<p>${mdInline(s)}</p>`);
    }
    if (caption) out.push(`<p>${mdInline('Tabulka: ' + caption)}</p>`);
    return out.join('') || '<p><br></p>';
  }

  /* ---- editor DOM -> markup ---- */
  const BLOCK_TAGS = new Set(['P', 'DIV', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'TABLE', 'UL', 'OL', 'PRE', 'SECTION', 'ARTICLE']);

  function marksOf(el) {
    const marks = {};
    const tag = el.tagName;
    if (tag === 'B' || tag === 'STRONG') marks.b = true;
    else if (tag === 'I' || tag === 'EM') marks.i = true;
    else if (tag === 'U' || tag === 'INS') marks.u = true;
    const st = el.style;
    if (st) {
      const w = st.fontWeight;
      if (w === 'bold' || w === 'bolder' || parseInt(w, 10) >= 600) marks.b = true;
      if (st.fontStyle === 'italic' || st.fontStyle === 'oblique') marks.i = true;
      const td = st.textDecorationLine || st.textDecoration || '';
      if (td.indexOf('underline') !== -1) marks.u = true;
    }
    return marks;
  }

  function inlineMd(node) {
    let out = '';
    for (const child of node.childNodes) {
      if (child.nodeType === 3) {
        out += escMd(child.nodeValue || '');
        continue;
      }
      if (child.nodeType !== 1) continue;
      const tag = child.tagName;
      if (tag === 'BR') {
        out += '\n';
        continue;
      }
      if (tag === 'A') {
        const href = (child.getAttribute('href') || '').trim();
        const label = inlineMd(child);
        if (href) {
          const [lead, core, trail] = splitEdgeWs(label);
          out += core ? `${lead}[${core}](${href})${trail}` : label;
        } else {
          out += label;
        }
        continue;
      }
      let inner = inlineMd(child);
      if (BLOCK_TAGS.has(tag)) inner = inner ? inner + ' ' : '';
      const m = marksOf(child);
      if (m.u || m.b || m.i) {
        const [lead, core, trail] = splitEdgeWs(inner);
        if (core) {
          let wrapped = core;
          if (m.u) wrapped = `__${wrapped}__`;
          if (m.b) wrapped = `**${wrapped}**`;
          if (m.i) wrapped = `*${wrapped}*`;
          inner = lead + wrapped + trail;
        }
      }
      out += inner;
    }
    return out;
  }

  function tableToLines(table) {
    const lines = [];
    const cap = table.querySelector(':scope > caption');
    const capText = cap
      ? inlineMd(cap).replace(/\s*\n\s*/g, ' ').trim()
      : '';
    if (capText) lines.push(`Tabulka: ${capText}`);
    const rows = Array.from(table.querySelectorAll('tr'));
    const header = table.dataset.header === '1';
    rows.forEach((tr, idx) => {
      const cells = Array.from(tr.children).filter((c) => c.tagName === 'TD' || c.tagName === 'TH');
      const vals = cells.map((c) => inlineMd(c).replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|').trim());
      lines.push(`| ${vals.join(' | ')} |`);
      if (idx === 0 && header) lines.push(`| ${vals.map(() => '---').join(' | ')} |`);
    });
    return lines;
  }

  function serializeDoc() {
    const lines = [];
    const pushParagraphs = (el) => {
      inlineMd(el)
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .forEach((l) => lines.push(l));
    };
    const walk = (parent) => {
      for (const child of parent.childNodes) {
        if (child.nodeType === 3) {
          const t = escMd((child.nodeValue || '').replace(/\u00a0/g, ' ').trim());
          if (t) lines.push(t);
          continue;
        }
        if (child.nodeType !== 1) continue;
        const tag = child.tagName;
        if (tag === 'TABLE') {
          lines.push(...tableToLines(child));
          continue;
        }
        if (tag === 'H2' || tag === 'H3' || tag === 'H4') {
          const t = inlineMd(child).replace(/\s*\n\s*/g, ' ').trim();
          if (t) lines.push(`## ${t}`);
          continue;
        }
        if (tag === 'BLOCKQUOTE') {
          const t = inlineMd(child).replace(/\s*\n\s*/g, ' ').trim();
          if (t) lines.push(`! ${t}`);
          continue;
        }
        if (tag === 'P') {
          pushParagraphs(child);
          continue;
        }
        if (tag === 'UL' || tag === 'OL') {
          for (const li of child.children) {
            const t = inlineMd(li).replace(/\s*\n\s*/g, ' ').trim();
            if (t) lines.push(t);
          }
          continue;
        }
        if (tag === 'BR') continue;
        if (child.querySelector && child.querySelector('table, h2, h3, h4, blockquote, p, div, ul, ol')) {
          walk(child);
        } else {
          pushParagraphs(child);
        }
      }
    };
    walk(sheet);
    return lines.join('\n');
  }

  /* ---- selection + state helpers ---- */
  let lastRange = null;
  let savedTableRange = null;
  let linkRange = null;
  let linkAnchor = null;
  let activeTable = null;
  let lastCell = null;
  let grid = { r: 3, c: 3 };

  const closestEl = (n) => (n && n.nodeType === 1 ? n : n?.parentElement || null);

  function currentRange() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return null;
    const r = sel.getRangeAt(0);
    if (!sheet.contains(r.commonAncestorContainer)) return null;
    return r;
  }
  function focusRange(r) {
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    sel.addRange(r);
  }
  function topBlockOf(range) {
    let el = closestEl(range.startContainer);
    if (!el) return sheet;
    while (el && el.parentElement !== sheet) el = el.parentElement;
    return el && sheet.contains(el) ? el : sheet;
  }
  function placeCaretAtStart() {
    sheet.focus();
    const first = sheet.firstElementChild;
    if (first && first.tagName === 'TABLE') {
      const c = first.querySelector('th, td');
      if (c) {
        focusCell(c);
        return;
      }
    }
    const r = document.createRange();
    r.selectNodeContents(first || sheet);
    r.collapse(true);
    focusRange(r);
    lastRange = r.cloneRange();
  }
  function placeCaretAtEnd() {
    const r = document.createRange();
    r.selectNodeContents(sheet);
    r.collapse(false);
    focusRange(r);
    lastRange = r.cloneRange();
  }
  function ensureRange() {
    const cur = currentRange();
    if (cur) {
      lastRange = cur.cloneRange();
      return cur;
    }
    if (lastRange && sheet.contains(lastRange.startContainer)) {
      sheet.focus();
      focusRange(lastRange.cloneRange());
      return currentRange();
    }
    sheet.focus();
    placeCaretAtEnd();
    return currentRange();
  }
  function focusCell(cell) {
    if (!cell || !sheet.contains(cell)) return;
    sheet.focus();
    const r = document.createRange();
    r.selectNodeContents(cell);
    const hasText = (cell.textContent || '').length > 0;
    r.collapse(!hasText);
    focusRange(r);
    lastRange = r.cloneRange();
    if (cell.tagName === 'TD' || cell.tagName === 'TH') lastCell = cell;
    if (cell.scrollIntoView) cell.scrollIntoView({ block: 'nearest' });
  }

  /* ---- inline formatting toggle (acts on highlighted text, independent of block CSS) ---- */
  function hostTokens(host) {
    const tokens = [];
    let pos = 0;
    const walk = (node, marks, href) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) {
          const text = child.nodeValue || '';
          if (text) {
            tokens.push({ text, marks: { ...marks }, href, start: pos, end: pos + text.length });
            pos += text.length;
          }
          continue;
        }
        if (child.nodeType !== 1) continue;
        const tag = child.tagName;
        if (tag === 'BR') {
          tokens.push({ br: true, pos });
          continue;
        }
        const m = marksOf(child);
        let nextHref = href;
        if (tag === 'A') nextHref = child.getAttribute('href') || null;
        walk(child, { b: marks.b || !!m.b, i: marks.i || !!m.i, u: marks.u || !!m.u }, nextHref);
      }
    };
    walk(host, { b: false, i: false, u: false }, null);
    return { tokens, length: pos };
  }

  function textOffsetIn(host, container, offset) {
    const r = document.createRange();
    r.selectNodeContents(host);
    try {
      r.setEnd(container, offset);
    } catch {
      return 0;
    }
    return r.toString().length;
  }

  function selectionSegments(range) {
    const hosts = [];
    for (const child of sheet.children) {
      const tag = child.tagName;
      if (tag === 'P' || tag === 'H2' || tag === 'H3' || tag === 'H4' || tag === 'BLOCKQUOTE') hosts.push(child);
      else if (tag === 'TABLE') hosts.push(...child.querySelectorAll('td, th'));
    }
    const out = [];
    for (const host of hosts) {
      if (!range.intersectsNode(host)) continue;
      const info = hostTokens(host);
      if (!info.length) continue;
      const hasStart = host.contains(range.startContainer);
      const hasEnd = host.contains(range.endContainer);
      if (!hasStart && !hasEnd && range.comparePoint(host, 0) !== 0) continue;
      let start = hasStart ? textOffsetIn(host, range.startContainer, range.startOffset) : 0;
      let end = hasEnd ? textOffsetIn(host, range.endContainer, range.endOffset) : info.length;
      start = Math.max(0, Math.min(info.length, start));
      end = Math.max(0, Math.min(info.length, end));
      if (end <= start) continue;
      out.push({ host, tokens: info.tokens, length: info.length, start, end });
    }
    return out;
  }

  function pointAtTextOffset(host, offset, preferEnd) {
    let pos = 0;
    let lastText = null;
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const len = (n.nodeValue || '').length;
      if (offset <= pos + len) return { node: n, offset: Math.max(0, offset - pos) };
      pos += len;
      lastText = n;
    }
    if (lastText) return { node: lastText, offset: (lastText.nodeValue || '').length };
    return { node: host, offset: preferEnd ? host.childNodes.length : 0 };
  }

  function marksSignature(t) {
    return `${t.marks.b ? 1 : 0}${t.marks.i ? 1 : 0}${t.marks.u ? 1 : 0}|${t.href || ''}`;
  }
  function wrapTokensHtml(inner, t) {
    let out = inner;
    if (t.marks.u) out = `<u>${out}</u>`;
    if (t.marks.i) out = `<em>${out}</em>`;
    if (t.marks.b) out = `<strong>${out}</strong>`;
    if (t.href) out = `<a href="${escAttr(t.href)}">${out}</a>`;
    return out;
  }
  function tokensToHtml(tokens) {
    let html = '';
    let i = 0;
    while (i < tokens.length) {
      const t = tokens[i];
      if (t.br) {
        html += '<br>';
        i++;
        continue;
      }
      const sig = marksSignature(t);
      let text = '';
      let j = i;
      while (j < tokens.length && !tokens[j].br && marksSignature(tokens[j]) === sig) {
        text += tokens[j].text;
        j++;
      }
      html += wrapTokensHtml(escHtml(text), t);
      i = j;
    }
    return html;
  }

  function transformSegments(segments, fn) {
    const points = [];
    for (const seg of segments) {
      const out = [];
      for (const t of seg.tokens) {
        if (t.br) {
          out.push({ ...t });
          continue;
        }
        const cuts = [t.start, t.end];
        if (seg.start > t.start && seg.start < t.end) cuts.push(seg.start);
        if (seg.end > t.start && seg.end < t.end) cuts.push(seg.end);
        cuts.sort((a, b) => a - b);
        const uniq = [...new Set(cuts)];
        for (let i = 0; i < uniq.length - 1; i++) {
          const a = uniq[i];
          const b = uniq[i + 1];
          const piece = {
            text: t.text.slice(a - t.start, b - t.start),
            marks: { ...t.marks },
            href: t.href,
            start: a,
            end: b,
          };
          fn(piece, a >= seg.start && b <= seg.end);
          out.push(piece);
        }
      }
      seg.host.innerHTML = tokensToHtml(out);
      points.push({
        startPoint: pointAtTextOffset(seg.host, seg.start, false),
        endPoint: pointAtTextOffset(seg.host, seg.end, true),
      });
    }
    const sel = window.getSelection();
    if (!sel || !points.length) return;
    const r = document.createRange();
    const first = points[0];
    const last = points[points.length - 1];
    r.setStart(first.startPoint.node, first.startPoint.offset);
    r.setEnd(last.endPoint.node, last.endPoint.offset);
    sel.removeAllRanges();
    sel.addRange(r);
    lastRange = r.cloneRange();
  }

  /* ---- typing-format toggle at a collapsed caret + shortcuts ---- */
  const ZWSP = '\u200b';
  const stripZw = (s) => String(s).split(ZWSP).join('');

  const isMacPlatform = () => {
    const nav = navigator;
    const uaPlat = (nav.userAgentData && nav.userAgentData.platform) || '';
    return (
      /mac|iphone|ipad|ipod/i.test(String(nav.platform || '')) ||
      /mac/i.test(String(uaPlat)) ||
      /mac|iphone|ipad|ipod/i.test(String(nav.userAgent || ''))
    );
  };
  function primaryMod(e) {
    return isMacPlatform() ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  }
  function shortcutFor(e) {
    if (!primaryMod(e) || e.altKey || e.shiftKey) return null;
    const key = (e.key || '').toLowerCase();
    const code = e.code || '';
    let ch = '';
    if (/^[a-z]$/.test(key)) ch = key;
    else if (code === 'Backslash') ch = '\\';
    else if (/^Key[A-Z]$/.test(code)) ch = code.slice(3).toLowerCase();
    if (ch === 'b') return 'bold';
    if (ch === 'i') return 'italic';
    if (ch === 'u') return 'underline';
    if (ch === 'k') return 'link';
    if (ch === '\\') return 'clear';
    return null;
  }
  (function applyShortcutTitles() {
    const mod = isMacPlatform() ? '⌘' : 'Ctrl+';
    const bs = String.fromCharCode(92);
    const items = [
      ['[data-cmd="bold"]', `Tučně (${mod}B)`, 'Control+B Meta+B'],
      ['[data-cmd="italic"]', `Kurzíva (${mod}I)`, 'Control+I Meta+I'],
      ['[data-cmd="underline"]', `Podtržení (${mod}U)`, 'Control+U Meta+U'],
      ['[data-doc-link]', `Vložit odkaz (${mod}K)`, 'Control+K Meta+K'],
      ['[data-cmd="removeFormat"]', `Odstranit formátování (${mod}${bs})`, `Control+${bs} Meta+${bs}`],
    ];
    for (const [sel, title, keys] of items) {
      const btn = root.querySelector(sel);
      if (!btn) continue;
      btn.setAttribute('title', title);
      btn.setAttribute('aria-keyshortcuts', keys);
    }
  })();

  function caretHost(range) {
    const el = closestEl(range.startContainer);
    if (!el || !sheet.contains(el)) return null;
    if (el.closest('caption')) return null;
    const cell = el.closest('td, th');
    if (cell && sheet.contains(cell)) return { host: cell, block: cell };
    const block = el.closest('p, h2, h3, h4, blockquote');
    if (block && block.parentElement === sheet) return { host: block, block };
    return null;
  }

  function cleanTextOffsetIn(host, container, offset) {
    const r = document.createRange();
    r.selectNodeContents(host);
    try {
      r.setEnd(container, offset);
    } catch {
      return 0;
    }
    return stripZw(r.toString()).length;
  }

  function marksAtRangePoint(range) {
    const marks = { b: false, i: false, u: false };
    let href = null;
    let el = closestEl(range.startContainer);
    while (el && el !== sheet) {
      const m = marksOf(el);
      if (m.b) marks.b = true;
      if (m.i) marks.i = true;
      if (m.u) marks.u = true;
      if (el.tagName === 'A' && href === null) href = el.getAttribute('href');
      el = el.parentElement;
    }
    return { marks, href };
  }

  function hostTokenList(host) {
    const info = hostTokens(host);
    const tokens = [];
    let pos = 0;
    for (const t of info.tokens) {
      if (t.br) {
        tokens.push({ br: true, start: pos, end: pos });
        continue;
      }
      const text = stripZw(t.text);
      if (!text) continue;
      tokens.push({ text, marks: { ...t.marks }, href: t.href || null, start: pos, end: pos + text.length });
      pos += text.length;
    }
    return tokens;
  }

  /* Put a zero-width caret anchor with the wanted marks into the host, so native typing
     (including diacritics and IME) continues with those marks until the user toggles again. */
  function setCaretTypingFormat(range, marks, href) {
    const ch = caretHost(range);
    if (!ch) return false;
    const host = ch.host;
    const tokens = hostTokenList(host);
    const hasText = tokens.some((t) => !t.br && t.text.length > 0);
    const list = hasText ? tokens : [];
    const o = cleanTextOffsetIn(host, range.startContainer, range.startOffset);
    const before = [];
    const after = [];
    for (const t of list) {
      if (t.br) {
        (t.start <= o ? before : after).push(t);
        continue;
      }
      if (t.end <= o) before.push(t);
      else if (t.start >= o) after.push(t);
      else {
        before.push({ ...t, text: t.text.slice(0, o - t.start), end: o });
        after.push({ ...t, text: t.text.slice(o - t.start), start: o });
      }
    }
    const anchor = { text: ZWSP, marks: { ...marks }, href: href || null, start: o, end: o + 1 };
    host.innerHTML = tokensToHtml([...before, anchor, ...after]);
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const idx = n.nodeValue.indexOf(ZWSP);
      if (idx === -1) continue;
      const r = document.createRange();
      r.setStart(n, idx + 1);
      r.collapse(true);
      focusRange(r);
      lastRange = r.cloneRange();
      return true;
    }
    return false;
  }

  function stripZwspDom() {
    if (!sheet.textContent.includes(ZWSP)) return false;
    const cur = currentRange();
    const saved = cur
      ? { sc: cur.startContainer, so: cur.startOffset, ec: cur.endContainer, eo: cur.endOffset }
      : null;
    const countZw = (s) => s.split(ZWSP).length - 1;
    const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) if (n.nodeValue.includes(ZWSP)) nodes.push(n);
    for (const node of nodes) {
      if (saved) {
        if (saved.sc === node) saved.so = Math.max(0, saved.so - countZw(node.nodeValue.slice(0, saved.so)));
        if (saved.ec === node) saved.eo = Math.max(0, saved.eo - countZw(node.nodeValue.slice(0, saved.eo)));
      }
      node.nodeValue = stripZw(node.nodeValue);
    }
    if (saved && sheet.contains(saved.sc) && sheet.contains(saved.ec)) {
      try {
        const r = document.createRange();
        r.setStart(saved.sc, saved.so);
        r.setEnd(saved.ec, saved.eo);
        focusRange(r);
        lastRange = r.cloneRange();
      } catch {}
    }
    return true;
  }

  /* ---- undo / redo history (snapshot stack; covers native typing and custom actions) ---- */
  const historyState = { stack: [], index: -1, max: 120, typing: null };
  let composing = false;

  function nodePathIn(node, rootEl) {
    const path = [];
    let n = node;
    while (n && n !== rootEl) {
      const parent = n.parentNode;
      if (!parent) return null;
      path.unshift(Array.prototype.indexOf.call(parent.childNodes, n));
      n = parent;
    }
    return n === rootEl ? path : null;
  }
  function nodeAtPathIn(path, rootEl) {
    let n = rootEl;
    for (const idx of path || []) {
      if (!n || idx < 0 || idx >= n.childNodes.length) return null;
      n = n.childNodes[idx];
    }
    return n;
  }
  function rangeToSel(range) {
    if (!range) return null;
    const sp = nodePathIn(range.startContainer, sheet);
    const ep = nodePathIn(range.endContainer, sheet);
    if (!sp || !ep) return null;
    return { sp, so: range.startOffset, ep, eo: range.endOffset };
  }
  function captureHistoryState() {
    // Read the page without changing it: a live zero-width formatting anchor must stay in place.
    if (sheet.textContent.includes(ZWSP)) {
      const box = document.createElement('div');
      box.innerHTML = sheet.innerHTML;
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        if (n.nodeValue.includes(ZWSP)) n.nodeValue = stripZw(n.nodeValue);
      }
      box.querySelectorAll('strong, b, em, i, u, ins, a').forEach((el) => {
        if (el.textContent === '' && !el.querySelector('br')) el.remove();
      });
      return { html: box.innerHTML, sel: null };
    }
    const range = currentRange();
    return { html: sheet.innerHTML, sel: rangeToSel(range) };
  }
  function blockOfRange(range) {
    if (!range) return null;
    const el = closestEl(range.startContainer);
    if (!el || !sheet.contains(el)) return null;
    return el.closest('p, h2, h3, h4, blockquote, td, th, caption') || sheet;
  }
  function resetHistory() {
    historyState.stack = [captureHistoryState()];
    historyState.index = 0;
    historyState.typing = null;
  }
  function commitHistory(kind, data) {
    const state = captureHistoryState();
    const st = historyState.stack;
    if (!st.length) {
      st.push(state);
      historyState.index = 0;
      historyState.typing = null;
      return;
    }
    const cur = st[historyState.index];
    if (cur && cur.html === state.html) {
      if (kind !== 'insert' && kind !== 'delete') historyState.typing = null;
      return;
    }
    const now = Date.now();
    const block = blockOfRange(currentRange());
    const prev = historyState.typing;
    const noSpace = typeof data === 'string' && data.length > 0 && !/\s/.test(data);
    let coalesce = false;
    if (kind === 'insert' && prev && prev.kind === 'insert' && prev.open && prev.block === block && now - prev.time < 1500 && noSpace) {
      coalesce = true;
    } else if (kind === 'delete' && prev && prev.kind === 'delete' && prev.block === block && now - prev.time < 900) {
      coalesce = true;
    }
    if (coalesce) {
      st[historyState.index] = state;
    } else {
      st.splice(historyState.index + 1);
      st.push(state);
      historyState.index = st.length - 1;
      if (st.length > historyState.max) {
        st.shift();
        historyState.index--;
      }
    }
    if (kind === 'insert') historyState.typing = { time: now, block, kind: 'insert', open: noSpace };
    else if (kind === 'delete') historyState.typing = { time: now, block, kind: 'delete' };
    else historyState.typing = null;
  }
  function syncHistorySelection() {
    if (!historyState.stack.length || sheet.textContent.includes(ZWSP)) return;
    const state = historyState.stack[historyState.index];
    if (!state || sheet.innerHTML !== state.html) return;
    const sel = rangeToSel(currentRange());
    if (sel) state.sel = sel;
  }
  function restoreHistoryState(state) {
    if (!state) return;
    closePops();
    hideTableBar();
    historyState.typing = null;
    sheet.innerHTML = state.html;
    sheet.focus();
    let restored = false;
    if (state.sel) {
      const sn = nodeAtPathIn(state.sel.sp, sheet);
      const en = nodeAtPathIn(state.sel.ep, sheet);
      if (sn && en) {
        try {
          const maxOff = (n) => (n.nodeType === 3 ? (n.nodeValue || '').length : n.childNodes.length);
          const r = document.createRange();
          r.setStart(sn, Math.min(state.sel.so, maxOff(sn)));
          r.setEnd(en, Math.min(state.sel.eo, maxOff(en)));
          focusRange(r);
          lastRange = r.cloneRange();
          restored = true;
        } catch {}
      }
    }
    if (!restored) placeCaretAtEnd();
    afterEdit();
    refreshTools();
  }
  function undoEdit() {
    if (historyState.index <= 0) return;
    historyState.index--;
    restoreHistoryState(historyState.stack[historyState.index]);
  }
  function redoEdit() {
    if (historyState.index >= historyState.stack.length - 1) return;
    historyState.index++;
    restoreHistoryState(historyState.stack[historyState.index]);
  }
  function historyShortcutFor(e) {
    if (!primaryMod(e) || e.altKey) return null;
    const key = (e.key || '').toLowerCase();
    const code = e.code || '';
    let ch = '';
    if (/^[a-z]$/.test(key)) ch = key;
    else if (/^Key[A-Z]$/.test(code)) ch = code.slice(3).toLowerCase();
    if (ch === 'z') return e.shiftKey ? 'redo' : 'undo';
    if (ch === 'y' && !e.shiftKey) return 'redo';
    return null;
  }

  /* ---- Enter: start a new plain Text paragraph ---- */
  function newPlainParagraph() {
    const p = document.createElement('p');
    p.appendChild(document.createElement('br'));
    return p;
  }
  function cleanEmptyInline(rootEl) {
    rootEl.querySelectorAll('strong, b, em, i, u, ins, a').forEach((el) => {
      if (stripZw(el.textContent || '').trim() === '' && !el.querySelector('br')) el.remove();
    });
  }
  function stripFormattingFragment(frag) {
    const out = document.createDocumentFragment();
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) {
          const t = stripZw(child.nodeValue || '');
          if (t) out.appendChild(document.createTextNode(t));
        } else if (child.nodeType === 1) {
          if (child.tagName === 'BR') out.appendChild(document.createElement('br'));
          else walk(child);
        }
      }
    };
    walk(frag);
    return out;
  }
  function trimLeadingWsFragment(frag) {
    const walker = document.createTreeWalker(frag, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (!n.nodeValue) continue;
      n.nodeValue = n.nodeValue.replace(/^[ \t\u00a0]+/, '');
      if (n.nodeValue) break;
    }
  }
  function placeCaretAtStartOf(el) {
    const r = document.createRange();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const first = walker.nextNode();
    if (first) r.setStart(first, 0);
    else r.setStart(el, 0);
    r.collapse(true);
    focusRange(r);
    lastRange = r.cloneRange();
  }
  function insertPlainParagraphBreak() {
    stripZwspDom();
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    let range = sel.getRangeAt(0);
    if (!sheet.contains(range.commonAncestorContainer)) return;
    if (!range.collapsed) {
      try {
        range.deleteContents();
      } catch {}
      range = sel.getRangeAt(0);
      if (!range.collapsed) range.collapse(true);
    }
    const el = closestEl(range.startContainer);
    if (el && el.closest('td, th')) return;
    const block = el && el.closest('p, h2, h3, h4, blockquote');
    if (!block || block.parentElement !== sheet) {
      let top = el && sheet.contains(el) ? el : null;
      while (top && top.parentElement !== sheet) top = top.parentElement;
      const p = newPlainParagraph();
      if (top && top.parentElement === sheet) top.after(p);
      else sheet.appendChild(p);
      placeCaretAtStartOf(p);
      afterEdit();
      refreshTools();
      return;
    }
    const isEmpty = stripZw(block.textContent || '').replace(/\u00a0/g, ' ').trim() === '';
    if (isEmpty) {
      const p = newPlainParagraph();
      if (block.tagName === 'P') block.after(p);
      else block.replaceWith(p);
      placeCaretAtStartOf(p);
      afterEdit();
      refreshTools();
      return;
    }
    const offset = cleanTextOffsetIn(block, range.startContainer, range.startOffset);
    if (offset === 0) {
      const p = newPlainParagraph();
      block.before(p);
      placeCaretAtStartOf(p);
      afterEdit();
      refreshTools();
      return;
    }
    const r = document.createRange();
    r.setStart(range.startContainer, range.startOffset);
    r.setEnd(block, block.childNodes.length);
    let frag;
    try {
      frag = r.extractContents();
    } catch {
      frag = document.createDocumentFragment();
    }
    cleanEmptyInline(block);
    const plain = stripFormattingFragment(frag);
    trimLeadingWsFragment(plain);
    const p = document.createElement('p');
    if ((plain.textContent || '').trim() === '' && !plain.querySelector('br')) p.appendChild(document.createElement('br'));
    else p.appendChild(plain);
    block.after(p);
    placeCaretAtStartOf(p);
    afterEdit();
    refreshTools();
  }

  function applyMark(mark) {
    const key = { bold: 'b', italic: 'i', underline: 'u' }[mark] || mark;
    let range = ensureRange();
    if (!range) return;
    if (range.collapsed) {
      const ch = caretHost(range);
      if (!ch) return;
      const cur = marksAtRangePoint(range);
      const next = { ...cur.marks, [key]: !cur.marks[key] };
      if (setCaretTypingFormat(range, next, cur.href)) {
        refreshTools();
        historyState.typing = null;
      }
      return;
    }
    if (sheet.textContent.includes(ZWSP)) {
      stripZwspDom();
      range = currentRange();
      if (!range || range.collapsed) return;
    }
    const segments = selectionSegments(range);
    if (!segments.length) return;
    let total = 0;
    let marked = 0;
    for (const seg of segments) {
      for (const t of seg.tokens) {
        if (t.br) continue;
        const from = Math.max(t.start, seg.start);
        const to = Math.min(t.end, seg.end);
        if (to <= from) continue;
        const slice = t.text.slice(from - t.start, to - t.start).replace(/\s+/g, '');
        if (!slice) continue;
        total += slice.length;
        if (t.marks[key]) marked += slice.length;
      }
    }
    if (!total) return;
    const remove = marked === total;
    transformSegments(segments, (t, selected) => {
      if (selected) t.marks[key] = !remove;
    });
    afterEdit();
    refreshTools();
    commitHistory('format');
  }

  function clearInlineFormat() {
    let range = ensureRange();
    if (!range) return;
    if (range.collapsed) {
      const ch = caretHost(range);
      if (!ch) return;
      if (setCaretTypingFormat(range, { b: false, i: false, u: false }, null)) {
        refreshTools();
        historyState.typing = null;
      }
      return;
    }
    if (sheet.textContent.includes(ZWSP)) {
      stripZwspDom();
      range = currentRange();
      if (!range || range.collapsed) return;
    }
    const segments = selectionSegments(range);
    if (!segments.length) return;
    transformSegments(segments, (t, selected) => {
      if (!selected) return;
      t.marks.b = false;
      t.marks.i = false;
      t.marks.u = false;
      t.href = null;
    });
    afterEdit();
    refreshTools();
    commitHistory('format');
  }

  function wordLabel(n) {
    if (n === 1) return '1 slovo';
    if (n >= 2 && n <= 4) return n + ' slova';
    return n + ' slov';
  }
  function syncSource() {
    if (source) source.value = serializeDoc();
  }
  function afterEdit() {
    syncSource();
    const text = stripZw(sheet.innerText || sheet.textContent || '').replace(/\u00a0/g, ' ');
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    if (countEl) countEl.textContent = wordLabel(words);
    const empty = text.trim() === '' && !sheet.querySelector('table');
    sheet.dataset.empty = empty ? '1' : '0';
    sheet.querySelectorAll('caption').forEach((c) => {
      c.dataset.empty = (c.textContent || '').trim() ? '0' : '1';
    });
    if (activeTable && activeTable.isConnected) updateTableBar(activeTable);
  }

  const rowCells = (tr) => Array.from(tr.children).filter((c) => c.tagName === 'TD' || c.tagName === 'TH');
  const tableRows = (table) => Array.from(table.querySelectorAll('tr'));
  function makeCell(tag, scope) {
    const c = document.createElement(tag);
    if (scope) c.setAttribute('scope', 'col');
    return c;
  }
  function updateTableBar(table) {
    const rows = tableRows(table);
    const cols = rows[0] ? rowCells(rows[0]).length : 0;
    const sizeEl = root.querySelector('[data-tbl-size]');
    if (sizeEl) sizeEl.textContent = `${rows.length} × ${cols}`;
    const h = root.querySelector('[data-tbl="header"]');
    if (h) {
      const on = table.dataset.header === '1';
      h.setAttribute('aria-pressed', String(on));
      h.textContent = on ? 'Záhlaví: zapnuto' : 'Záhlaví: vypnuto';
    }
    const rowMinus = root.querySelector('[data-tbl="row-"]');
    if (rowMinus) rowMinus.disabled = rows.length <= 1;
    const colMinus = root.querySelector('[data-tbl="col-"]');
    if (colMinus) colMinus.disabled = cols <= 1;
  }
  function showTableBar(table) {
    activeTable = table;
    updateTableBar(table);
    tablebar.hidden = false;
  }
  function hideTableBar() {
    activeTable = null;
    tablebar.hidden = true;
  }
  const MARK_TESTS = {
    bold: (el) => el.tagName === 'B' || el.tagName === 'STRONG' || !!marksOf(el).b,
    italic: (el) => el.tagName === 'I' || el.tagName === 'EM' || !!marksOf(el).i,
    underline: (el) => el.tagName === 'U' || el.tagName === 'INS' || !!marksOf(el).u,
  };
  function selectionHasMark(startEl, test) {
    let node = startEl;
    while (node && node !== sheet) {
      if (node.nodeType === 1 && test(node)) return true;
      node = node.parentElement;
    }
    return false;
  }
  function refreshTools() {
    const range = currentRange();
    if (!range) return;
    lastRange = range.cloneRange();
    const el = closestEl(range.startContainer);
    const segments = range.collapsed ? [] : selectionSegments(range);
    const markPressed = (cmd, key) => {
      let total = 0;
      let marked = 0;
      for (const seg of segments) {
        for (const t of seg.tokens) {
          if (t.br) continue;
          const from = Math.max(t.start, seg.start);
          const to = Math.min(t.end, seg.end);
          if (to <= from) continue;
          const slice = t.text.slice(from - t.start, to - t.start).replace(/\s+/g, '');
          if (!slice) continue;
          total += slice.length;
          if (t.marks[key]) marked += slice.length;
        }
      }
      if (total) return marked === total;
      return !!el && selectionHasMark(el, MARK_TESTS[cmd]);
    };
    ['bold', 'italic', 'underline'].forEach((cmd) => {
      const btn = root.querySelector(`[data-cmd="${cmd}"]`);
      if (!btn) return;
      const on = markPressed(cmd, { bold: 'b', italic: 'i', underline: 'u' }[cmd]);
      btn.setAttribute('aria-pressed', String(on));
    });
    const cell = el?.closest('td, th');
    const table = el?.closest('.doc-tbl');
    const inTable = !!(table && sheet.contains(table));
    let block = 'p';
    if (!inTable) {
      const bq = el?.closest('blockquote');
      const hd = el?.closest('h2, h3, h4');
      if (bq && sheet.contains(bq)) block = 'blockquote';
      else if (hd && sheet.contains(hd)) block = 'h2';
    }
    root.querySelectorAll('[data-block]').forEach((b) => {
      const on = !inTable && b.dataset.block === block;
      b.setAttribute('aria-pressed', String(on));
      b.disabled = inTable;
    });
    const a = el?.closest('a');
    linkBtn?.classList.toggle('is-on', !!(a && sheet.contains(a)));
    if (inTable) {
      if (cell && table.contains(cell)) lastCell = cell;
      if (activeTable !== table) showTableBar(table);
      else updateTableBar(table);
    } else if (activeTable) {
      hideTableBar();
    }
  }

  /* ---- popovers ---- */
  function placePop(pop, anchorEl) {
    if (!pop) return;
    pop.hidden = false;
    const r = anchorEl.getBoundingClientRect();
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    const pad = 12;
    let left = Math.min(Math.max(pad, r.left), window.innerWidth - w - pad);
    let top = r.bottom + 8;
    if (top + h > window.innerHeight - pad) top = Math.max(pad, r.top - h - 8);
    pop.style.left = Math.max(pad, left) + 'px';
    pop.style.top = top + 'px';
  }
  const popIsOpen = () => !!(linkPop && !linkPop.hidden) || !!(tblPop && !tblPop.hidden);
  function closePops() {
    if (linkPop) linkPop.hidden = true;
    if (tblPop) tblPop.hidden = true;
    linkBtn?.setAttribute('aria-expanded', 'false');
    tblBtn?.setAttribute('aria-expanded', 'false');
  }

  /* ---- links ---- */
  function showLinkMsg(text) {
    linkMsg.textContent = text;
    linkMsg.hidden = false;
  }
  function openLinkPop(anchorEl) {
    const range = ensureRange();
    linkRange = range ? range.cloneRange() : null;
    const el = range ? closestEl(range.startContainer) : null;
    const a = anchorEl || (el && el.closest('a'));
    linkAnchor = a && sheet.contains(a) ? a : null;
    linkMsg.hidden = true;
    linkMsg.textContent = '';
    linkUrl.value = linkAnchor ? linkAnchor.getAttribute('href') || '' : '';
    if (linkRemoveBtn) linkRemoveBtn.hidden = !linkAnchor;
    placePop(linkPop, anchorEl || linkBtn);
    linkBtn?.setAttribute('aria-expanded', 'true');
    linkUrl.focus();
    linkUrl.select();
  }
  function restoreLinkRange() {
    sheet.focus();
    if (linkRange && sheet.contains(linkRange.startContainer)) focusRange(linkRange.cloneRange());
    else placeCaretAtEnd();
  }
  function unwrapAnchor(a) {
    if (!a || !a.parentNode) return;
    while (a.firstChild) a.parentNode.insertBefore(a.firstChild, a);
    a.remove();
  }
  function finishLink() {
    closePops();
    linkAnchor = null;
    linkRange = null;
    sheet.focus();
    afterEdit();
    refreshTools();
    commitHistory('link');
  }
  function applyLink() {
    const raw = linkUrl.value.trim();
    const url = normalizeUrl(raw);
    if (!raw) {
      if (linkAnchor) {
        restoreLinkRange();
        unwrapAnchor(linkAnchor);
        finishLink();
      } else {
        showLinkMsg('Zadej adresu odkazu.');
        linkUrl.focus();
      }
      return;
    }
    if (!url) {
      showLinkMsg('Zadej platnou adresu: https://…, /cesta nebo #kotva.');
      linkUrl.focus();
      return;
    }
    restoreLinkRange();
    if (linkAnchor && linkAnchor.isConnected) {
      linkAnchor.setAttribute('href', url);
    } else {
      const r = currentRange();
      if (r && !r.collapsed) {
        try {
          document.execCommand('createLink', false, url);
        } catch {}
      } else {
        try {
          document.execCommand('insertHTML', false, `<a href="${escHtml(url)}">${escHtml(url)}</a>`);
        } catch {}
      }
    }
    finishLink();
  }
  function removeLink() {
    restoreLinkRange();
    if (linkAnchor && linkAnchor.isConnected) unwrapAnchor(linkAnchor);
    else {
      try {
        document.execCommand('unlink', false);
      } catch {}
    }
    finishLink();
  }

  /* ---- visual tables ---- */
  const TBL_MAX_R = 5;
  const TBL_MAX_C = 6;
  const gridCells = [];
  if (tblGridEl) {
    for (let r = 1; r <= TBL_MAX_R; r++) {
      for (let c = 1; c <= TBL_MAX_C; c++) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'tbl-cell';
        b.dataset.r = String(r);
        b.dataset.c = String(c);
        b.setAttribute('aria-label', `Tabulka ${r} × ${c}`);
        tblGridEl.appendChild(b);
        gridCells.push({ el: b, r, c });
      }
    }
  }
  function paintGrid(r, c) {
    grid = { r, c };
    for (const g of gridCells) g.el.classList.toggle('on', g.r <= r && g.c <= c);
    if (tblLabelEl) tblLabelEl.textContent = `${r} × ${c} ${c === 1 ? 'buňka' : c >= 2 && c <= 4 ? 'buňky' : 'buněk'}`;
  }
  paintGrid(3, 3);
  function openTblPop() {
    const range = ensureRange();
    savedTableRange = range ? range.cloneRange() : null;
    paintGrid(grid.r || 3, grid.c || 3);
    placePop(tblPop, tblBtn);
    tblBtn?.setAttribute('aria-expanded', 'true');
  }
  function insertTable(rowsCount, colsCount) {
    sheet.focus();
    if (savedTableRange && sheet.contains(savedTableRange.startContainer)) focusRange(savedTableRange.cloneRange());
    else placeCaretAtEnd();
    const range = currentRange();
    const table = document.createElement('table');
    table.className = 'doc-tbl';
    table.dataset.header = '1';
    const cap = document.createElement('caption');
    cap.dataset.empty = '1';
    const tbody = document.createElement('tbody');
    for (let r = 0; r < rowsCount; r++) {
      const tr = document.createElement('tr');
      for (let c = 0; c < colsCount; c++) {
        const cell = makeCell(r === 0 ? 'th' : 'td', r === 0);
        tr.appendChild(cell);
      }
      tbody.appendChild(tr);
    }
    table.append(cap, tbody);
    const trailing = document.createElement('p');
    trailing.innerHTML = '<br>';
    const top = range ? topBlockOf(range) : sheet;
    if (top && top !== sheet && top.tagName === 'P' && top.textContent.trim() === '') top.replaceWith(table, trailing);
    else if (top && top !== sheet) top.after(table, trailing);
    else sheet.append(table, trailing);
    closePops();
    savedTableRange = null;
    afterEdit();
    showTableBar(table);
    const firstBody = table.querySelector('tbody tr:first-child td') || table.querySelector('tbody td') || table.querySelector('td, th');
    focusCell(firstBody);
    refreshTools();
    commitHistory('table');
  }
  function activeCell(table) {
    const range = currentRange();
    const el = range ? closestEl(range.startContainer) : null;
    const cell = el?.closest('td, th');
    if (cell && table.contains(cell)) {
      lastCell = cell;
      return cell;
    }
    if (lastCell && table.contains(lastCell)) return lastCell;
    return table.querySelector('td, th');
  }
  function runTableAction(action) {
    const table = activeTable && activeTable.isConnected ? activeTable : null;
    if (!table) return;
    const cell = activeCell(table);
    const row = cell ? cell.closest('tr') : null;
    const rows = tableRows(table);
    const firstRow = rows[0];
    if (!firstRow) return;
    const header = table.dataset.header === '1';
    const colIndex = cell && row ? Math.max(0, rowCells(row).indexOf(cell)) : 0;
    const colCount = rowCells(firstRow).length;

    if (action === 'row+') {
      const tr = document.createElement('tr');
      for (let c = 0; c < colCount; c++) tr.appendChild(makeCell('td'));
      if (row) row.after(tr);
      else table.querySelector('tbody')?.appendChild(tr);
      afterEdit();
      focusCell(tr.firstElementChild);
    } else if (action === 'row-') {
      if (rows.length <= 1 || !row) return;
      const isHeader = header && row === firstRow;
      const next = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      if (isHeader) {
        table.dataset.header = '0';
        table.querySelectorAll('tr').forEach((tr) =>
          rowCells(tr).forEach((c) => {
            if (c.tagName === 'TH') {
              const td = makeCell('td');
              td.innerHTML = c.innerHTML;
              c.replaceWith(td);
            }
          }),
        );
      }
      afterEdit();
      const targetRow = next && next.isConnected ? next : tableRows(table)[0];
      if (targetRow) {
        const tcs = rowCells(targetRow);
        focusCell(tcs[Math.min(colIndex, tcs.length - 1)] || tcs[0]);
      }
    } else if (action === 'col+') {
      let focusTarget = null;
      rows.forEach((tr, ri) => {
        const cs = rowCells(tr);
        const ref = cs[Math.min(colIndex, cs.length - 1)];
        const isHead = header && ri === 0;
        const nc = makeCell(isHead ? 'th' : 'td', isHead);
        if (ref) ref.after(nc);
        else tr.appendChild(nc);
        if (tr === row) focusTarget = nc;
      });
      afterEdit();
      const fallbackRow = row && row.isConnected ? row : tableRows(table)[0];
      focusCell(focusTarget || (fallbackRow ? rowCells(fallbackRow)[colIndex + 1] : null));
    } else if (action === 'col-') {
      if (colCount <= 1) return;
      rows.forEach((tr) => {
        const cs = rowCells(tr);
        const victim = cs[Math.min(colIndex, cs.length - 1)];
        if (victim) victim.remove();
      });
      afterEdit();
      const targetRow = row && row.isConnected ? row : tableRows(table)[0];
      if (targetRow) {
        const tcs = rowCells(targetRow);
        focusCell(tcs[Math.min(colIndex, tcs.length - 1)] || tcs[0]);
      }
    } else if (action === 'header') {
      const turnOn = !header;
      table.dataset.header = turnOn ? '1' : '0';
      rowCells(firstRow).forEach((c) => {
        const nc = makeCell(turnOn ? 'th' : 'td', turnOn);
        nc.innerHTML = c.innerHTML;
        c.replaceWith(nc);
      });
      afterEdit();
      const tcs = rowCells(firstRow);
      focusCell(tcs[Math.min(colIndex, tcs.length - 1)] || tcs[0]);
    } else if (action === 'del') {
      const next = table.nextElementSibling;
      const prev = table.previousElementSibling;
      table.remove();
      hideTableBar();
      afterEdit();
      const p = next && next.tagName === 'P' ? next : prev && prev.tagName === 'P' ? prev : null;
      if (p) {
        sheet.focus();
        const r = document.createRange();
        r.selectNodeContents(p);
        r.collapse(false);
        focusRange(r);
        lastRange = r.cloneRange();
      } else {
        sheet.focus();
        placeCaretAtEnd();
      }
    }
    refreshTools();
    commitHistory('table');
  }

  /* ---- paste sanitising ---- */
  function styleMarks(el) {
    const marks = {};
    const st = el.style;
    if (!st) return marks;
    const w = st.fontWeight;
    if (w === 'bold' || w === 'bolder' || parseInt(w, 10) >= 600) marks.b = true;
    if (st.fontStyle === 'italic' || st.fontStyle === 'oblique') marks.i = true;
    const td = st.textDecorationLine || st.textDecoration || '';
    if (td.indexOf('underline') !== -1) marks.u = true;
    return marks;
  }
  function wrapTags(inner, marks) {
    let out = inner;
    if (marks.b) out = `<strong>${out}</strong>`;
    if (marks.i) out = `<em>${out}</em>`;
    if (marks.u) out = `<u>${out}</u>`;
    return out;
  }
  function sanitizePasteHtml(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const walk = (node) => {
      let out = '';
      for (const ch of node.childNodes) {
        if (ch.nodeType === 3) {
          out += escHtml((ch.nodeValue || '').replace(/\u00a0/g, ' '));
          continue;
        }
        if (ch.nodeType !== 1) continue;
        const tag = ch.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'META' || tag === 'LINK' || tag === 'TITLE' || tag === 'HEAD' || tag === 'IMG') continue;
        if (tag === 'BR') {
          out += '<br>';
          continue;
        }
        const inner = walk(ch);
        if (tag === 'B' || tag === 'STRONG') out += `<strong>${inner}</strong>`;
        else if (tag === 'I' || tag === 'EM') out += `<em>${inner}</em>`;
        else if (tag === 'U' || tag === 'INS') out += `<u>${inner}</u>`;
        else if (tag === 'A') {
          const href = normalizeUrl(ch.getAttribute('href') || '');
          out += href ? `<a href="${escAttr(href)}">${inner || escHtml(href)}</a>` : inner;
        } else if (tag === 'H2' || tag === 'H3' || tag === 'H4') out += `<h2>${inner}</h2>`;
        else if (tag === 'BLOCKQUOTE') out += `<blockquote>${inner}</blockquote>`;
        else if (tag === 'P' || tag === 'DIV' || tag === 'LI' || /^H[1-6]$/.test(tag)) out += `<p>${inner || '<br>'}</p>`;
        else if (tag === 'TR') out += `<p>${inner || '<br>'}</p>`;
        else if (tag === 'TD' || tag === 'TH') out += inner ? `${inner} ` : '';
        else if (tag === 'SPAN' || tag === 'FONT') out += wrapTags(inner, styleMarks(ch));
        else out += inner;
      }
      return out;
    };
    return walk(tpl.content).trim();
  }
  function insertPlainText(text) {
    const norm = String(text || '').replace(/\r\n?/g, '\n');
    if (!norm) return;
    const html = norm
      .split(/\n{2,}/)
      .map((para) => {
        const lines = para
          .split('\n')
          .map((l) => escHtml(l))
          .join('<br>');
        return `<p>${lines || '<br>'}</p>`;
      })
      .join('');
    try {
      document.execCommand('insertHTML', false, html);
    } catch {}
  }

  /* ---- open / close ---- */
  function configureEditing() {
    try {
      document.execCommand('defaultParagraphSeparator', false, 'p');
      document.execCommand('styleWithCSS', false, false);
    } catch {}
  }
  function openEditor() {
    if (!root.hidden) return;
    sheet.innerHTML = mdToEditorHtml(source ? source.value : '');
    if (titleEl) titleEl.textContent = (titleInput?.value || '').trim() || 'Bez názvu';
    root.hidden = false;
    document.documentElement.classList.add('doc-lock');
    try {
      history.pushState({ mtgEditor: true }, '', location.pathname + location.search + '#editor');
    } catch {}
    placeCaretAtStart();
    configureEditing();
    afterEdit();
    refreshTools();
    resetHistory();
  }
  function hideEditor() {
    if (root.hidden) return;
    stripZwspDom();
    syncSource();
    closePops();
    root.hidden = true;
    document.documentElement.classList.remove('doc-lock');
    hideTableBar();
    openBtn.focus();
  }
  function closeEditor() {
    if (history.state && history.state.mtgEditor) {
      history.back();
    } else {
      if (location.hash === '#editor') {
        try {
          history.replaceState(null, '', location.pathname + location.search);
        } catch {}
      }
      hideEditor();
    }
  }

  /* ---- events ---- */
  openBtn.addEventListener('click', openEditor);

  root.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) e.preventDefault();
  });

  root.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn || !root.contains(btn)) return;
    if (btn.matches('[data-doc-close]')) {
      closeEditor();
      return;
    }
    const gridBtn = btn.closest('.tbl-cell');
    if (gridBtn) {
      insertTable(Number(gridBtn.dataset.r), Number(gridBtn.dataset.c));
      return;
    }
    const cmd = btn.dataset.cmd;
    if (cmd === 'bold' || cmd === 'italic' || cmd === 'underline') {
      applyMark(cmd);
      return;
    }
    if (cmd === 'removeFormat') {
      clearInlineFormat();
      return;
    }
    if (btn.dataset.block) {
      if (btn.disabled) return;
      ensureRange();
      sheet.focus();
      try {
        document.execCommand('formatBlock', false, '<' + btn.dataset.block + '>');
      } catch {}
      afterEdit();
      refreshTools();
      commitHistory('block');
      return;
    }
    if (btn === linkBtn) {
      if (linkPop && !linkPop.hidden) {
        closePops();
        sheet.focus();
        return;
      }
      closePops();
      openLinkPop();
      return;
    }
    if (btn === tblBtn) {
      if (tblPop && !tblPop.hidden) {
        closePops();
        sheet.focus();
        return;
      }
      closePops();
      openTblPop();
      return;
    }
    if (btn.closest('[data-link-apply]')) {
      applyLink();
      return;
    }
    if (btn.closest('[data-link-remove]')) {
      removeLink();
      return;
    }
    const tblAction = btn.closest('[data-tbl]');
    if (tblAction) {
      runTableAction(tblAction.dataset.tbl);
      return;
    }
  });

  tblGridEl?.addEventListener('mouseover', (e) => {
    const b = e.target.closest('.tbl-cell');
    if (b) paintGrid(Number(b.dataset.r), Number(b.dataset.c));
  });
  tblGridEl?.addEventListener('focusin', (e) => {
    const b = e.target.closest('.tbl-cell');
    if (b) paintGrid(Number(b.dataset.r), Number(b.dataset.c));
  });

  linkUrl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyLink();
    }
  });

  sheet.addEventListener('input', afterEdit);
  sheet.addEventListener('compositionstart', () => {
    composing = true;
  });
  sheet.addEventListener('input', (e) => {
    if (composing || e.isComposing) return;
    if (stripZwspDom()) refreshTools();
  });
  sheet.addEventListener('compositionend', () => {
    composing = false;
    if (stripZwspDom()) refreshTools();
    commitHistory('compose');
  });
  sheet.addEventListener('input', (e) => {
    if (composing || e.isComposing) return;
    const type = e.inputType || '';
    if (type === 'insertText') commitHistory('insert', e.data || '');
    else if (type === 'insertReplacementText') commitHistory('replace');
    else if (type.startsWith('delete')) commitHistory('delete');
    else if (type === 'insertFromComposition' || type === 'insertCompositionText') return;
    else commitHistory('other');
  });
  sheet.addEventListener('beforeinput', (e) => {
    if (e.inputType === 'historyUndo') {
      e.preventDefault();
      undoEdit();
    } else if (e.inputType === 'historyRedo') {
      e.preventDefault();
      redoEdit();
    }
  });
  sheet.addEventListener('mousedown', () => {
    stripZwspDom();
  });
  sheet.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a');
    if (!a || !sheet.contains(a)) return;
    e.preventDefault();
    const r = document.createRange();
    r.selectNodeContents(a);
    focusRange(r);
    lastRange = r.cloneRange();
    closePops();
    openLinkPop(a);
  });

  sheet.addEventListener('paste', (e) => {
    const cd = e.clipboardData;
    if (!cd) return;
    e.preventDefault();
    ensureRange();
    const html = cd.getData('text/html');
    const text = cd.getData('text/plain') || '';
    if (html) {
      const clean = sanitizePasteHtml(html);
      if (clean) {
        try {
          document.execCommand('insertHTML', false, clean);
        } catch {}
        stripZwspDom();
        afterEdit();
        commitHistory('paste');
        return;
      }
    }
    if (text) {
      insertPlainText(text);
      stripZwspDom();
      afterEdit();
      commitHistory('paste');
    }
  });

  sheet.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      if (e.isComposing) return;
      const range = currentRange();
      if (!range) return;
      const el = closestEl(range.startContainer);
      const cap = el && el.closest('caption');
      if (cap && sheet.contains(cap)) {
        e.preventDefault();
        return;
      }
      const cell = el && el.closest('td, th');
      if (cell && sheet.contains(cell)) return;
      if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      insertPlainParagraphBreak();
      commitHistory('paragraph');
      return;
    }
    if (e.key !== 'Tab') {
      if (/^(Arrow|Home|End|Page|Backspace|Delete)/.test(e.key)) stripZwspDom();
      return;
    }
    stripZwspDom();
    const range = currentRange();
    if (!range) return;
    const el = closestEl(range.startContainer);
    const cap = el && el.closest('caption');
    const table = el && el.closest('.doc-tbl');
    if (!table || !sheet.contains(table)) return;
    if (cap) {
      e.preventDefault();
      focusCell(table.querySelector('th, td'));
      return;
    }
    const cell = el.closest('td, th');
    if (!cell || !sheet.contains(cell)) return;
    e.preventDefault();
    const cells = Array.from(table.querySelectorAll('th, td'));
    const idx = cells.indexOf(cell);
    if (e.shiftKey) {
      if (idx > 0) focusCell(cells[idx - 1]);
      else focusCell(table.querySelector('caption'));
      return;
    }
    if (idx < cells.length - 1) {
      focusCell(cells[idx + 1]);
      return;
    }
    const tr = document.createElement('tr');
    const colCount = rowCells(tableRows(table)[0]).length || 1;
    for (let c = 0; c < colCount; c++) tr.appendChild(makeCell('td'));
    table.querySelector('tbody')?.appendChild(tr);
    afterEdit();
    focusCell(tr.firstElementChild);
    refreshTools();
    commitHistory('table');
  });

  root.addEventListener('keydown', (e) => {
    if (root.hidden || e.isComposing) return;
    const t = e.target;
    if (t && t.closest && t.closest('input, textarea, .doc-pop')) return;
    const hist = historyShortcutFor(e);
    if (hist) {
      e.preventDefault();
      if (hist === 'undo') undoEdit();
      else redoEdit();
      return;
    }
    const shortcut = shortcutFor(e);
    if (!shortcut) return;
    e.preventDefault();
    if (shortcut === 'link') {
      if (linkPop && !linkPop.hidden) {
        closePops();
        sheet.focus();
      } else {
        closePops();
        openLinkPop();
      }
      return;
    }
    if (shortcut === 'clear') {
      clearInlineFormat();
      return;
    }
    applyMark(shortcut);
  });

  document.addEventListener('selectionchange', () => {
    if (root.hidden) return;
    const range = currentRange();
    if (range) refreshTools();
    syncHistorySelection();
  });

  document.addEventListener(
    'keydown',
    (e) => {
      if (root.hidden) return;
      if (e.key === 'Escape' && popIsOpen()) {
        e.preventDefault();
        e.stopPropagation();
        closePops();
        sheet.focus();
      }
    },
    true,
  );

  document.addEventListener(
    'pointerdown',
    (e) => {
      if (root.hidden || !popIsOpen()) return;
      if (e.target.closest('.doc-pop') || e.target.closest('[data-doc-link]') || e.target.closest('[data-doc-table]')) return;
      closePops();
    },
    true,
  );

  window.addEventListener('resize', () => {
    if (!root.hidden && popIsOpen()) closePops();
  });
  docScroll?.addEventListener('scroll', () => {
    if (popIsOpen()) closePops();
  }, { passive: true });

  window.addEventListener('popstate', () => {
    if (history.state && history.state.mtgEditor) {
      if (root.hidden) {
        root.hidden = false;
        document.documentElement.classList.add('doc-lock');
        sheet.focus();
        refreshTools();
      }
    } else if (!root.hidden) {
      hideEditor();
    }
  });
})();

/* ---------- Redakce: confirmation popup ---------- */
(function setupConfirm() {
  const modal = $('[data-confirm-modal]');
  if (!modal) return;
  const box = modal.querySelector('.confirm-box');
  const labelEl = modal.querySelector('[data-confirm-label]');
  const titleEl = modal.querySelector('[data-confirm-title]');
  const textEl = modal.querySelector('[data-confirm-text]');
  const okBtn = modal.querySelector('[data-confirm-ok]');
  const cancelBtn = modal.querySelector('[data-confirm-cancel]');
  if (!box || !okBtn || !cancelBtn) return;
  let pendingForm = null;
  let lastFocus = null;
  const isOpen = () => modal.classList.contains('is-open');

  const open = (form) => {
    pendingForm = form;
    lastFocus = document.activeElement;
    const danger = form.dataset.confirm === 'danger';
    box.dataset.kind = danger ? 'danger' : 'publish';
    if (labelEl) labelEl.textContent = danger ? 'Smazání' : 'Zveřejnění';
    if (titleEl) titleEl.textContent = form.dataset.confirmTitle || 'Potvrdit akci?';
    if (textEl) textEl.textContent = form.dataset.confirmText || '';
    okBtn.textContent = form.dataset.confirmLabel || 'Potvrdit';
    okBtn.classList.toggle('danger', danger);
    okBtn.classList.toggle('blue', !danger);
    modal.classList.add('is-open');
    document.documentElement.classList.add('crop-lock');
    cancelBtn.focus();
  };

  const close = (restore = true) => {
    modal.classList.remove('is-open');
    document.documentElement.classList.remove('crop-lock');
    pendingForm = null;
    if (restore) lastFocus?.focus?.();
  };

  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement) || !form.dataset.confirm) return;
    e.preventDefault();
    open(form);
  });

  okBtn.addEventListener('click', () => {
    const form = pendingForm;
    if (!form) return;
    close(false);
    form.submit();
  });

  cancelBtn.addEventListener('click', () => close());
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  document.addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === 'Tab') {
      const items = [cancelBtn, okBtn];
      const i = items.indexOf(document.activeElement);
      e.preventDefault();
      items[(i + (e.shiftKey ? items.length - 1 : 1)) % items.length].focus();
    }
  });
})();
