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
  let request = null; // pending promise resolver for inline article images
  let freeMode = false; // inline images keep any aspect ratio they crop to
  const cropTitleEl = modal.querySelector('.crop-head h2');
  const cropTextEl = modal.querySelector('.crop-head p');
  const chromeDefaults = {
    title: cropTitleEl ? cropTitleEl.textContent : '',
    text: cropTextEl ? cropTextEl.textContent : '',
    cancel: cancelBtn ? cancelBtn.textContent : '',
    apply: applyBtn ? applyBtn.textContent : '',
  };
  const setCropChrome = (free) => {
    if (cropTitleEl) cropTitleEl.textContent = free ? 'Oříznout obrázek' : chromeDefaults.title;
    if (cropTextEl) {
      cropTextEl.textContent = free
        ? 'Volitelné. Tažením posuneš výřez a tažením za roh ho zmenšíš. Bez potvrzení se vloží celý obrázek.'
        : chromeDefaults.text;
    }
    if (cancelBtn) cancelBtn.textContent = free ? 'Bez oříznutí' : chromeDefaults.cancel;
    if (applyBtn) applyBtn.textContent = free ? 'Použít výřez' : chromeDefaults.apply;
  };
  const cleanupRequest = () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = '';
    loaded = false;
    crop = null;
    img.removeAttribute('src');
  };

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
    const free = !!(request && freeMode);
    stage.classList.toggle('is-free', free);
    setCropChrome(free);
    if (!crop) {
      if (free) {
        crop = { x: 0, y: 0, w: 1, h: 1 };
      } else {
        const k = kFactor();
        const w = Math.min(1, 1 / k);
        crop = { x: (1 - w) / 2, y: (1 - w * k) / 2, w, h: w * k };
      }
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
    if (request) {
      const req = request;
      const result = { x: crop.x, y: crop.y, w: crop.w, h: crop.h };
      request = null;
      freeMode = false;
      modal.hidden = true;
      document.documentElement.classList.remove('crop-lock');
      cleanupRequest();
      req.resolve(result);
      return;
    }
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
    if (request && freeMode) {
      const freeMaxW = west ? ax : 1 - ax;
      const freeMaxH = north ? ay : 1 - ay;
      drag((e) => {
        const r = stage.getBoundingClientRect();
        const p = stagePointer(e);
        const minW = Math.min(freeMaxW, 24 / Math.max(1, r.width));
        const minH = Math.min(freeMaxH, 24 / Math.max(1, r.height));
        const w = clamp(west ? ax - p.x : p.x - ax, minW, freeMaxW);
        const h = clamp(north ? ay - p.y : p.y - ay, minH, freeMaxH);
        crop.w = w;
        crop.h = h;
        crop.x = west ? ax - w : ax;
        crop.y = north ? ay - h : ay;
        paint();
      });
      return;
    }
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
    if (request) {
      const req = request;
      request = null;
      freeMode = false;
      closeModal();
      cleanupRequest();
      req.resolve(null);
      return;
    }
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
  // Free-ratio crop for images in the article body. Resolves a normalized crop or null (whole image).
  window.__mtgCrop = {
    open(file, opts = {}) {
      return new Promise((resolve) => {
        if (request) {
          resolve(null);
          return;
        }
        if (!file || !checkFile(file)) {
          resolve({ error: 'Soubor nejde použít.' });
          return;
        }
        request = { resolve };
        freeMode = opts.free !== false;
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = URL.createObjectURL(file);
        loaded = false;
        crop = null;
        img.onload = () => {
          if (!request) return;
          loaded = true;
          crop = null;
          openModal();
        };
        img.onerror = () => {
          const req = request;
          request = null;
          freeMode = false;
          cleanupRequest();
          if (req) req.resolve({ error: 'Tento soubor se nepodařilo načíst jako obrázek.' });
        };
        img.src = objectUrl;
      });
    },
  };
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
  const chartPop = root.querySelector('[data-chartpop]');
  const chartBtn = root.querySelector('[data-doc-chart]');
  const chartBar = root.querySelector('[data-chartbar]');
  const chartCaptionInput = root.querySelector('[data-chart-caption]');
  const chartDataInput = root.querySelector('[data-chart-data]');
  const chartMsg = root.querySelector('[data-chart-msg]');
  const chartTypeBtns = Array.from(root.querySelectorAll('[data-chart-type]'));
  const chartPopLabel = root.querySelector('[data-chart-pop-label]');
  const chartApplyBtn = root.querySelector('[data-chart-apply]');
  const chartDonutWrap = root.querySelector('[data-chart-donut-wrap]');
  const chartDonutInput = root.querySelector('[data-chart-donut]');
  const chartFileInput = root.querySelector('[data-chart-file]');
  const imagePop = root.querySelector('[data-imagepop]');
  const imageBtn = root.querySelector('[data-doc-image]');
  const imageBar = root.querySelector('[data-imagebar]');
  const imageFileInput = root.querySelector('[data-image-file]');
  const imagePickLabel = root.querySelector('[data-image-pick-label]');
  const imageCropState = root.querySelector('[data-image-crop-state]');
  const imageCropBtn = root.querySelector('[data-image-crop]');
  const imageCaptionInput = root.querySelector('[data-image-caption]');
  const imageMsg = root.querySelector('[data-image-msg]');
  const imageApplyBtn = root.querySelector('[data-image-apply]');
  const defPop = root.querySelector('[data-defpop]');
  const defBtn = root.querySelector('[data-doc-def]');
  const defTermEl = root.querySelector('[data-def-term]');
  const defText = root.querySelector('[data-def-text]');
  const defMsg = root.querySelector('[data-def-msg]');
  const defApplyBtn = root.querySelector('[data-def-apply]');
  const defRegenBtn = root.querySelector('[data-def-regen]');
  const defRemoveBtn = root.querySelector('[data-def-remove]');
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
  function escDef(s) {
    return String(s)
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\\/g, '\\\\')
      .replace(/\{/g, '\\{')
      .replace(/\}/g, '\\}');
  }
  function isSitePath(t) {
    return t.startsWith('#') || (t.startsWith('/') && !t.startsWith('//') && !t.startsWith('/\\'));
  }
  function safeUrl(url) {
    const t = String(url).trim();
    if (/^https?:\/\//i.test(t) || /^mailto:/i.test(t)) return t;
    if (isSitePath(t)) return t;
    return '';
  }
  function normalizeUrl(v) {
    const t = String(v || '').trim();
    if (!t || /\s/.test(t)) return '';
    if (/^(https?:|mailto:)/i.test(t)) return t;
    if (isSitePath(t)) return t;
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
        const dm = /^\[((?:\\.|[^\]\\])*)\]\{((?:\\.|[^\\}])*)\}/.exec(src.slice(i));
        if (dm) {
          const def = dm[2].replace(/\\(.)/g, '$1').replace(/\s+/g, ' ').trim();
          if (def) {
            flush();
            tokens.push({
              html: `<span class="term-def" data-def="${escAttr(def)}" tabindex="0">${mdInline(dm[1])}</span>`,
            });
            i += dm[0].length;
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
      const chartHeader = /^graf:\s*([^|]*)(?:\|\s*(.*))?$/i.exec(s);
      if (chartHeader) {
        const rows = [];
        while (i + 1 < lines.length && lines[i + 1].trim().startsWith('|')) {
          i++;
          rows.push(splitRow(lines[i].trim()));
        }
        const spec = chartSpecFromCells(chartHeader[1] || '', (chartHeader[2] || '').trim(), rows);
        if (spec) out.push(chartFigureHtml(spec));
        continue;
      }
      if (/^obr[áa]zek:/i.test(s)) {
        const rest = s.replace(/^obr[áa]zek:\s*/i, '');
        const bar = rest.indexOf('|');
        const src = (bar === -1 ? rest : rest.slice(0, bar)).trim();
        const alt = (bar === -1 ? '' : rest.slice(bar + 1)).trim();
        if (safeImageSrc(src)) out.push(imageHtmlFromData(src, alt));
        else out.push(`<p>${mdInline(s)}</p>`);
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
      if (tag === 'SPAN' && child.classList && child.classList.contains('term-def')) {
        const def = escDef(child.getAttribute('data-def') || '');
        const label = inlineMd(child);
        if (def) {
          const [lead, core, trail] = splitEdgeWs(label);
          out += core ? `${lead}[${core}]{${def}}${trail}` : label;
        } else out += label;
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

  /* ---- charts ---- */
  const CHART_TYPES = ['column', 'bar', 'line', 'pie'];
  const CHART_TYPE_LABELS = { column: 'Sloupcový', bar: 'Vodorovný', line: 'Čárový', pie: 'Koláčový' };
  const CHART_DEFAULT_DATA = 'Leden | 12\nÚnor | 18\nBřezen | 9\nDuben | 15';
  let chartTypeState = 'column';
  let chartEditing = null;
  let chartOriginalSpec = null;
  let savedChartRange = null;
  let activeChart = null;

  function chartKindLabel(spec) {
    if (spec.type === 'pie') return spec.donut ? 'Prstencový graf' : 'Koláčový graf';
    return (CHART_TYPE_LABELS[spec.type] || 'Sloupcový') + ' graf';
  }
  function chartToken(spec) {
    return spec.type === 'pie' && spec.donut ? 'donut' : spec.type;
  }
  function parseChartTypeToken(token) {
    const t = String(token || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const map = {
      column: { type: 'column', donut: false },
      sloupce: { type: 'column', donut: false },
      sloupcovy: { type: 'column', donut: false },
      bar: { type: 'bar', donut: false },
      pruhy: { type: 'bar', donut: false },
      pruhovy: { type: 'bar', donut: false },
      vodorovny: { type: 'bar', donut: false },
      line: { type: 'line', donut: false },
      cara: { type: 'line', donut: false },
      carovy: { type: 'line', donut: false },
      spojnicovy: { type: 'line', donut: false },
      pie: { type: 'pie', donut: false },
      kolac: { type: 'pie', donut: false },
      kolacovy: { type: 'pie', donut: false },
      vysecovy: { type: 'pie', donut: false },
      donut: { type: 'pie', donut: true },
      prstenec: { type: 'pie', donut: true },
      prstencovy: { type: 'pie', donut: true },
    };
    return map[t] || null;
  }
  function parseChartNumber(raw) {
    const cleaned = String(raw || '')
      .replace(/[\s\u00a0]/g, '')
      .replace(',', '.');
    if (!/^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/.test(cleaned)) return null;
    const n = Number(cleaned);
    if (!Number.isFinite(n)) return null;
    return Math.round(n * 1e6) / 1e6;
  }
  function chartSpecFromCells(token, caption, cells) {
    const header = parseChartTypeToken(token);
    if (!header) return null;
    const maxRows = header.type === 'pie' ? 12 : 24;
    const labels = [];
    const values = [];
    for (const cell of cells) {
      if (labels.length >= maxRows) break;
      const label = String(cell[0] || '')
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 60);
      const value = parseChartNumber(String(cell[1] || ''));
      if (!label || value === null) continue;
      if (header.type === 'pie' && value < 0) continue;
      labels.push(label);
      values.push(value);
    }
    if (!labels.length) return null;
    return {
      type: header.type,
      donut: header.type === 'pie' && header.donut,
      caption: String(caption || '')
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 120),
      labels,
      values,
    };
  }
  function normalizeChartSpec(spec) {
    if (!spec || typeof spec !== 'object') return null;
    if (!CHART_TYPES.includes(spec.type)) return null;
    const labels = Array.isArray(spec.labels) ? spec.labels : [];
    const values = Array.isArray(spec.values) ? spec.values : [];
    const cells = [];
    const n = Math.min(labels.length, values.length);
    for (let i = 0; i < n; i++) {
      const label = typeof labels[i] === 'string' ? labels[i] : '';
      const value = typeof values[i] === 'number' && Number.isFinite(values[i]) ? values[i] : NaN;
      if (!label.trim() || !Number.isFinite(value)) continue;
      cells.push([label, value]);
    }
    return chartSpecFromCells(
      spec.type === 'pie' && spec.donut ? 'donut' : spec.type,
      typeof spec.caption === 'string' ? spec.caption : '',
      cells,
    );
  }
  function chartFromEl(el) {
    if (!el || !el.dataset || !el.dataset.chart) return null;
    try {
      return normalizeChartSpec(JSON.parse(el.dataset.chart));
    } catch {
      return null;
    }
  }
  function fmtChartNumber(n) {
    const rounded = Math.round(Math.abs(n) * 100) / 100;
    const parts = String(rounded).split('.');
    const grouped = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
    return (n < 0 ? '\u2212' : '') + (parts[1] ? grouped + ',' + parts[1] : grouped);
  }
  function chartCut(s, max) {
    const t = String(s || '').trim();
    if (t.length <= max) return t;
    return t.slice(0, Math.max(1, max - 1)).trimEnd() + '…';
  }
  function chartNiceStep(range, target) {
    const raw = range / target;
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / pow;
    const mult = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return mult * pow;
  }
  function chartFrame(values) {
    const dMin = Math.min(...values);
    const dMax = Math.max(...values);
    const lo = Math.min(0, dMin);
    let hi = Math.max(0, dMax);
    if (hi === lo) hi = lo + 1;
    const step = chartNiceStep(hi - lo, 4);
    const niceLo = Math.floor(lo / step + 1e-9) * step;
    const niceHi = Math.ceil(hi / step - 1e-9) * step;
    const ticks = [];
    for (let v = niceLo, guard = 0; v <= niceHi + step * 0.001 && guard < 30; v += step, guard++) {
      ticks.push(Math.round(v / step) * step);
    }
    return { lo: niceLo, hi: niceHi, ticks };
  }
  function chartGridLine(x1, y1, x2, y2, strong) {
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--edge)" stroke-opacity="${strong ? '.5' : '.16'}" stroke-width="${strong ? 1.5 : 1}"/>`;
  }
  function chartTickText(x, y, anchor, value) {
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" font-size="11" font-weight="600" fill="var(--ink)" opacity=".62">${escHtml(fmtChartNumber(value))}</text>`;
  }
  function chartWrapper(spec, width, height, inner) {
    const label = spec.caption ? `${chartKindLabel(spec)}: ${spec.caption}` : chartKindLabel(spec);
    return `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escHtml(label)}" xmlns="http://www.w3.org/2000/svg" font-family="var(--mono)"><title>${escHtml(label)}</title>${inner}</svg>`;
  }
  function chartColumnSvg(spec) {
    const W = 720;
    const H = 400;
    const padL = 56;
    const padR = 20;
    const padT = 32;
    const n = spec.values.length;
    const slot = (W - padL - padR) / n;
    const narrow = slot < 46;
    const padB = narrow ? 78 : 60;
    const plotH = H - padT - padB;
    const frame = chartFrame(spec.values);
    const X = (i) => padL + slot * (i + 0.5);
    const Y = (v) => padT + plotH * ((frame.hi - v) / (frame.hi - frame.lo));
    const y0 = Y(0);
    const parts = [];
    for (const t of frame.ticks) {
      const y = Y(t);
      const strong = t === 0 && frame.lo < 0;
      parts.push(chartGridLine(padL, y, W - padR, y, strong));
      parts.push(chartTickText(padL - 10, y + 4, 'end', t));
    }
    const bw = Math.min(62, Math.max(3, slot * 0.6));
    const showValues = n <= 12;
    spec.values.forEach((v, i) => {
      const x = X(i) - bw / 2;
      const top = Math.min(Y(v), y0);
      const h = Math.abs(Y(v) - y0);
      parts.push(`<g><title>${escHtml(spec.labels[i])}: ${escHtml(fmtChartNumber(v))}</title>`);
      if (h > 0.2) {
        parts.push(
          `<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" fill="var(--blue)"/>`,
        );
        if (showValues) {
          const ty = v >= 0 ? top - 7 : top + h + 14;
          parts.push(
            `<text x="${X(i).toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ink)">${escHtml(fmtChartNumber(v))}</text>`,
          );
        }
      }
      parts.push('</g>');
    });
    const labY = H - padB + (narrow ? 18 : 24);
    const maxLen = n <= 6 ? 14 : 11;
    spec.labels.forEach((label, i) => {
      const text = escHtml(chartCut(label, maxLen));
      const x = X(i);
      if (narrow) {
        parts.push(
          `<text x="${(x + 5).toFixed(1)}" y="${labY}" text-anchor="end" font-size="11" font-weight="600" fill="var(--ink)" opacity=".72" transform="rotate(-38 ${(x + 5).toFixed(1)} ${labY})">${text}</text>`,
        );
      } else {
        parts.push(
          `<text x="${x.toFixed(1)}" y="${labY}" text-anchor="middle" font-size="11" font-weight="600" fill="var(--ink)" opacity=".72">${text}</text>`,
        );
      }
    });
    return chartWrapper(spec, W, H, parts.join(''));
  }
  function chartLineSvg(spec) {
    const W = 720;
    const H = 400;
    const padL = 56;
    const padR = 20;
    const padT = 32;
    const n = spec.values.length;
    const slot = (W - padL - padR) / n;
    const narrow = slot < 46;
    const padB = narrow ? 78 : 60;
    const plotH = H - padT - padB;
    const frame = chartFrame(spec.values);
    const X = (i) => padL + slot * (i + 0.5);
    const Y = (v) => padT + plotH * ((frame.hi - v) / (frame.hi - frame.lo));
    const y0 = Y(0);
    const parts = [];
    for (const t of frame.ticks) {
      const y = Y(t);
      const strong = t === 0 && frame.lo < 0;
      parts.push(chartGridLine(padL, y, W - padR, y, strong));
      parts.push(chartTickText(padL - 10, y + 4, 'end', t));
    }
    const pts = spec.values.map((v, i) => ({ x: X(i), y: Y(v), v }));
    if (pts.length > 1) {
      const line = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      const area = `${pts[0].x.toFixed(1)},${y0.toFixed(1)} ${line} ${pts[pts.length - 1].x.toFixed(1)},${y0.toFixed(1)}`;
      parts.push(`<polygon points="${area}" fill="var(--blue)" fill-opacity=".1"/>`);
      parts.push(
        `<polyline points="${line}" fill="none" stroke="var(--blue)" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>`,
      );
    }
    const showValues = n <= 12;
    pts.forEach((p, i) => {
      parts.push(`<g><title>${escHtml(spec.labels[i])}: ${escHtml(fmtChartNumber(p.v))}</title>`);
      parts.push(
        `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.8" fill="var(--paper)" stroke="var(--blue)" stroke-width="3"/>`,
      );
      if (showValues) {
        parts.push(
          `<text x="${p.x.toFixed(1)}" y="${(p.y - 12).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ink)">${escHtml(fmtChartNumber(p.v))}</text>`,
        );
      }
      parts.push('</g>');
    });
    const labY = H - padB + (narrow ? 18 : 24);
    const maxLen = n <= 6 ? 14 : 11;
    spec.labels.forEach((label, i) => {
      const text = escHtml(chartCut(label, maxLen));
      const x = X(i);
      if (narrow) {
        parts.push(
          `<text x="${(x + 5).toFixed(1)}" y="${labY}" text-anchor="end" font-size="11" font-weight="600" fill="var(--ink)" opacity=".72" transform="rotate(-38 ${(x + 5).toFixed(1)} ${labY})">${text}</text>`,
        );
      } else {
        parts.push(
          `<text x="${x.toFixed(1)}" y="${labY}" text-anchor="middle" font-size="11" font-weight="600" fill="var(--ink)" opacity=".72">${text}</text>`,
        );
      }
    });
    return chartWrapper(spec, W, H, parts.join(''));
  }
  function chartBarSvg(spec) {
    const W = 720;
    const n = spec.values.length;
    const rowH = n <= 5 ? 48 : n <= 8 ? 38 : n <= 12 ? 30 : 24;
    const padT = 16;
    const padB = 34;
    const padL = 148;
    const padR = 72;
    const H = padT + n * rowH + padB;
    const plotW = W - padL - padR;
    const frame = chartFrame(spec.values);
    const X = (v) => padL + plotW * ((v - frame.lo) / (frame.hi - frame.lo));
    const x0 = X(0);
    const barH = Math.min(26, Math.max(8, rowH * 0.56));
    const parts = [];
    for (const t of frame.ticks) {
      const x = X(t);
      const strong = t === 0 && frame.lo < 0;
      parts.push(chartGridLine(x, padT, x, padT + n * rowH, strong));
      parts.push(chartTickText(x, H - 12, 'middle', t));
    }
    spec.values.forEach((v, i) => {
      const cy = padT + rowH * (i + 0.5);
      const y = cy - barH / 2;
      const bx = Math.min(x0, X(v));
      const bw = Math.abs(X(v) - x0);
      parts.push(
        `<text x="${padL - 12}" y="${(cy + 4).toFixed(1)}" text-anchor="end" font-size="12" font-weight="600" fill="var(--ink)">${escHtml(chartCut(spec.labels[i], 17))}</text>`,
      );
      parts.push(`<g><title>${escHtml(spec.labels[i])}: ${escHtml(fmtChartNumber(v))}</title>`);
      if (bw > 0.2) {
        parts.push(
          `<rect x="${bx.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${barH.toFixed(1)}" fill="var(--blue)"/>`,
        );
        const label = escHtml(fmtChartNumber(v));
        if (v >= 0) {
          parts.push(
            `<text x="${Math.min(X(v) + 8, W - 4).toFixed(1)}" y="${(cy + 4).toFixed(1)}" font-size="11" font-weight="700" fill="var(--ink)">${label}</text>`,
          );
        } else if (bw > 46) {
          parts.push(
            `<text x="${(X(v) + 8).toFixed(1)}" y="${(cy + 4).toFixed(1)}" font-size="11" font-weight="700" fill="var(--paper)">${label}</text>`,
          );
        } else {
          parts.push(
            `<text x="${(x0 + 8).toFixed(1)}" y="${(cy + 4).toFixed(1)}" font-size="11" font-weight="700" fill="var(--ink)">${label}</text>`,
          );
        }
      }
      parts.push('</g>');
    });
    return chartWrapper(spec, W, H, parts.join(''));
  }
  function chartPieSvg(spec) {
    const W = 720;
    const H = 320;
    const cx = 160;
    const cy = 160;
    const R = 118;
    const RIN = spec.donut ? 72 : 0;
    const parts = [];
    const entries = spec.labels
      .map((label, i) => ({ label, value: Math.max(0, spec.values[i] || 0) }))
      .filter((e) => e.value > 0);
    const total = entries.reduce((sum, e) => sum + e.value, 0);
    if (total <= 0) {
      return chartWrapper(
        spec,
        W,
        H,
        `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="14" font-weight="600" fill="var(--ink)" opacity=".6">Žádná data k zobrazení</text>`,
      );
    }
    const f = (v) => v.toFixed(2);
    let angle = -Math.PI / 2;
    entries.forEach((e, i) => {
      const frac = e.value / total;
      const a1 = angle + frac * Math.PI * 2;
      const fill = `var(--chart-${(i % 6) + 1})`;
      const pct = Math.round(frac * 100);
      parts.push(`<g><title>${escHtml(e.label)}: ${escHtml(fmtChartNumber(e.value))} (${pct} %)</title>`);
      if (frac >= 0.9999) {
        if (RIN > 0) {
          const d = `M ${f(cx)} ${f(cy - R)} A ${R} ${R} 0 1 1 ${f(cx)} ${f(cy + R)} A ${R} ${R} 0 1 1 ${f(cx)} ${f(cy - R)} Z M ${f(cx)} ${f(cy - RIN)} A ${RIN} ${RIN} 0 1 1 ${f(cx)} ${f(cy + RIN)} A ${RIN} ${RIN} 0 1 1 ${f(cx)} ${f(cy - RIN)} Z`;
          parts.push(`<path d="${d}" fill="${fill}" fill-rule="evenodd" stroke="var(--paper)" stroke-width="3"/>`);
        } else {
          parts.push(`<circle cx="${cx}" cy="${cy}" r="${R}" fill="${fill}" stroke="var(--paper)" stroke-width="3"/>`);
        }
      } else {
        const ox0 = cx + Math.cos(angle) * R;
        const oy0 = cy + Math.sin(angle) * R;
        const ox1 = cx + Math.cos(a1) * R;
        const oy1 = cy + Math.sin(a1) * R;
        const large = frac > 0.5 ? 1 : 0;
        let d;
        if (RIN > 0) {
          const ix0 = cx + Math.cos(angle) * RIN;
          const iy0 = cy + Math.sin(angle) * RIN;
          const ix1 = cx + Math.cos(a1) * RIN;
          const iy1 = cy + Math.sin(a1) * RIN;
          d = `M ${f(ox0)} ${f(oy0)} A ${R} ${R} 0 ${large} 1 ${f(ox1)} ${f(oy1)} L ${f(ix1)} ${f(iy1)} A ${RIN} ${RIN} 0 ${large} 0 ${f(ix0)} ${f(iy0)} Z`;
        } else {
          d = `M ${f(cx)} ${f(cy)} L ${f(ox0)} ${f(oy0)} A ${R} ${R} 0 ${large} 1 ${f(ox1)} ${f(oy1)} Z`;
        }
        parts.push(`<path d="${d}" fill="${fill}" stroke="var(--paper)" stroke-width="3" stroke-linejoin="round"/>`);
      }
      parts.push('</g>');
      angle = a1;
    });
    if (RIN > 0) {
      parts.push(
        `<text x="${cx}" y="${cy + 2}" text-anchor="middle" font-size="24" font-weight="800" font-family="var(--sans)" letter-spacing="-.02em" fill="var(--ink)">${escHtml(fmtChartNumber(total))}</text>`,
      );
      parts.push(
        `<text x="${cx}" y="${cy + 22}" text-anchor="middle" font-size="10" font-weight="700" letter-spacing=".08em" fill="var(--ink)" opacity=".6">CELKEM</text>`,
      );
    }
    const twoCol = entries.length > 8;
    const rowsPerCol = twoCol ? Math.ceil(entries.length / 2) : entries.length;
    const rowH = Math.min(30, Math.max(18, 264 / Math.max(1, rowsPerCol)));
    const top = cy - (rowsPerCol * rowH) / 2 + rowH / 2;
    entries.forEach((e, i) => {
      const col = twoCol ? Math.floor(i / rowsPerCol) : 0;
      const row = twoCol ? i % rowsPerCol : i;
      const lx = twoCol ? (col === 0 ? 312 : 516) : 336;
      const ly = top + row * rowH;
      const pct = Math.round((e.value / total) * 100);
      const label = escHtml(chartCut(e.label, twoCol ? 10 : 28));
      parts.push(
        `<rect x="${lx}" y="${(ly - 11).toFixed(1)}" width="12" height="12" fill="var(--chart-${(i % 6) + 1})"/>`,
      );
      parts.push(
        `<text x="${lx + 20}" y="${ly.toFixed(1)}" font-size="${twoCol ? 11 : 12}" font-weight="600" font-family="var(--sans)" fill="var(--ink)">${label} <tspan font-family="var(--mono)" font-size="10.5" font-weight="600" opacity=".62">${pct}\u00a0%</tspan></text>`,
      );
    });
    return chartWrapper(spec, W, H, parts.join(''));
  }
  function chartSvg(spec) {
    if (spec.type === 'bar') return chartBarSvg(spec);
    if (spec.type === 'line') return chartLineSvg(spec);
    if (spec.type === 'pie') return chartPieSvg(spec);
    return chartColumnSvg(spec);
  }
  function chartFigureHtml(spec) {
    const head = `<div class="doc-chart-head"><span class="doc-chart-kind">Graf · ${escHtml(chartKindLabel(spec))}</span>${spec.caption ? `<strong class="doc-chart-title">${escHtml(spec.caption)}</strong>` : ''}</div>`;
    return `<figure class="doc-chart" contenteditable="false" data-chart-kind="${chartToken(spec)}" data-chart="${escAttr(JSON.stringify(spec))}">${head}<div class="doc-chart-canvas">${chartSvg(spec)}</div></figure>`;
  }
  function chartToLines(spec) {
    const lines = [`Graf: ${chartToken(spec)}${spec.caption ? ' | ' + spec.caption : ''}`];
    spec.labels.forEach((label, idx) => {
      lines.push(`| ${String(label).replace(/\|/g, '\\|')} | ${spec.values[idx]} |`);
    });
    return lines;
  }
  function paintChart(fig, spec) {
    if (!fig || !spec) return;
    fig.dataset.chart = JSON.stringify(spec);
    fig.dataset.chartKind = chartToken(spec);
    const head = `<div class="doc-chart-head"><span class="doc-chart-kind">Graf · ${escHtml(chartKindLabel(spec))}</span>${spec.caption ? `<strong class="doc-chart-title">${escHtml(spec.caption)}</strong>` : ''}</div>`;
    fig.innerHTML = `${head}<div class="doc-chart-canvas">${chartSvg(spec)}</div>`;
    updateChartBar(fig);
  }
  function updateChartBar(fig) {
    if (!chartBar || !fig) return;
    const label = chartBar.querySelector('[data-chartbar-label]');
    const spec = chartFromEl(fig);
    if (label && spec) label.textContent = chartKindLabel(spec);
  }
  function setActiveChart(fig) {
    const next = fig && fig.isConnected ? fig : null;
    if (activeChart === next) {
      if (next) updateChartBar(next);
      return;
    }
    if (activeChart) activeChart.classList.remove('is-active');
    activeChart = next;
    if (activeChart) activeChart.classList.add('is-active');
    if (chartBar) chartBar.hidden = !activeChart;
    if (activeChart) updateChartBar(activeChart);
  }
  function focusParagraphEnd(p) {
    if (!p) return;
    sheet.focus();
    const r = document.createRange();
    r.selectNodeContents(p);
    r.collapse(false);
    focusRange(r);
    lastRange = r.cloneRange();
  }
  function showChartMsg(text, info = false) {
    if (!chartMsg) return;
    chartMsg.textContent = text;
    chartMsg.hidden = false;
    chartMsg.classList.toggle('is-info', !!info);
  }
  function hideChartMsg() {
    if (!chartMsg) return;
    chartMsg.hidden = true;
    chartMsg.textContent = '';
    chartMsg.classList.remove('is-info');
  }
  function syncChartTypeUI() {
    chartTypeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.chartType === chartTypeState)));
    if (chartDonutWrap) chartDonutWrap.hidden = chartTypeState !== 'pie';
    if (chartDonutInput) {
      chartDonutInput.disabled = chartTypeState !== 'pie';
      if (chartTypeState !== 'pie') chartDonutInput.checked = false;
    }
  }
  function chartSpecFromInputs() {
    const type = chartTypeState;
    const caption = (chartCaptionInput?.value || '').trim().slice(0, 120);
    const donut = type === 'pie' && !!chartDonutInput?.checked;
    const lines = (chartDataInput?.value || '').replace(/\r\n?/g, '\n').split('\n');
    const maxRows = type === 'pie' ? 12 : 24;
    const cells = [];
    let error = '';
    lines.forEach((line, idx) => {
      const s = line.trim();
      if (!s) return;
      const parts = splitRow(s);
      if (parts.length < 2) {
        if (!error) error = `Řádek ${idx + 1}: napiš popisek | hodnota.`;
        return;
      }
      const label = parts[0].trim();
      const raw = parts.slice(1).join('|').trim();
      const value = parseChartNumber(raw);
      if (!label) {
        if (!error) error = `Řádek ${idx + 1}: chybí popisek.`;
        return;
      }
      if (value === null) {
        if (!error) error = `Řádek ${idx + 1}: hodnota „${raw}“ není číslo.`;
        return;
      }
      if (type === 'pie' && value < 0) {
        if (!error) error = `Řádek ${idx + 1}: koláčový graf nemůže mít zápornou hodnotu.`;
        return;
      }
      if (cells.length >= maxRows) {
        if (!error) error = `Graf může mít nejvýš ${maxRows} položek.`;
        return;
      }
      cells.push([label, value]);
    });
    if (!error && cells.length === 0) error = 'Zadej aspoň jeden řádek s hodnotou.';
    if (error) return { spec: null, error };
    return {
      spec: {
        type,
        donut,
        caption,
        labels: cells.map((c) => String(c[0]).replace(/\s+/g, ' ').slice(0, 60)),
        values: cells.map((c) => c[1]),
      },
      error: '',
    };
  }
  /* ---- chart data import: CSV, TSV, TXT, JSON, XLSX ---- */
  function parseImportedNumber(raw) {
    let s = String(raw == null ? '' : raw)
      .trim()
      .replace(/[\s\u00a0]/g, '');
    if (!s) return null;
    const m = /^[-+]?[\d.,]+/.exec(s);
    if (!m) return null;
    let num = m[0];
    if (num.includes(',') && num.includes('.')) {
      num = num.replace(/\./g, '').replace(',', '.');
    } else if (num.includes('.')) {
      const dots = (num.match(/\./g) || []).length;
      if (dots > 1) num = num.replace(/\./g, '');
    }
    return parseChartNumber(num);
  }
  function fmtImportValue(v) {
    return String(v).replace('.', ',');
  }
  function detectDelimiter(text) {
    const first = text.split(/\r?\n/).find((l) => l.trim()) || '';
    const count = (ch) => {
      let n = 0;
      let q = false;
      for (let i = 0; i < first.length; i++) {
        const c = first[i];
        if (c === '"') q = !q;
        else if (!q && c === ch) n++;
      }
      return n;
    };
    const semi = count(';');
    const tab = count('\t');
    const comma = count(',');
    if (tab > semi && tab >= comma) return '\t';
    if (semi > 0 && semi >= comma) return ';';
    return ',';
  }
  function parseDelimited(text, delimiter) {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            cell += '"';
            i++;
          } else inQuotes = false;
        } else cell += ch;
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(cell);
        cell = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else cell += ch;
    }
    if (cell !== '' || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows;
  }
  function importedRowsToPairs(rawRows) {
    const cleaned = rawRows
      .map((r) => (Array.isArray(r) ? r : [r]).map((c) => String(c == null ? '' : c).trim()))
      .filter((r) => r.some(Boolean));
    if (!cleaned.length) throw new Error('Soubor je prázdný.');
    const hasNumber = (r) => !!r && parseImportedNumber(r[1]) !== null;
    if (cleaned.length > 1 && !hasNumber(cleaned[0]) && cleaned.slice(1).some(hasNumber)) cleaned.shift();
    const pairs = [];
    for (const r of cleaned) {
      const label = (r[0] || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      const value = parseImportedNumber(r[1] || '');
      if (!label || value === null) continue;
      pairs.push([label, value]);
    }
    if (!pairs.length) throw new Error('V souboru nejsou žádné řádky s popiskem a číslem.');
    return pairs;
  }
  function jsonToChartImport(parsed) {
    const rows = [];
    const meta = {};
    const addPair = (label, value) => {
      if (label === undefined || label === null) return;
      const num = typeof value === 'number' && Number.isFinite(value) ? value : parseImportedNumber(value);
      if (num === null || !Number.isFinite(num)) return;
      rows.push([String(label).replace(/\s+/g, ' ').trim(), num]);
    };
    const fromList = (list) => {
      list.forEach((item, idx) => {
        if (Array.isArray(item)) addPair(item[0], item[1]);
        else if (item && typeof item === 'object') {
          const lk = ['label', 'name', 'popisek', 'nazev', 'kategorie', 'category', 'x'].find((k) => item[k] !== undefined);
          const vk = ['value', 'hodnota', 'count', 'y', 'val'].find((k) => item[k] !== undefined);
          if (lk && vk) addPair(item[lk], item[vk]);
        } else if (typeof item === 'number' || typeof item === 'string') addPair(String(idx + 1), item);
      });
    };
    if (Array.isArray(parsed)) fromList(parsed);
    else if (parsed && typeof parsed === 'object') {
      if (typeof parsed.caption === 'string') meta.caption = parsed.caption;
      if (parsed.type !== undefined && typeof parsed.type === 'string') meta.type = parsed.type;
      if (parsed.donut === true) meta.donut = true;
      if (Array.isArray(parsed.labels) && Array.isArray(parsed.values)) {
        parsed.labels.forEach((l, i) => addPair(l, parsed.values[i]));
      } else if (Array.isArray(parsed.data)) fromList(parsed.data);
      else if (parsed.rows && Array.isArray(parsed.rows)) fromList(parsed.rows);
      else {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'number' || typeof v === 'string') addPair(k, v);
        }
      }
    }
    if (!rows.length) throw new Error('V JSONu nejsou žádná data s popiskem a hodnotou.');
    return { rows, meta };
  }
  function xlsxInflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Tento prohlížeč neumí načíst XLSX. Ulož data jako CSV.');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).arrayBuffer().then((buf) => new Uint8Array(buf));
  }
  function zipReadEntries(buf) {
    const dv = new DataView(buf);
    const u8 = new Uint8Array(buf);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error('Soubor není platný XLSX.');
    const count = dv.getUint16(eocd + 10, true);
    let off = dv.getUint32(eocd + 16, true);
    const entries = new Map();
    const dec = new TextDecoder();
    for (let n = 0; n < count; n++) {
      if (off + 46 > u8.length || dv.getUint32(off, true) !== 0x02014b50) break;
      const method = dv.getUint16(off + 10, true);
      const compSize = dv.getUint32(off + 20, true);
      const nameLen = dv.getUint16(off + 28, true);
      const extraLen = dv.getUint16(off + 30, true);
      const commentLen = dv.getUint16(off + 32, true);
      const localOff = dv.getUint32(off + 42, true);
      const name = dec.decode(u8.subarray(off + 46, off + 46 + nameLen));
      entries.set(name, { method, compSize, localOff });
      off += 46 + nameLen + extraLen + commentLen;
    }
    return { entries, dv, u8 };
  }
  async function zipReadText(zip, name) {
    const e = zip.entries.get(name);
    if (!e) return null;
    const { dv, u8 } = zip;
    if (e.localOff + 30 > u8.length || dv.getUint32(e.localOff, true) !== 0x04034b50) return null;
    const nameLen = dv.getUint16(e.localOff + 26, true);
    const extraLen = dv.getUint16(e.localOff + 28, true);
    const start = e.localOff + 30 + nameLen + extraLen;
    const data = u8.subarray(start, start + e.compSize);
    if (e.method === 0) return new TextDecoder().decode(data);
    if (e.method === 8) return new TextDecoder().decode(await xlsxInflateRaw(data));
    throw new Error('Nepodporovaný způsob komprese v souboru XLSX.');
  }
  async function parseXlsxRows(buf) {
    const zip = zipReadEntries(buf);
    const parser = new DOMParser();
    let sheetPath = 'xl/worksheets/sheet1.xml';
    try {
      const wbXml = await zipReadText(zip, 'xl/workbook.xml');
      const relsXml = await zipReadText(zip, 'xl/_rels/workbook.xml.rels');
      if (wbXml && relsXml) {
        const wbDoc = parser.parseFromString(wbXml, 'application/xml');
        const relDoc = parser.parseFromString(relsXml, 'application/xml');
        const firstSheet = wbDoc.getElementsByTagName('sheet')[0];
        const rid = firstSheet && (firstSheet.getAttribute('r:id') || firstSheet.getAttribute('id'));
        const rel = rid
          ? Array.from(relDoc.getElementsByTagName('Relationship')).find((r) => r.getAttribute('Id') === rid)
          : null;
        const target = rel && rel.getAttribute('Target');
        if (target) {
          sheetPath = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
        }
      }
    } catch {}
    const sheetXml = await zipReadText(zip, sheetPath);
    if (!sheetXml) throw new Error('V souboru XLSX se nepodařilo najít první list.');
    const shared = [];
    const sharedXml = await zipReadText(zip, 'xl/sharedStrings.xml');
    if (sharedXml) {
      const sDoc = parser.parseFromString(sharedXml, 'application/xml');
      for (const si of Array.from(sDoc.getElementsByTagName('si'))) {
        let str = '';
        for (const t of Array.from(si.getElementsByTagName('t'))) str += t.textContent || '';
        shared.push(str);
      }
    }
    const doc = parser.parseFromString(sheetXml, 'application/xml');
    const rows = [];
    for (const row of Array.from(doc.getElementsByTagName('row'))) {
      const cells = ['', ''];
      for (const c of Array.from(row.getElementsByTagName('c'))) {
        const ref = c.getAttribute('r') || '';
        const letters = /^([A-Z]+)/.exec(ref);
        let col = 0;
        if (letters) for (const ch of letters[1]) col = col * 26 + (ch.charCodeAt(0) - 64);
        col -= 1;
        if (col < 0 || col > 1) continue;
        const type = c.getAttribute('t') || 'n';
        let val = '';
        if (type === 's') {
          const v = c.getElementsByTagName('v')[0];
          val = shared[Number(v && v.textContent)] || '';
        } else if (type === 'inlineStr') {
          for (const t of Array.from(c.getElementsByTagName('t'))) val += t.textContent || '';
        } else if (type === 'b' || type === 'e') {
          val = '';
        } else {
          const v = c.getElementsByTagName('v')[0];
          val = v ? v.textContent || '' : '';
        }
        cells[col] = val.trim();
      }
      if (cells[0] || cells[1]) rows.push(cells);
    }
    return rows;
  }
  async function importChartFile(file) {
    const name = (file.name || '').toLowerCase();
    const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : '';
    let pairs = [];
    let meta = {};
    if (ext === 'xlsx') {
      const buf = await file.arrayBuffer();
      pairs = importedRowsToPairs(await parseXlsxRows(buf));
    } else if (ext === 'json') {
      const text = (await file.text()).replace(/^\uFEFF/, '');
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('Soubor není platný JSON.');
      }
      const res = jsonToChartImport(parsed);
      pairs = importedRowsToPairs(res.rows);
      meta = res.meta;
    } else if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
      const text = (await file.text()).replace(/^\uFEFF/, '');
      const delimiter = ext === 'tsv' ? '\t' : detectDelimiter(text);
      pairs = importedRowsToPairs(parseDelimited(text, delimiter));
    } else if (ext === 'xls') {
      throw new Error('Starší formát .xls nelze načíst. Ulož soubor jako .xlsx nebo CSV.');
    } else {
      throw new Error('Tento typ souboru nepodporujeme. Použij CSV, TSV, JSON nebo XLSX.');
    }
    if (meta.type) {
      const header = parseChartTypeToken(meta.type);
      if (header) {
        chartTypeState = header.type;
        if (chartDonutInput) chartDonutInput.checked = header.donut || !!meta.donut;
        syncChartTypeUI();
      }
    } else if (meta.donut && chartTypeState === 'pie' && chartDonutInput) {
      chartDonutInput.checked = true;
    }
    if (meta.caption && chartCaptionInput && !chartCaptionInput.value.trim()) {
      chartCaptionInput.value = String(meta.caption).trim().slice(0, 120);
    }
    const maxRows = chartTypeState === 'pie' ? 12 : 24;
    const truncated = pairs.length > maxRows;
    const used = pairs.slice(0, maxRows);
    if (chartDataInput) {
      chartDataInput.value = used.map(([label, value]) => `${label.replace(/\|/g, '\\|')} | ${fmtImportValue(value)}`).join('\n');
    }
    previewChartEdit();
    if (truncated) showChartMsg(`Načteno prvních ${maxRows} položek. Graf víc položek nepodporuje.`, true);
    else hideChartMsg();
  }
  function openChartPopInsert() {
    if (!chartPop) return;
    savedChartRange = savedInsertRange();
    chartEditing = null;
    chartOriginalSpec = null;
    chartTypeState = 'column';
    if (chartCaptionInput) chartCaptionInput.value = '';
    if (chartDataInput) chartDataInput.value = CHART_DEFAULT_DATA;
    if (chartDonutInput) chartDonutInput.checked = false;
    if (chartPopLabel) chartPopLabel.textContent = 'Vložit graf';
    if (chartApplyBtn) chartApplyBtn.textContent = 'Vložit graf';
    hideChartMsg();
    syncChartTypeUI();
    placePop(chartPop, chartBtn);
    chartBtn?.setAttribute('aria-expanded', 'true');
    if (!matchMedia('(pointer: coarse)').matches) chartCaptionInput?.focus();
  }
  function openChartPopEdit(fig) {
    if (!chartPop) return;
    const spec = chartFromEl(fig);
    if (!spec) return;
    chartEditing = fig;
    chartOriginalSpec = JSON.parse(JSON.stringify(spec));
    chartTypeState = spec.type;
    if (chartCaptionInput) chartCaptionInput.value = spec.caption;
    if (chartDataInput) {
      chartDataInput.value = spec.labels
        .map((label, i) => `${label.replace(/\|/g, '\\|')} | ${spec.values[i]}`)
        .join('\n');
    }
    if (chartDonutInput) chartDonutInput.checked = spec.donut;
    if (chartPopLabel) chartPopLabel.textContent = 'Upravit graf';
    if (chartApplyBtn) chartApplyBtn.textContent = 'Uložit graf';
    hideChartMsg();
    syncChartTypeUI();
    placePop(chartPop, fig);
    chartBtn?.setAttribute('aria-expanded', 'true');
    chartCaptionInput?.focus();
    chartCaptionInput?.select();
  }
  function previewChartEdit() {
    if (!chartEditing || !chartEditing.isConnected) return;
    const { spec, error } = chartSpecFromInputs();
    if (!spec) {
      showChartMsg(error);
      return;
    }
    hideChartMsg();
    paintChart(chartEditing, spec);
  }
  function insertChart(spec) {
    sheet.focus();
    if (savedChartRange && sheet.contains(savedChartRange.startContainer)) focusRange(savedChartRange.cloneRange());
    else placeCaretAtEnd();
    const range = currentRange();
    const holder = document.createElement('div');
    holder.innerHTML = chartFigureHtml(spec);
    const fig = holder.firstElementChild;
    if (!fig) return;
    const trailing = document.createElement('p');
    trailing.innerHTML = '<br>';
    const top = range ? topBlockOf(range) : sheet;
    if (top && top !== sheet && top.tagName === 'P' && top.textContent.trim() === '') top.replaceWith(fig, trailing);
    else if (top && top !== sheet) top.after(fig, trailing);
    else sheet.append(fig, trailing);
    closePops();
    savedChartRange = null;
    afterEdit();
    focusParagraphEnd(trailing);
    setActiveChart(fig);
    refreshTools();
    commitHistory('chart');
  }
  function applyChartPop() {
    const { spec, error } = chartSpecFromInputs();
    if (!spec) {
      showChartMsg(error || 'Zkontroluj data grafu.');
      return;
    }
    if (chartEditing && chartEditing.isConnected) {
      const fig = chartEditing;
      paintChart(fig, spec);
      chartEditing = null;
      chartOriginalSpec = null;
      closePops();
      afterEdit();
      const nextP = fig.nextElementSibling;
      if (nextP && nextP.tagName === 'P') focusParagraphEnd(nextP);
      else sheet.focus();
      setActiveChart(fig);
      refreshTools();
      commitHistory('chart');
      return;
    }
    insertChart(spec);
  }
  function deleteChart() {
    const fig = activeChart && activeChart.isConnected ? activeChart : null;
    if (!fig) return;
    const next = fig.nextElementSibling;
    const prev = fig.previousElementSibling;
    fig.remove();
    setActiveChart(null);
    afterEdit();
    const p = next && next.tagName === 'P' ? next : prev && prev.tagName === 'P' ? prev : null;
    if (p) focusParagraphEnd(p);
    else {
      sheet.focus();
      placeCaretAtEnd();
    }
    refreshTools();
    commitHistory('chart');
  }

  /* ---- inline images ---- */
  const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
  const IMAGE_MAX_BYTES = 15 * 1024 * 1024;
  let imageFile = null;
  let imageCrop = null;
  let savedImageRange = null;
  let activeImage = null;
  let imageUploading = false;

  function safeImageSrc(src) {
    const t = String(src || '').trim();
    return /^https?:\/\//i.test(t) || (t.startsWith('/') && !t.startsWith('//'));
  }
  function imageHtmlFromData(src, alt) {
    return `<figure class="doc-image" contenteditable="false" data-src="${escAttr(src)}"><img src="${escAttr(src)}" alt="" loading="lazy" decoding="async" draggable="false"><figcaption contenteditable="true" data-empty="${alt ? '0' : '1'}">${alt ? mdInline(alt) : ''}</figcaption></figure>`;
  }
  function imageFigFromData(src, alt) {
    const box = document.createElement('div');
    box.innerHTML = imageHtmlFromData(src, alt);
    return box.firstElementChild;
  }
  function showImageMsg(text) {
    if (!imageMsg) return;
    imageMsg.textContent = text;
    imageMsg.hidden = false;
  }
  function hideImageMsg() {
    if (!imageMsg) return;
    imageMsg.hidden = true;
    imageMsg.textContent = '';
  }
  function resetImagePick() {
    imageFile = null;
    imageCrop = null;
    if (imageFileInput) imageFileInput.value = '';
    if (imagePickLabel) imagePickLabel.textContent = 'Vybrat soubor';
    if (imageCropState) imageCropState.textContent = 'Žádný soubor · JPG, PNG, WebP, AVIF · max. 15 MB';
    if (imageCropBtn) imageCropBtn.hidden = true;
  }
  function updateImageCropState() {
    if (!imageCropState || !imageFile) return;
    if (imageCrop) {
      const pct = (n) => Math.round(n * 100);
      imageCropState.textContent = `Výřez ${pct(imageCrop.w)} % × ${pct(imageCrop.h)} %`;
    } else {
      imageCropState.textContent = 'Bez oříznutí · celý obrázek';
    }
  }
  function openImageCrop() {
    if (!imageFile || !window.__mtgCrop) return;
    window.__mtgCrop.open(imageFile, { free: true }).then((res) => {
      if (!res) {
        updateImageCropState();
        return;
      }
      if (res.error) {
        showImageMsg(res.error);
        return;
      }
      imageCrop = res;
      updateImageCropState();
      hideImageMsg();
    });
  }
  function openImagePop() {
    if (!imagePop) return;
    savedImageRange = savedInsertRange();
    resetImagePick();
    if (imageCaptionInput) imageCaptionInput.value = '';
    hideImageMsg();
    placePop(imagePop, imageBtn);
    imageBtn?.setAttribute('aria-expanded', 'true');
  }
  function insertImageFigure(src, alt) {
    sheet.focus();
    if (savedImageRange && sheet.contains(savedImageRange.startContainer)) focusRange(savedImageRange.cloneRange());
    else placeCaretAtEnd();
    const range = currentRange();
    const fig = imageFigFromData(src, alt);
    if (!fig) return;
    const trailing = document.createElement('p');
    trailing.innerHTML = '<br>';
    const top = range ? topBlockOf(range) : sheet;
    if (top && top !== sheet && top.tagName === 'P' && top.textContent.trim() === '') top.replaceWith(fig, trailing);
    else if (top && top !== sheet) top.after(fig, trailing);
    else sheet.append(fig, trailing);
    closePops();
    savedImageRange = null;
    afterEdit();
    focusParagraphEnd(trailing);
    setActiveImage(null);
    refreshTools();
    commitHistory('image');
  }
  async function uploadAndInsertImage() {
    if (imageUploading) return;
    if (!imageFile) {
      showImageMsg('Vyber obrázek.');
      return;
    }
    const caption = (imageCaptionInput?.value || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    const fd = new FormData();
    fd.append('image', imageFile);
    fd.append('alt', caption);
    if (imageCrop) {
      fd.append('cropX', imageCrop.x.toFixed(4));
      fd.append('cropY', imageCrop.y.toFixed(4));
      fd.append('cropW', imageCrop.w.toFixed(4));
      fd.append('cropH', imageCrop.h.toFixed(4));
    }
    imageUploading = true;
    if (imageApplyBtn) {
      imageApplyBtn.disabled = true;
      imageApplyBtn.textContent = 'Nahrávám…';
    }
    hideImageMsg();
    try {
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: fd,
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.url) throw new Error((data && data.error) || 'Obrázek se nepodařilo nahrát.');
      insertImageFigure(String(data.url), typeof data.alt === 'string' ? data.alt : caption);
    } catch (err) {
      showImageMsg(err instanceof Error ? err.message : 'Obrázek se nepodařilo nahrát.');
    } finally {
      imageUploading = false;
      if (imageApplyBtn) {
        imageApplyBtn.disabled = false;
        imageApplyBtn.textContent = 'Vložit obrázek';
      }
    }
  }
  function setActiveImage(fig) {
    const next = fig && fig.isConnected ? fig : null;
    if (activeImage === next) return;
    if (activeImage) activeImage.classList.remove('is-active');
    activeImage = next;
    if (activeImage) activeImage.classList.add('is-active');
    if (imageBar) imageBar.hidden = !activeImage;
  }
  function deleteImage() {
    const fig = activeImage && activeImage.isConnected ? activeImage : null;
    if (!fig) return;
    const next = fig.nextElementSibling;
    const prev = fig.previousElementSibling;
    fig.remove();
    setActiveImage(null);
    afterEdit();
    const p = next && next.tagName === 'P' ? next : prev && prev.tagName === 'P' ? prev : null;
    if (p) focusParagraphEnd(p);
    else {
      sheet.focus();
      placeCaretAtEnd();
    }
    refreshTools();
    commitHistory('image');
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
        if (tag === 'FIGURE' && child.classList && child.classList.contains('doc-image')) {
          const imgEl = child.querySelector('img');
          const src = (child.dataset.src || (imgEl && imgEl.getAttribute('src')) || '').trim();
          if (safeImageSrc(src)) {
            const capEl = child.querySelector(':scope > figcaption');
            const cap = capEl ? inlineMd(capEl).replace(/\s*\n\s*/g, ' ').trim() : '';
            lines.push(`Obrázek: ${src}${cap ? ` | ${cap}` : ''}`);
          }
          continue;
        }
        if (tag === 'FIGURE' && child.classList && child.classList.contains('doc-chart')) {
          const spec = chartFromEl(child);
          if (spec) lines.push(...chartToLines(spec));
          continue;
        }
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
  function savedInsertRange() {
    const cur = currentRange();
    if (cur) {
      lastRange = cur.cloneRange();
      return cur.cloneRange();
    }
    if (lastRange && sheet.contains(lastRange.startContainer)) return lastRange.cloneRange();
    return null;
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
    const walk = (node, marks, href, def) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) {
          const text = child.nodeValue || '';
          if (text) {
            tokens.push({ text, marks: { ...marks }, href, def, start: pos, end: pos + text.length });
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
        let nextDef = def;
        if (tag === 'SPAN' && child.classList && child.classList.contains('term-def')) {
          nextDef = child.getAttribute('data-def') || '';
        }
        walk(child, { b: marks.b || !!m.b, i: marks.i || !!m.i, u: marks.u || !!m.u }, nextHref, nextDef);
      }
    };
    walk(host, { b: false, i: false, u: false }, null, null);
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
    return `${t.marks.b ? 1 : 0}${t.marks.i ? 1 : 0}${t.marks.u ? 1 : 0}|${t.href || ''}|${t.def == null ? '' : t.def}`;
  }
  function wrapTokensHtml(inner, t) {
    let out = inner;
    if (t.marks.u) out = `<u>${out}</u>`;
    if (t.marks.i) out = `<em>${out}</em>`;
    if (t.marks.b) out = `<strong>${out}</strong>`;
    if (t.href) out = `<a href="${escAttr(t.href)}">${out}</a>`;
    if (t.def != null) out = `<span class="term-def" data-def="${escAttr(t.def)}">${out}</span>`;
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
            def: t.def ?? null,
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
    let def = null;
    let el = closestEl(range.startContainer);
    while (el && el !== sheet) {
      const m = marksOf(el);
      if (m.b) marks.b = true;
      if (m.i) marks.i = true;
      if (m.u) marks.u = true;
      if (el.tagName === 'A' && href === null) href = el.getAttribute('href');
      if (el.classList && el.classList.contains('term-def') && def === null) {
        def = el.getAttribute('data-def') || '';
      }
      el = el.parentElement;
    }
    return { marks, href, def };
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
      tokens.push({ text, marks: { ...t.marks }, href: t.href || null, def: t.def ?? null, start: pos, end: pos + text.length });
      pos += text.length;
    }
    return tokens;
  }

  /* Put a zero-width caret anchor with the wanted marks into the host, so native typing
     (including diacritics and IME) continues with those marks until the user toggles again. */
  function setCaretTypingFormat(range, marks, href, def = null) {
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
    const anchor = { text: ZWSP, marks: { ...marks }, href: href || null, def: def ?? null, start: o, end: o + 1 };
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
    setActiveChart(null);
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
      if (setCaretTypingFormat(range, next, cur.href, cur.def)) {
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
      t.def = null;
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
    const empty = text.trim() === '' && !sheet.querySelector('table, .doc-chart, .doc-image');
    sheet.dataset.empty = empty ? '1' : '0';
    if (activeChart && !activeChart.isConnected) setActiveChart(null);
    sheet.querySelectorAll('caption').forEach((c) => {
      c.dataset.empty = (c.textContent || '').trim() ? '0' : '1';
    });
    sheet.querySelectorAll('.doc-image > figcaption').forEach((c) => {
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
    const defEl = el?.closest('.term-def');
    defBtn?.classList.toggle('is-on', !!(defEl && sheet.contains(defEl)));
    if (inTable) {
      if (activeChart) setActiveChart(null);
      if (cell && table.contains(cell)) lastCell = cell;
      if (activeTable !== table) showTableBar(table);
      else updateTableBar(table);
    } else if (activeTable) {
      hideTableBar();
    }
  }

  /* ---- popovers ---- */
  let popShown = null;
  let popAnchor = null;
  function placePop(pop, anchorEl) {
    if (!pop) return;
    pop.hidden = false;
    popShown = pop;
    popAnchor = anchorEl;
    const r = anchorEl.getBoundingClientRect();
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    const pad = 12;
    const vv = window.visualViewport;
    const vw = vv ? Math.min(window.innerWidth, vv.width) : window.innerWidth;
    const vh = vv ? Math.min(window.innerHeight, vv.height) : window.innerHeight;
    let left = Math.min(Math.max(pad, r.left), vw - w - pad);
    let top = r.bottom + 8;
    if (top + h > vh - pad) top = Math.max(pad, r.top - h - 8);
    pop.style.left = Math.max(pad, left) + 'px';
    pop.style.top = top + 'px';
  }
  const popIsOpen = () =>
    !!(linkPop && !linkPop.hidden) ||
    !!(tblPop && !tblPop.hidden) ||
    !!(chartPop && !chartPop.hidden) ||
    !!(imagePop && !imagePop.hidden) ||
    !!(defPop && !defPop.hidden);
  function repositionPops() {
    if (!popIsOpen() || !popShown || !popAnchor) return;
    if (!popAnchor.isConnected) {
      closePops();
      return;
    }
    const r = popAnchor.getBoundingClientRect();
    const vv = window.visualViewport;
    const vh = vv ? Math.min(window.innerHeight, vv.height) : window.innerHeight;
    if (r.bottom < 0 || r.top > vh) {
      closePops();
      return;
    }
    placePop(popShown, popAnchor);
  }
  function closePops() {
    if (defPop && !defPop.hidden) {
      defRequestId++;
      defBusy = false;
      defEditing = null;
      defRange = null;
      if (defText) defText.disabled = false;
      if (defBtn) defBtn.setAttribute('aria-expanded', 'false');
    }
    if (defPop) defPop.hidden = true;
    if (linkPop) linkPop.hidden = true;
    if (tblPop) tblPop.hidden = true;
    if (chartPop && !chartPop.hidden) {
      const fig = chartEditing;
      const original = chartOriginalSpec;
      chartEditing = null;
      chartOriginalSpec = null;
      if (fig && fig.isConnected && original) {
        paintChart(fig, original);
        afterEdit();
      }
    }
    if (chartPop) chartPop.hidden = true;
    if (imagePop) imagePop.hidden = true;
    linkBtn?.setAttribute('aria-expanded', 'false');
    tblBtn?.setAttribute('aria-expanded', 'false');
    chartBtn?.setAttribute('aria-expanded', 'false');
    imageBtn?.setAttribute('aria-expanded', 'false');
    popShown = null;
    popAnchor = null;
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

  /* ---- term definitions (hover explanations in the article) ---- */
  let defEditing = null;
  let defRange = null;
  let defTermText = '';
  let defContext = '';
  let defBusy = false;
  let defRequestId = 0;

  function showDefMsg(text, info = false) {
    if (!defMsg) return;
    defMsg.textContent = text;
    defMsg.hidden = !text;
    defMsg.classList.toggle('is-info', !!info && !!text);
  }
  function hideDefMsg() {
    showDefMsg('');
  }
  function blockContextFor(el) {
    const block = el && el.closest ? el.closest('p, h2, h3, h4, blockquote, td, th, caption') : null;
    const host = block && sheet.contains(block) ? block : sheet;
    return (host.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 700);
  }
  function restoreDefRange() {
    if (!defRange || !sheet.contains(defRange.startContainer)) return false;
    sheet.focus();
    focusRange(defRange.cloneRange());
    return true;
  }
  function finishDef() {
    closePops();
    sheet.focus();
    afterEdit();
    refreshTools();
    commitHistory('def');
  }
  async function requestDefinition() {
    if (!defTermText || defBusy) return;
    const id = ++defRequestId;
    defBusy = true;
    if (defApplyBtn) defApplyBtn.disabled = true;
    if (defRegenBtn) defRegenBtn.disabled = true;
    if (defText) {
      defText.disabled = true;
      defText.value = '';
      defText.placeholder = 'Generuji definici…';
    }
    showDefMsg('Generuji definici…', true);
    try {
      const res = await fetch('/api/admin/define', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ term: defTermText, context: defContext }),
      });
      const data = await res.json().catch(() => ({}));
      if (id !== defRequestId) return;
      if (!res.ok || !data || typeof data.definition !== 'string' || !data.definition.trim()) {
        throw new Error((data && data.error) || 'Definici se nepodařilo vygenerovat.');
      }
      if (defText) {
        defText.value = data.definition.trim();
        defText.placeholder = '';
      }
      if (data.existing === 'term') {
        showDefMsg('Pojem už je ve slovníčku, použita existující definice.', true);
      } else if (data.existing === 'draft') {
        showDefMsg('Pojem už je v návrhu pojmu, použita existující definice.', true);
      } else {
        hideDefMsg();
      }
    } catch (err) {
      if (id !== defRequestId) return;
      if (defText) defText.placeholder = 'Napiš definici ručně';
      showDefMsg(err instanceof Error ? err.message : 'Definici se nepodařilo vygenerovat.');
    } finally {
      if (id === defRequestId) {
        defBusy = false;
        if (defText) defText.disabled = false;
        if (defApplyBtn) defApplyBtn.disabled = !defTermText;
        if (defRegenBtn) defRegenBtn.disabled = false;
        if (!matchMedia('(pointer: coarse)').matches && defText && defText.value) {
          defText.focus();
          defText.select();
        }
      }
    }
  }
  function openDefPop(spanEl) {
    if (!defPop) return;
    closePops();
    let existing = null;
    if (spanEl && spanEl.isConnected && sheet.contains(spanEl)) {
      existing = spanEl;
    } else {
      const cur = currentRange();
      const el = cur ? closestEl(cur.startContainer) : null;
      const hit = el && el.closest ? el.closest('.term-def') : null;
      if (hit && sheet.contains(hit)) existing = hit;
    }
    if (existing) {
      const r = document.createRange();
      r.selectNodeContents(existing);
      focusRange(r);
      lastRange = r.cloneRange();
      defEditing = existing;
      defRange = r.cloneRange();
      defTermText = (existing.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 140);
      defContext = blockContextFor(existing);
      if (defTermEl) defTermEl.textContent = defTermText || '—';
      if (defText) {
        defText.disabled = false;
        defText.placeholder = 'Krátké vysvětlení pojmu';
        defText.value = existing.getAttribute('data-def') || '';
      }
      if (defApplyBtn) {
        defApplyBtn.hidden = false;
        defApplyBtn.disabled = false;
        defApplyBtn.textContent = 'Uložit definici';
      }
      if (defRemoveBtn) defRemoveBtn.hidden = false;
      if (defRegenBtn) defRegenBtn.hidden = false;
      hideDefMsg();
      placePop(defPop, defBtn);
      defBtn?.setAttribute('aria-expanded', 'true');
      if (!matchMedia('(pointer: coarse)').matches) {
        defText?.focus();
        defText?.select();
      }
      return;
    }
    const cur = currentRange();
    const selected = cur && !cur.collapsed ? cur.toString().replace(/\s+/g, ' ').trim().slice(0, 140) : '';
    defEditing = null;
    defRange = cur && !cur.collapsed ? cur.cloneRange() : null;
    defTermText = selected;
    defContext = selected && cur ? blockContextFor(closestEl(cur.startContainer)) : '';
    if (defTermEl) defTermEl.textContent = selected || '—';
    if (defText) {
      defText.disabled = false;
      defText.placeholder = 'Krátké vysvětlení pojmu';
      defText.value = '';
    }
    if (defRemoveBtn) defRemoveBtn.hidden = true;
    if (defRegenBtn) defRegenBtn.hidden = true;
    placePop(defPop, defBtn);
    defBtn?.setAttribute('aria-expanded', 'true');
    if (!selected) {
      if (defApplyBtn) {
        defApplyBtn.hidden = true;
        defApplyBtn.disabled = true;
      }
      showDefMsg('Nejdřív v textu zvýrazni pojem, ke kterému chceš definici.');
      return;
    }
    if (defApplyBtn) {
      defApplyBtn.hidden = false;
      defApplyBtn.disabled = true;
      defApplyBtn.textContent = 'Vložit definici';
    }
    hideDefMsg();
    requestDefinition();
  }
  function applyDefFromPop() {
    if (defBusy || !defTermText) return;
    const def = (defText?.value || '').replace(/\s+/g, ' ').trim().slice(0, 400);
    if (!def) {
      showDefMsg('Napiš definici, nebo ji nech vygenerovat.');
      defText?.focus();
      return;
    }
    if (defEditing && defEditing.isConnected) {
      defEditing.setAttribute('data-def', def);
      finishDef();
      return;
    }
    if (!restoreDefRange()) {
      showDefMsg('Zvýraznění pojmu vypršelo. Zavři okno a zvýrazni pojem znovu.');
      return;
    }
    if (sheet.textContent.includes(ZWSP)) stripZwspDom();
    const range = currentRange();
    if (!range || range.collapsed) {
      showDefMsg('Zvýraznění pojmu vypršelo. Zavři okno a zvýrazni pojem znovu.');
      return;
    }
    const segments = selectionSegments(range);
    if (!segments.length) return;
    transformSegments(segments, (t, selected) => {
      if (selected) t.def = def;
    });
    finishDef();
  }
  function removeDefFromPop() {
    if (defBusy) return;
    if (defEditing && defEditing.isConnected) {
      const r = document.createRange();
      r.selectNodeContents(defEditing);
      focusRange(r);
      lastRange = r.cloneRange();
    } else if (!restoreDefRange()) {
      closePops();
      sheet.focus();
      return;
    }
    if (sheet.textContent.includes(ZWSP)) stripZwspDom();
    const range = currentRange();
    if (!range || range.collapsed) {
      closePops();
      sheet.focus();
      return;
    }
    const segments = selectionSegments(range);
    transformSegments(segments, (t, selected) => {
      if (selected) t.def = null;
    });
    finishDef();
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
    savedTableRange = savedInsertRange();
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
    setActiveChart(null);
    setActiveImage(null);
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
    if (btn === imageBtn) {
      if (imagePop && !imagePop.hidden) {
        closePops();
        sheet.focus();
        return;
      }
      closePops();
      openImagePop();
      return;
    }
    if (btn.closest('[data-image-crop]')) {
      openImageCrop();
      return;
    }
    if (btn.closest('[data-image-apply]')) {
      uploadAndInsertImage();
      return;
    }
    if (btn.closest('[data-image-cancel]')) {
      closePops();
      sheet.focus();
      return;
    }
    if (btn.closest('[data-image-del]')) {
      deleteImage();
      return;
    }
    if (btn === chartBtn) {
      if (chartPop && !chartPop.hidden) {
        closePops();
        sheet.focus();
        return;
      }
      closePops();
      openChartPopInsert();
      return;
    }
    if (btn.dataset.chartType) {
      if (!CHART_TYPES.includes(btn.dataset.chartType)) return;
      chartTypeState = btn.dataset.chartType;
      syncChartTypeUI();
      previewChartEdit();
      return;
    }
    if (btn.closest('[data-chart-import]')) {
      if (!chartFileInput) return;
      chartFileInput.value = '';
      chartFileInput.click();
      return;
    }
    if (btn.closest('[data-chart-apply]')) {
      applyChartPop();
      return;
    }
    if (btn.closest('[data-chart-cancel]')) {
      closePops();
      sheet.focus();
      return;
    }
    if (btn.closest('[data-chart-edit]')) {
      if (!activeChart) return;
      const fig = activeChart;
      closePops();
      openChartPopEdit(fig);
      return;
    }
    if (btn.closest('[data-chart-del]')) {
      deleteChart();
      return;
    }
    if (btn === defBtn) {
      if (defPop && !defPop.hidden) {
        closePops();
        sheet.focus();
        return;
      }
      closePops();
      openDefPop();
      return;
    }
    if (btn.closest('[data-def-apply]')) {
      applyDefFromPop();
      return;
    }
    if (btn.closest('[data-def-regen]')) {
      requestDefinition();
      return;
    }
    if (btn.closest('[data-def-remove]')) {
      removeDefFromPop();
      return;
    }
    if (btn.closest('[data-def-cancel]')) {
      closePops();
      sheet.focus();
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

  chartDataInput?.addEventListener('input', previewChartEdit);
  chartCaptionInput?.addEventListener('input', previewChartEdit);
  chartDonutInput?.addEventListener('change', previewChartEdit);
  imageFileInput?.addEventListener('change', () => {
    const file = imageFileInput.files && imageFileInput.files[0];
    if (!file) return;
    const isImage = IMAGE_TYPES.includes(file.type) || /\.(jpe?g|png|webp|avif)$/i.test(file.name);
    if (!isImage) {
      showImageMsg('Povolené jsou jen obrázky JPG, PNG, WebP a AVIF.');
      resetImagePick();
      return;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      showImageMsg('Obrázek může mít nejvýše 15 MB.');
      resetImagePick();
      return;
    }
    imageFile = file;
    imageCrop = null;
    hideImageMsg();
    if (imagePickLabel) imagePickLabel.textContent = file.name.length > 26 ? file.name.slice(0, 23) + '…' : file.name;
    if (imageCropBtn) imageCropBtn.hidden = false;
    updateImageCropState();
    openImageCrop();
  });

  chartFileInput?.addEventListener('change', () => {
    const file = chartFileInput.files && chartFileInput.files[0];
    if (!file) return;
    importChartFile(file)
      .catch((err) => {
        showChartMsg(err instanceof Error ? err.message : 'Soubor se nepodařilo načíst.');
      })
      .finally(() => {
        chartFileInput.value = '';
      });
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
    const imageEl = e.target.closest && e.target.closest('.doc-image');
    if (imageEl && sheet.contains(imageEl)) {
      if (e.target.closest('figcaption')) {
        setActiveImage(imageEl);
        return;
      }
      closePops();
      hideTableBar();
      setActiveChart(null);
      setActiveImage(imageEl);
      return;
    }
    if (activeImage) setActiveImage(null);
    const chartEl = e.target.closest && e.target.closest('.doc-chart');
    if (chartEl && sheet.contains(chartEl)) {
      closePops();
      hideTableBar();
      setActiveChart(chartEl);
      return;
    }
    if (activeChart) setActiveChart(null);
    const defEl = e.target.closest && e.target.closest('.term-def');
    if (defEl && sheet.contains(defEl)) {
      e.preventDefault();
      const r = document.createRange();
      r.selectNodeContents(defEl);
      focusRange(r);
      lastRange = r.cloneRange();
      closePops();
      openDefPop(defEl);
      return;
    }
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

  sheet.addEventListener('dblclick', (e) => {
    const fig = e.target.closest && e.target.closest('.doc-chart');
    if (!fig || !sheet.contains(fig)) return;
    closePops();
    hideTableBar();
    setActiveChart(fig);
    openChartPopEdit(fig);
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
      if (activeChart) setActiveChart(null);
      insertPlainParagraphBreak();
      commitHistory('paragraph');
      return;
    }
    if (e.key !== 'Tab') {
      if (/^(Arrow|Home|End|Page|Backspace|Delete)/.test(e.key)) {
        stripZwspDom();
        if (activeChart) setActiveChart(null);
      }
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
      if (e.key === 'Escape' && popIsOpen() && !document.querySelector('[data-crop-modal]:not([hidden])')) {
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
      if (document.querySelector('[data-crop-modal]:not([hidden])')) return;
      if (
        e.target.closest('.doc-pop') ||
        e.target.closest('[data-doc-link]') ||
        e.target.closest('[data-doc-def]') ||
        e.target.closest('[data-doc-table]') ||
        e.target.closest('[data-doc-chart]') ||
        e.target.closest('[data-doc-image]')
      )
        return;
      closePops();
    },
    true,
  );

  window.addEventListener('resize', repositionPops);
  window.visualViewport?.addEventListener('resize', repositionPops);
  window.visualViewport?.addEventListener('scroll', repositionPops);
  docScroll?.addEventListener('scroll', repositionPops, { passive: true });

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

/* ---------- Redakce: počítadlo znaků v poli Název ---------- */
(function setupTitleCharCounters() {
  const inputs = document.querySelectorAll('input[name="title"][maxlength]');
  inputs.forEach((inp) => {
    const field = inp.closest('.field');
    const counter = field ? field.querySelector('[data-char-counter]') : null;
    if (!counter) return;
    const max = Number(counter.dataset.max || inp.getAttribute('maxlength') || 0);
    const update = () => { counter.textContent = inp.value.length + '/' + max; };
    inp.addEventListener('input', update);
    update();
  });
})();
