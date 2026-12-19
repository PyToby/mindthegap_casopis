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
const pop = $('#nl-pop');
if (pop) {
  setTimeout(() => {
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

let timer;
function notify(s) {
  const t = $('.toast');
  if (!t) return;
  clearTimeout(timer);
  t.textContent = s;
  if (s) timer = setTimeout(() => (t.textContent = ''), 5200);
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
        if (err.name !== 'AbortError') notify(err.message);
      }
    } else await copy();
  }
});

if ($('.toast')?.textContent) {
  const t = $('.toast');
  timer = setTimeout(() => (t.textContent = ''), 5200);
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
