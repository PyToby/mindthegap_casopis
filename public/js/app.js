const $ = (s) => document.querySelector(s);
const mq = window.matchMedia('(max-width:880px)');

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
  if ($('.drop.open')) {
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
  if (!action) return;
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
