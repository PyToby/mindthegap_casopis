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

function setPopInert(on) {
  const p = $('#nl-pop');
  if (!p) return;
  for (const el of document.body.children) {
    if (el === p) continue;
    if (on) {
      if (!el.hasAttribute('inert')) {
        el.setAttribute('inert', '');
        el.dataset.popInert = '1';
      }
    } else if (el.dataset.popInert === '1') {
      el.removeAttribute('inert');
      delete el.dataset.popInert;
    }
  }
  document.body.classList.toggle('nl-open', on);
}
function closePop() {
  const p = $('#nl-pop');
  if (!p || p.hidden) return;
  p.hidden = true;
  setPopInert(false);
  try {
    sessionStorage.setItem('mtg-nl-dismissed', '1');
  } catch {}
  $('[data-do="nl-open"]')?.focus();
}
function openPop() {
  const p = $('#nl-pop');
  if (!p) return;
  p.hidden = false;
  setPopInert(true);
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
    if (dismissed || !pop.hidden) return;
    pop.hidden = false;
    setPopInert(true);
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
  const p = $('#nl-pop');
  if (p && !p.hidden) {
    if (e.key === 'Escape') {
      closePop();
      return;
    }
    if (e.key === 'Tab') {
      const f = [...p.querySelectorAll('button, input, a[href], [tabindex]:not([tabindex="-1"])')].filter(
        (el) => !el.disabled && el.offsetParent !== null,
      );
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !p.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !p.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    }
    return;
  }
  if (e.key !== 'Escape') return;
  if ($('.drop.open')) {
    drop(false);
    $('.drop button')?.focus();
  } else if ($('nav.expanded')) {
    menu(false);
    $('.hamb')?.focus();
  }
});

/* Cookie consent and Google Analytics (loaded only after consent). */
const CONSENT_KEY = 'mtg-consent';
const consentEl = $('[data-consent]');
const gaId = consentEl?.dataset.gaId || '';
function readConsent() {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === 'granted' || v === 'denied' ? v : '';
  } catch {
    return '';
  }
}
function saveConsent(v) {
  try {
    localStorage.setItem(CONSENT_KEY, v);
  } catch {}
}
function loadGa() {
  if (!gaId || window.__mtgGaLoaded) return;
  window.__mtgGaLoaded = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () {
    window.dataLayer.push(arguments);
  };
  window.gtag('js', new Date());
  window.gtag('config', gaId, { anonymize_ip: true });
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(gaId);
  document.head.appendChild(s);
}
function clearGaCookies() {
  const host = location.hostname;
  for (const part of document.cookie.split(';')) {
    const name = part.split('=')[0].trim();
    if (name !== '_ga' && name !== '_gid' && !name.startsWith('_ga_')) continue;
    document.cookie = `${name}=; Max-Age=0; path=/`;
    document.cookie = `${name}=; Max-Age=0; path=/; domain=${host}`;
    document.cookie = `${name}=; Max-Age=0; path=/; domain=.${host}`;
  }
}
function showConsent() {
  if (!consentEl) return;
  consentEl.hidden = false;
}
function applyConsent(v) {
  saveConsent(v);
  if (consentEl) consentEl.hidden = true;
  if (v === 'granted') loadGa();
  else if (window.__mtgGaLoaded) {
    clearGaCookies();
    location.reload();
  }
}
if (consentEl && gaId) {
  const stored = readConsent();
  if (stored === 'granted') loadGa();
  else if (!stored) showConsent();
}

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-do]');
  const action = el?.dataset.do;
  if (!e.target.closest('.drop') || e.target.closest('a')) drop(false);
  if (e.target.closest('a') && $('nav.expanded')) menu(false);
  if (e.target.id === 'nl-pop') closePop();
  if (!action) return;
  if (action === 'consent-accept') applyConsent('granted');
  if (action === 'consent-deny') applyConsent('denied');
  if (action === 'consent-open') showConsent();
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
  if (!(form instanceof HTMLFormElement)) return;
  // Only the subscribe form. Confirm and unsubscribe forms are plain POST forms.
  if (new URL(form.action, location.href).pathname !== '/api/newsletter') return;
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
    notify(data.message || 'Poslali jsme ti potvrzovací e-mail. Otevři odkaz v něm a potvrď odběr.');
  } catch {
    notify('Odběr se nepodařilo uložit.', 'error');
  }
});

function clearToastQuery() {
  try {
    const url = new URL(location.href);
    let changed = false;
    for (const key of ['error', 'saved', 'ok', 'newsletter']) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }
    if (changed) history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  } catch {}
}

if (toastEl) {
  const initial = (toastText?.textContent || '').trim();
  if (initial) {
    notify(initial, toastEl.dataset.kind || 'success');
    clearToastQuery();
  } else toastEl.classList.remove('is-open');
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

document.addEventListener('click', async (e) => {
  const olderLink = e.target?.closest?.('.older[href*="limit="]');
  if (!olderLink) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  const feed = olderLink.closest('.feed');
  const href = olderLink.getAttribute('href');
  if (!feed || !href) return;
  e.preventDefault();
  if (olderLink.dataset.loading === '1') return;
  olderLink.dataset.loading = '1';
  olderLink.setAttribute('aria-busy', 'true');
  let newOlder = null;
  try {
    const res = await fetch(href, { headers: { accept: 'text/html' } });
    if (!res.ok) throw new Error('fetch');
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const newFeed = doc.querySelector('.feed');
    newOlder = newFeed?.querySelector('.older');
    if (!newFeed || !newOlder) throw new Error('parse');
    const existing = feed.querySelectorAll('.entry').length;
    const children = [...newFeed.children];
    let seen = 0;
    let start = -1;
    for (let i = 0; i < children.length; i++) {
      if (children[i].matches('.entry')) {
        seen++;
        if (seen === existing) {
          start = i + 1;
          break;
        }
      }
    }
    const end = children.indexOf(newOlder);
    if (start === -1 || end <= start) throw new Error('boundary');
    const frag = document.createDocumentFragment();
    for (let i = start; i < end; i++) frag.append(document.importNode(children[i], true));
    const scrollY = window.scrollY;
    feed.insertBefore(frag, olderLink);
    const next = document.importNode(newOlder, true);
    delete next.dataset.loading;
    next.removeAttribute('aria-busy');
    olderLink.replaceWith(next);
    history.replaceState(history.state, '', href);
    window.scrollTo(0, scrollY);
  } catch {
    if (!newOlder) location.href = href;
  } finally {
    delete olderLink.dataset.loading;
    olderLink.removeAttribute('aria-busy');
  }
});

/* Keep term definition tooltips inside the viewport (mostly on narrow screens). */
function positionTermTip(def) {
  const tip = def && def.querySelector('.term-tip');
  if (!tip) return;
  const pad = 10;
  const vw = document.documentElement.clientWidth || window.innerWidth || 0;
  if (!vw) return;
  const prev = tip.style.transition;
  tip.style.transition = 'none';
  tip.style.setProperty('--tip-shift', '0px');
  const rect = tip.getBoundingClientRect();
  let shift = 0;
  if (rect.width) {
    if (rect.left < pad) shift = pad - rect.left;
    else if (rect.right > vw - pad) shift = vw - pad - rect.right;
  }
  tip.style.setProperty('--tip-shift', `${Math.round(shift)}px`);
  void tip.offsetWidth;
  tip.style.transition = prev;
}
document.addEventListener('pointerover', (e) => {
  const def = e.target.closest && e.target.closest('.term-def');
  if (!def || (e.relatedTarget && def.contains(e.relatedTarget))) return;
  positionTermTip(def);
});
document.addEventListener('focusin', (e) => {
  const def = e.target.closest && e.target.closest('.term-def');
  if (def) positionTermTip(def);
});
document.addEventListener('click', (e) => {
  const def = e.target.closest && e.target.closest('.term-def');
  if (!def || (e.target.closest && e.target.closest('.term-tip-link'))) return;
  if (document.activeElement !== def && !def.contains(document.activeElement)) {
    try {
      def.focus({ preventScroll: true });
    } catch {
      def.focus();
    }
  }
  positionTermTip(def);
});
window.addEventListener('resize', () => {
  document.querySelectorAll('.term-def:focus-within').forEach(positionTermTip);
});

place();
progress();
if (matchMedia('(hover:hover)').matches && !mq.matches) {
  const d = $('.drop');
  if (d) {
    d.onmouseenter = () => drop(true);
    d.onmouseleave = () => drop(false);
  }
}

