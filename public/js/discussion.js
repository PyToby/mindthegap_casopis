(() => {
  const root = document.querySelector('[data-discussion]');
  if (!root) return;

  const MAX = Number(root.dataset.maxLength || 2000);
  const articleId = root.dataset.articleId || '';
  const next = root.dataset.next || '';
  const authed = root.dataset.auth === '1';
  const currentUserId = root.dataset.userId || '';
  const isAdmin = root.dataset.admin === '1';
  const list = root.querySelector('[data-dc-list]');
  const empty = root.querySelector('[data-dc-empty]');
  const totalEl = root.querySelector('[data-dc-total]');
  const statusEl = root.querySelector('[data-dc-status]');
  const mainForm = root.querySelector('[data-dc-form]');
  const mainInput = mainForm ? mainForm.querySelector('textarea') : null;
  const counter = root.querySelector('[data-dc-counter]');
  const moreWrap = root.querySelector('[data-dc-more-wrap]');
  const moreBtn = root.querySelector('[data-dc-more]');
  const heading = root.querySelector('#discussion-heading');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let total = Number(totalEl?.dataset.count || 0);
  let hasMore = root.dataset.hasMore === '1';
  let nextCursor = Number(root.dataset.nextCursor || 0) || null;
  let statusTimer = null;
  const armTimers = new WeakMap();

  const plural = (n) => (n === 1 ? '1 zpráva' : n >= 2 && n <= 4 ? `${n} zprávy` : `${n} zpráv`);

  function setTotal(n) {
    total = Math.max(0, n);
    if (totalEl) {
      totalEl.textContent = total === 0 ? 'Bez zpráv' : plural(total);
      totalEl.dataset.count = String(total);
    }
    if (empty) empty.hidden = total > 0;
  }

  function announce(message) {
    if (!statusEl) return;
    statusEl.textContent = '';
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      statusEl.textContent = message;
    }, 40);
  }

  function toast(message, kind = 'error') {
    if (typeof window.notify === 'function') window.notify(message, kind);
    else announce(message);
  }

  const ICONS = {
    heart: '<path d="M12 20s-7-4.4-7-9.4A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.6c0 5-7 9.4-7 9.4Z"/>',
    reply: '<path d="M10 5 4 11l6 6"/><path d="M4 11h9a7 7 0 0 1 7 7v1"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.1 0l2.4-2.4a5 5 0 0 0-7.1-7.1L11 5"/><path d="M14 11a5 5 0 0 0-7.1 0L4.5 13.4a5 5 0 0 0 7.1 7.1L13 19"/>',
  };

  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', `i ${name}`);
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.2');
    svg.innerHTML = ICONS[name] || '';
    return svg;
  }

  function textButton(cls, attr, id, iconName, label, ariaLabel) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = cls;
    btn.dataset[attr] = '';
    btn.dataset.id = String(id);
    if (ariaLabel) btn.setAttribute('aria-label', ariaLabel);
    if (iconName) btn.append(icon(iconName));
    if (label) {
      const span = document.createElement('span');
      span.textContent = label;
      btn.append(span);
    }
    return btn;
  }

  function likeButton(m, isReply) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = m.liked ? 'dc-like is-liked' : 'dc-like';
    btn.dataset.dcLike = '';
    btn.dataset.id = String(m.id);
    btn.setAttribute('aria-pressed', String(!!m.liked));
    btn.setAttribute(
      'aria-label',
      `${isReply ? 'Líbí se mi odpověď od' : 'Líbí se mi zpráva od'} ${m.authorName}`,
    );
    btn.append(icon('heart'));
    const count = document.createElement('span');
    count.dataset.dcLikes = '';
    count.textContent = String(m.likes);
    btn.append(count);
    return btn;
  }

  function buildActions(m, isReply) {
    const actions = document.createElement('div');
    actions.className = 'dc-actions';
    if (authed) {
      actions.append(likeButton(m, isReply));
    } else if (m.likes > 0) {
      const wrap = document.createElement('span');
      wrap.className = 'dc-like is-static';
      wrap.title = 'Počet lajků';
      wrap.append(icon('heart'));
      const count = document.createElement('span');
      count.textContent = String(m.likes);
      wrap.append(count);
      actions.append(wrap);
    }
    if (authed && !isReply) {
      const reply = document.createElement('button');
      reply.type = 'button';
      reply.className = 'dc-reply';
      reply.dataset.dcReply = '';
      reply.dataset.id = String(m.id);
      reply.setAttribute('aria-expanded', 'false');
      reply.setAttribute('aria-controls', `dc-reply-form-${m.id}`);
      reply.append(icon('reply'), document.createTextNode('Odpovědět'));
      actions.append(reply);
    }
    const share = textButton(
      'dc-share',
      'dcShare',
      m.id,
      'link',
      'Odkaz',
      `${isReply ? 'Kopírovat odkaz na odpověď od' : 'Kopírovat odkaz na zprávu od'} ${m.authorName}`,
    );
    actions.append(share);
    if (authed && (m.authorId === currentUserId || isAdmin)) {
      actions.append(textButton('dc-delete', 'dcDelete', m.id, null, 'Smazat', null));
    }
    return actions;
  }

  function buildMessage(m, isReply) {
    const li = document.createElement('li');
    li.className = isReply ? 'dc-reply-item is-new' : 'dc-item is-new';
    li.dataset.dcItem = '';
    li.dataset.id = String(m.id);

    const art = document.createElement('article');
    art.className = 'dc-msg';
    art.id = `zprava-${m.id}`;
    art.tabIndex = -1;
    art.setAttribute('aria-label', `${isReply ? 'Odpověď od' : 'Zpráva od'} ${m.authorName}`);

    const head = document.createElement('header');
    head.className = 'dc-meta';

    const avatar = document.createElement('span');
    avatar.className = 'dc-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = m.authorName.slice(0, 1).toUpperCase();

    const author = document.createElement('strong');
    author.className = 'dc-author';
    author.textContent = m.authorName;

    const time = document.createElement('time');
    time.className = 'dc-time';
    time.dateTime = m.createdAt;
    time.textContent = m.timeLabel;

    head.append(avatar, author, time);

    const body = document.createElement('p');
    body.className = 'dc-body';
    body.textContent = m.body;

    art.append(head, body, buildActions(m, isReply));
    li.append(art);
    return li;
  }

  function hiddenInput(name, value) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    return input;
  }

  function buildReplyForm(m) {
    const form = document.createElement('form');
    form.className = 'dc-reply-form';
    form.id = `dc-reply-form-${m.id}`;
    form.method = 'post';
    form.action = '/api/discussion/post';
    form.dataset.dcReplyForm = String(m.id);
    form.hidden = true;
    form.append(
      hiddenInput('articleId', articleId),
      hiddenInput('parentId', String(m.id)),
      hiddenInput('next', next),
    );

    const label = document.createElement('label');
    label.htmlFor = `dc-reply-${m.id}`;
    label.textContent = `Odpověď pro ${m.authorName}`;

    const textarea = document.createElement('textarea');
    textarea.id = `dc-reply-${m.id}`;
    textarea.name = 'body';
    textarea.rows = 2;
    textarea.maxLength = MAX;
    textarea.required = true;
    textarea.placeholder = 'Napiš odpověď…';

    const foot = document.createElement('div');
    foot.className = 'dc-form-foot';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'dc-cancel';
    cancel.dataset.dcCancel = '';
    cancel.textContent = 'Zrušit';
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'btn blue';
    submit.textContent = 'Odpovědět';
    foot.append(cancel, submit);

    form.append(label, textarea, foot);
    return form;
  }

  function buildReplies(m) {
    const replies = document.createElement('ol');
    replies.className = 'dc-replies';
    replies.dataset.dcReplies = '';
    for (const r of m.replies || []) replies.append(buildMessage(r, true));
    for (const child of replies.children) child.classList.remove('is-new');
    replies.hidden = replies.children.length === 0;
    return replies;
  }

  function buildTopItem(m) {
    const li = buildMessage(m, false);
    if (authed) li.append(buildReplyForm(m));
    li.append(buildReplies(m));
    return li;
  }

  function updateCounter() {
    if (!mainInput || !counter) return;
    const len = mainInput.value.length;
    counter.textContent = `${len} / ${MAX}`;
    counter.classList.toggle('is-near', len > MAX * 0.9);
  }
  if (mainInput) mainInput.addEventListener('input', updateCounter);
  updateCounter();

  function updateMore() {
    root.dataset.hasMore = hasMore ? '1' : '0';
    if (moreWrap) moreWrap.hidden = !hasMore;
    if (moreBtn) moreBtn.disabled = false;
  }
  updateMore();

  function closeReplyForm(form) {
    if (!form || form.hidden) return;
    form.hidden = true;
    const item = form.closest('[data-dc-item]');
    const trigger = item ? item.querySelector('[data-dc-reply]') : null;
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
  }

  function toggleReplyForm(btn) {
    const item = btn.closest('[data-dc-item]');
    if (!item) return;
    const form = item.querySelector(':scope > [data-dc-reply-form]');
    if (!form) return;
    const opening = form.hidden;
    root.querySelectorAll('[data-dc-reply-form]').forEach((other) => {
      if (other !== form) closeReplyForm(other);
    });
    form.hidden = !opening;
    btn.setAttribute('aria-expanded', String(opening));
    if (opening) {
      const textarea = form.querySelector('textarea');
      if (textarea) textarea.focus();
    }
  }

  async function toggleLike(btn) {
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const fd = new FormData();
      fd.set('messageId', btn.dataset.id || '');
      fd.set('next', next);
      const res = await fetch('/api/discussion/like', {
        method: 'POST',
        body: fd,
        headers: { 'x-requested-with': 'fetch' },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Lajk se nepodařilo uložit.');
      btn.classList.toggle('is-liked', !!data.liked);
      btn.setAttribute('aria-pressed', String(!!data.liked));
      const count = btn.querySelector('[data-dc-likes]');
      if (count) count.textContent = String(data.likes);
      if (data.liked && !reduceMotion && typeof btn.animate === 'function') {
        const heart = btn.querySelector('svg');
        if (heart) {
          heart.animate(
            [{ transform: 'scale(1)' }, { transform: 'scale(1.28)' }, { transform: 'scale(1)' }],
            { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
          );
        }
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Lajk se nepodařilo uložit.');
    } finally {
      btn.disabled = false;
    }
  }

  async function shareMessage(btn) {
    const id = btn.dataset.id || '';
    const url = `${location.origin}${location.pathname}?zprava=${encodeURIComponent(id)}#zprava-${encodeURIComponent(id)}`;
    try {
      await navigator.clipboard.writeText(url);
      if (typeof window.notify === 'function') window.notify('Odkaz na zprávu zkopírován.');
      else announce('Odkaz na zprávu zkopírován.');
    } catch {
      window.prompt('Zkopíruj odkaz na zprávu', url);
    }
  }

  function resetDelete(btn) {
    const timer = armTimers.get(btn);
    if (timer) clearTimeout(timer);
    armTimers.delete(btn);
    delete btn.dataset.armed;
    btn.classList.remove('is-armed');
    btn.textContent = 'Smazat';
  }

  function focusFallback() {
    if (mainInput) mainInput.focus();
    else if (heading) heading.focus();
  }

  async function deleteMessage(btn) {
    if (btn.disabled) return;
    if (btn.dataset.armed !== '1') {
      root.querySelectorAll('[data-dc-delete][data-armed="1"]').forEach((other) => {
        if (other !== btn) resetDelete(other);
      });
      btn.dataset.armed = '1';
      btn.classList.add('is-armed');
      btn.textContent = 'Opravdu?';
      armTimers.set(
        btn,
        setTimeout(() => resetDelete(btn), 4000),
      );
      announce('Klikni znovu pro smazání zprávy.');
      return;
    }
    resetDelete(btn);
    btn.disabled = true;
    const item = btn.closest('[data-dc-item]');
    const isReply = !!item && item.classList.contains('dc-reply-item');
    let fallbackTarget = null;
    if (item) {
      if (isReply) {
        const replies = item.closest('[data-dc-replies]');
        const prev = item.previousElementSibling;
        const nextEl = item.nextElementSibling;
        const top = item.closest('.dc-item');
        if (prev) fallbackTarget = prev.querySelector('.dc-msg');
        else if (nextEl) fallbackTarget = nextEl.querySelector('.dc-msg');
        else if (top && replies && replies.parentElement === top) fallbackTarget = top.querySelector(':scope > .dc-msg');
      } else {
        const prev = item.previousElementSibling;
        const nextEl = item.nextElementSibling;
        if (nextEl) fallbackTarget = nextEl.querySelector(':scope > .dc-msg');
        else if (prev) fallbackTarget = prev.querySelector(':scope > .dc-msg');
      }
    }
    try {
      const fd = new FormData();
      fd.set('messageId', btn.dataset.id || '');
      fd.set('next', next);
      const res = await fetch('/api/discussion/delete', {
        method: 'POST',
        body: fd,
        headers: { 'x-requested-with': 'fetch' },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Zprávu se nepodařilo smazat.');
      if (item) {
        const replies = isReply ? item.closest('[data-dc-replies]') : null;
        item.remove();
        if (replies && replies.children.length === 0) replies.hidden = true;
      }
      setTotal(total - (Number(data.removed) || 1));
      if (fallbackTarget && document.contains(fallbackTarget)) fallbackTarget.focus();
      else focusFallback();
      announce('Zpráva byla smazána.');
    } catch (err) {
      btn.disabled = false;
      toast(err instanceof Error ? err.message : 'Zprávu se nepodařilo smazat.');
    }
  }

  async function loadMore() {
    if (!moreBtn || moreBtn.disabled || !nextCursor) return;
    moreBtn.disabled = true;
    try {
      const url = `/api/discussion/list?articleId=${encodeURIComponent(articleId)}&before=${encodeURIComponent(nextCursor)}`;
      const res = await fetch(url, { headers: { accept: 'application/json' } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Starší zprávy se nepodařilo načíst.');
      for (const m of data.messages || []) {
        const li = buildTopItem(m);
        for (const node of li.querySelectorAll('.is-new')) node.classList.remove('is-new');
        li.classList.remove('is-new');
        if (list) list.append(li);
      }
      nextCursor = data.nextCursor || null;
      hasMore = !!data.hasMore && !!nextCursor;
      if (typeof data.total === 'number') setTotal(data.total);
      updateMore();
      announce('Starší zprávy načteny.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Starší zprávy se nepodařilo načíst.');
    } finally {
      if (moreBtn) moreBtn.disabled = false;
    }
  }

  root.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    const likeBtn = target.closest('[data-dc-like]');
    if (likeBtn) {
      toggleLike(likeBtn);
      return;
    }
    const replyBtn = target.closest('[data-dc-reply]');
    if (replyBtn) {
      toggleReplyForm(replyBtn);
      return;
    }
    const cancelBtn = target.closest('[data-dc-cancel]');
    if (cancelBtn) {
      const form = cancelBtn.closest('form');
      const item = form ? form.closest('[data-dc-item]') : null;
      closeReplyForm(form);
      const trigger = item ? item.querySelector('[data-dc-reply]') : null;
      if (trigger) trigger.focus();
      return;
    }
    const shareBtn = target.closest('[data-dc-share]');
    if (shareBtn) {
      shareMessage(shareBtn);
      return;
    }
    const deleteBtn = target.closest('[data-dc-delete]');
    if (deleteBtn) {
      deleteMessage(deleteBtn);
      return;
    }
    if (target.closest('[data-dc-more]')) {
      loadMore();
    }
  });

  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const openForm = root.querySelector('[data-dc-reply-form]:not([hidden])');
    if (!openForm) return;
    e.preventDefault();
    const item = openForm.closest('[data-dc-item]');
    closeReplyForm(openForm);
    const trigger = item ? item.querySelector('[data-dc-reply]') : null;
    if (trigger) trigger.focus();
  });

  root.addEventListener('submit', async (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    const isRoot = form.matches('[data-dc-form]');
    const isReply = form.hasAttribute('data-dc-reply-form');
    if (!isRoot && !isReply) return;
    e.preventDefault();

    const textarea = form.querySelector('textarea');
    const body = textarea ? textarea.value.trim() : '';
    if (!body) {
      if (textarea) textarea.focus();
      return;
    }
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn && submitBtn.disabled) return;
    if (submitBtn) submitBtn.disabled = true;

    try {
      const res = await fetch('/api/discussion/post', {
        method: 'POST',
        body: new FormData(form),
        headers: { 'x-requested-with': 'fetch' },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Zprávu se nepodařilo uložit.');
      const m = data.message;
      if (isRoot) {
        const li = buildTopItem(m);
        if (list) list.prepend(li);
        form.reset();
        updateCounter();
        const newMsg = li.querySelector(':scope > .dc-msg');
        if (newMsg) newMsg.focus();
        announce('Zpráva byla přidána.');
      } else {
        const item = form.closest('[data-dc-item]');
        const replies = item ? item.querySelector(':scope > [data-dc-replies]') : null;
        let newReply = null;
        if (replies) {
          newReply = buildMessage(m, true);
          replies.append(newReply);
          replies.hidden = false;
        }
        form.reset();
        form.hidden = true;
        const trigger = item ? item.querySelector('[data-dc-reply]') : null;
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
        const newMsg = newReply ? newReply.querySelector('.dc-msg') : null;
        if (newMsg) newMsg.focus();
        announce('Odpověď byla přidána.');
      }
      setTotal(total + 1);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Zprávu se nepodařilo uložit.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
})();
