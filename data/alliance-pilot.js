import { cabinetSession } from './alliance-session.js?v=2';
import { lockedCopy, words } from './alliance-pilot-locales.js?v=5';
const api = 'https://uumrupvxvlwwofsydgqd.supabase.co/functions/v1/aoz-alliance-pilot';
const admin = 'https://t.me/MikhailXOne';
const tg = () => window.Telegram?.WebApp;
const lang = () => HubLocales.normalize(document.documentElement.lang) || 'en';
const t = (k) => words[lang()][k];
const paths = {
  board: 'M3 10 12 3l9 7v11h-6v-7H9v7H3z',
  events: 'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',
  members:
    'M7 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM1 21v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M16 5a4 4 0 0 1 0 8m1 2q5 0 5 6',
  leader: 'M3 7l5 4 4-7 4 7 5-4-2 10H5zM6 20h12',
  officers: 'M12 2 3 6v6q0 6 9 10 9-4 9-10V6z',
  pinned: 'M15 3l6 6-4 1-4 4-1 5-7-7 5-1 4-4zM8 16l-6 6',
  tasks: 'M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1',
  memo: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  close: 'M6 6l12 12M18 6 6 18',
  yes: 'M4 13l5 5L20 6',
  no: 'M6 6l12 12M18 6 6 18',
  maybe: 'M8 8a4 4 0 1 1 5 4q-1 0-1 3M12 19v.3',
  add: 'M12 5v14M5 12h14',
  edit: 'M5 15 17 3l4 4L9 19l-6 2zM14 6l4 4',
  code: 'M9 14l6-5M8 10l-3 2a5 5 0 1 0 6 8l3-3M10 7l3-3a5 5 0 0 1 6 8l-3 2',
  retry: 'M20 11a8 8 0 1 0-2 7M20 4v7h-7',
};
function icon(key) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', paths[key]);
  svg.append(path);
  return svg;
}
function el(name, text, cls) {
  const n = document.createElement(name);
  if (text !== undefined && text !== null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function box(cls, ...kids) {
  const n = el('div', null, cls);
  n.append(...kids);
  return n;
}
function line(label, symbol) {
  const n = el('h3', label);
  if (symbol) n.prepend(icon(symbol));
  return n;
}
function btn(label, fn, cls = '', symbol) {
  const n = el('button', label, cls);
  n.type = 'button';
  if (symbol) n.prepend(icon(symbol));
  n.addEventListener('click', fn);
  return n;
}
function fold(label, ...kids) {
  const n = el('details');
  n.append(el('summary', label), ...kids);
  return n;
}
function date(iso) {
  const at = new Date(iso);
  return at.toLocaleString(HubLocales.languageTag(lang()), {
    year: at.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
function local(iso) {
  const d = new Date(iso);
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
// Gallery providers may advertise a generic MIME type or no filename at all.
async function prepareFlag(file) {
  if (!file?.size) throw Error('flagRead');
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const prefix = (...xs) => xs.every((x, i) => bytes[i] === x);
  const mime = prefix(137, 80, 78, 71, 13, 10, 26, 10) ? 'image/png'
    : prefix(255, 216, 255) ? 'image/jpeg'
    : prefix(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8)) === 'WEBP' ? 'image/webp' : '';
  if (!mime) throw Error('flagType');
  // Decode as a raster with the detected type, then strip metadata. A 216 px
  // RGBA square can still fit the upload limit even with incompressible pixels.
  const url = URL.createObjectURL(file.slice(0, file.size, mime));
  const img = new Image(), canvas = el('canvas');
  try {
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw Error('flagDecode');
    }
    if (!img.naturalWidth || !img.naturalHeight) throw Error('flagDecode');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('flagSize');
    for (const edge of [512, 360, 256, 216]) {
      const scale = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(done => canvas.toBlob(done, 'image/png'));
      if (!blob || blob.size > 262144 || !blob.size) continue;
      const payload = new Uint8Array(await blob.arrayBuffer());
      let raw = '';
      for (let i = 0; i < payload.length; i += 8192) {
        raw += String.fromCharCode(...payload.subarray(i, i + 8192));
      }
      return btoa(raw);
    }
    throw Error('flagSize');
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
}

function start() {
  const hero = document.querySelector('#hubHome .hubhero');
  if (!hero || document.querySelector('#aozAlliancePilotEntry')) return;
  const css = el('link');
  css.rel = 'stylesheet';
  css.href = new URL('./alliance-pilot.css?v=3', import.meta.url);
  document.head.append(css);
  const entry = btn('', open);
  entry.id = 'aozAlliancePilotEntry';
  entry.setAttribute('aria-haspopup', 'dialog');
  hero.after(entry);
  const dialog = el('dialog');
  dialog.id = 'aozAlliancePilotDialog';
  const close = btn('', () => dialog.close(), 'ap-icon', 'close');
  const refresh = btn('', () => load(tab), 'ap-icon', 'retry');
  const header = box('ap-header', refresh, el('span', 'AOZ COMMUNITY HUB'), close);
  const body = box('ap-body'), nav = el('nav'), status = el('div', null, 'ap-status');
  body.tabIndex = -1;
  body.autofocus = true;
  status.role = 'status';
  dialog.append(header, body, status, nav);
  document.body.append(dialog);
  let tab = 'board', view = null, ticket = 0, busy = false, issued = null, expanded = '', picking = null;
  function locale() {
    const [label, , , , exit] = lockedCopy[lang()];
    entry.textContent = label + '  ›';
    close.setAttribute('aria-label', exit);
    refresh.setAttribute('aria-label', t('retry'));
    dialog.lang = HubLocales.languageTag(lang());
    dialog.dir = lang() === 'ar' ? 'rtl' : 'ltr';
    dialog.setAttribute('aria-label', label);
    if (dialog.open && !document.hidden) {
      if (offline) visibility();
      else if (!view || mayShow()) render();
    }
  }
  // Only edits made by the user survive a temporary suspension. No snapshot,
  // invite, recipient, file or credentials are kept in this map.
  const drafts = new Map();
  const draftFields = new Set(['pin', 'tasks', 'title', 'tag', 'start', 'destination', 'instructions']);
  const draftKey = (action, event) => action + ':' + (event || '');
  const upload = el('input');
  upload.type = 'file';
  upload.accept = 'image/*';
  upload.hidden = true;
  let phase = 'closed', message = '', operation = 'idle', preparing = false;
  let visit = null, offline = navigator.onLine === false, inactive = tg()?.isActive === false;
  const credential = () => window.AOZ_HUB_GUEST_SESSION ? '' : tg()?.initData || '';
  const session = cabinetSession({
    credential, change,
    request: (payload, signal) => fetch(api, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      redirect: 'error',
      body: JSON.stringify(payload),
      signal,
    }),
  });
  const blocked = () => document.hidden || offline || inactive || !dialog.open;
  const mayShow = () => !blocked() && session.mayShow();
  function controls() {
    busy = preparing || operation !== 'idle';
    body.inert = nav.inert = busy;
    // An uncertain save can only be checked; it must never be sent again.
    refresh.disabled = preparing || operation === 'pending' || phase === 'loading';
    if (busy) dialog.setAttribute('aria-busy', 'true');
    else dialog.removeAttribute('aria-busy');
  }
  function change(state) {
    const { event } = state;
    const wasVisible = !!view, hadCode = !!issued;
    ({ phase, message, operation, view, issued } = state);
    if (event === 'purge' || event === 'hidden') {
      ticket++;
      preparing = false;
      if (event === 'purge') {
        drafts.clear();
        expanded = '';
        visit = null;
        picking = null;
        upload.value = '';
        upload.remove();
      }
    }
    controls();
    if (hadCode && !issued) body.querySelector('.ap-code')?.remove();
    if (event?.saved) {
      drafts.delete(draftKey(event.saved, event.event));
      if (visit) {
        tab = visit.next;
        expanded = visit.detail;
      }
    }
    if (phase === 'closed' || blocked()) {
      body.replaceChildren();
      nav.replaceChildren();
      status.textContent = '';
      return;
    }
    if (event === 'snapshot' || event === 'purge' || wasVisible !== !!view || !view) {
      const scroll = body.scrollTop;
      render();
      if (event === 'snapshot') {
        body.scrollTop = issued ? 0 : (visit?.scroll ?? scroll);
        if (visit?.memo) body.querySelector('[data-event="' + visit.memo + '"]')?.scrollIntoView({ block: 'start' });
        visit = null;
        if (picking?.returned) queueMicrotask(finishPicker);
      }
    } else {
      status.textContent = message ? t(message) : '';
    }
  }
  function switchTab(next, detail = '') {
    if (busy || !mayShow()) return;
    session.dismissCode();
    issued = null;
    tab = next;
    expanded = detail;
    render();
    body.scrollTop = 0;
    session.refresh();
  }
  function open() {
    tab = 'board';
    dialog.showModal();
    void session.open();
    if (blocked()) visibility();
  }
  function visibility() {
    if (!dialog.open) return;
    if (blocked()) {
      session.suspend();
      body.replaceChildren();
      nav.replaceChildren();
      status.textContent = '';
      if (offline && !document.hidden) body.append(box('ap-guest', el('p', t('failed'))));
    } else if (phase === 'denied') render();
    else void session.resume();
  }
  dialog.addEventListener('close', () => session.close());
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', () => {
    session.close();
    if (dialog.open) dialog.close();
  });
  window.addEventListener('offline', () => { offline = true; visibility(); });
  window.addEventListener('online', () => { offline = false; visibility(); });
  window.addEventListener('blur', () => { if (dialog.open) session.suspend(); });
  window.addEventListener('focus', visibility);
  document.addEventListener('freeze', () => { if (dialog.open) session.suspend(); });
  document.addEventListener('resume', visibility);
  tg()?.onEvent?.('deactivated', () => { inactive = true; visibility(); });
  tg()?.onEvent?.('activated', () => { inactive = false; visibility(); });
  function chooseFlag() {
    if (busy || !mayShow()) return;
    picking = { room: view.room, seat: mySeat(), returned: false };
    upload.value = '';
    try {
      upload.click();
    } catch {
      picking = null;
      status.textContent = t('flagRead');
    }
  }
  upload.onchange = upload.oncancel = event => {
    if (!picking) return;
    picking.file = event.type === 'change' ? upload.files?.[0] : null;
    picking.returned = true;
    upload.value = '';
    if (!blocked()) void finishPicker();
  };
  async function finishPicker() {
    const choice = picking;
    if (!choice || !mayShow() || busy) return;
    picking = null;
    if (!choice.file || view.role !== 'R5' || choice.room !== view.room || choice.seat !== mySeat()) return;
    const id = ticket;
    status.textContent = t('flagPreparing');
    preparing = true;
    controls();
    let data;
    try {
      data = await prepareFlag(choice.file);
    } catch (error) {
      if (id === ticket) {
        const reason = ['flagType', 'flagSize', 'flagDecode'].includes(error.message) ? error.message : 'flagRead';
        status.textContent = t(reason);
      }
    } finally {
      if (id === ticket) {
        preparing = false;
        controls();
      }
    }
    if (data && id === ticket && mayShow()) load('board', 'flag', { room: choice.room, file: data });
  }
  new MutationObserver(locale).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  locale();
  function load(next, action, data = {}, detail = '') {
    if (preparing || blocked()) return;
    if (!action) return session.refresh();
    if (busy) return;
    if (action !== 'redeem' && !mayShow()) return;
    if (!credential()) {
      status.textContent = t('telegram');
      return;
    }
    const scroll = tab === next && !['new_event', 'move', 'memo', 'cancel_event', 'board', 'redeem'].includes(action)
      ? body.scrollTop : 0;
    visit = { next, detail, scroll, memo: action === 'memo' ? data.event : '' };
    void session.write(action, data);
  }
  function field(name, label, max, value = '', type = 'text', optional = false) {
    const wrap = el('label', label), i = el(type === 'area' ? 'textarea' : 'input');
    if (type !== 'area') i.type = type;
    i.name = name;
    i.required = !optional;
    i.autocomplete = 'off';
    if (max) i.maxLength = max;
    i.value = value;
    wrap.append(i);
    if (name === 'recipient') {
      i.inputMode = 'numeric';
      i.pattern = '[1-9][0-9]{0,15}';
    }
    if (name === 'code') {
      i.dir = 'ltr';
      i.spellcheck = false;
      i.autocapitalize = 'none';
    }
    return wrap;
  }
  function form(action, fields, args = {}, caption = action, detail = '', target = tab) {
    const f = el('form');
    f.noValidate = true;
    f.dataset.op = action;
    const key = draftKey(action, args.event);
    f.dataset.draftKey = key;
    const draft = drafts.get(key);
    const revision = view?.data_revision;
    const submit = el('button', t(caption), 'ap-primary');
    submit.type = 'submit';
    f.append(...fields, submit);
    if (draft) {
      f.dataset.edited = 'true';
      for (const input of f.querySelectorAll('input,textarea')) {
        if (Object.hasOwn(draft.values, input.name)) input.value = draft.values[input.name];
      }
      if (draft.revision !== revision) {
        submit.disabled = true;
        const warning = box('ap-note', el('p', t('draftConflict')), btn(t('resumeDraft'), () => {
          if (!mayShow() || view.data_revision !== revision) return;
          draft.revision = revision;
          submit.disabled = false;
          warning.remove();
        }));
        f.prepend(warning);
      }
    }
    f.oninput = ({ target }) => {
      if (!draftFields.has(target.name) || !mayShow()) return;
      const edit = drafts.get(key) || { revision, values: {} };
      edit.values[target.name] = target.value;
      drafts.set(key, edit);
      f.dataset.edited = 'true';
    };
    f.onsubmit = (e) => {
      e.preventDefault();
      if (busy || submit.disabled || !f.isConnected) return;
      const data = { ...args };
      if (['board', 'profile', 'move', 'memo', 'new_event'].includes(action)) data.expected_revision = revision;
      for (const input of f.querySelectorAll('input,textarea')) {
        const value = input.value.trim();
        if (!input.validity.valid || (!value && input.required)) {
          input.focus();
          status.textContent = t('check');
          return;
        }
        if (input.name === 'start') {
          const d = new Date(value);
          if (!Number.isFinite(d.getTime()) || d <= new Date() || local(d) !== value) {
            status.textContent = t('check');
            return;
          }
          data.start = d.toISOString();
        } else data[input.name] = value;
      }
      if (action === 'redeem') f.reset();
      void load(target, action, data, detail);
    };
    return f;
  }
  function confirmation(label, action, data, detail = '', cls = 'ap-danger') {
    const b = btn(label, () => {
      if (!b.dataset.confirm) {
        b.dataset.confirm = '1';
        b.textContent = action === 'approve' ? t('confirm') : t('confirm') + ' · ' + label;
        return;
      }
      void load(tab, action, data, detail);
    }, cls);
    b.dataset.op = action;
    return b;
  }
  function guest() {
    const [label, title, hint, request] = lockedCopy[lang()];
    const link = el('a', request, 'ap-primary');
    link.href = admin;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.onclick = (e) => {
      if (tg()?.openTelegramLink) {
        e.preventDefault();
        tg().openTelegramLink(admin);
      }
    };
    body.append(
      box(
        'ap-guest',
        box('ap-lock', icon('lock')),
        el('div', label, 'ap-kicker'),
        el('h2', title),
        el('p', hint),
        link,
        fold(t('enter'), form('redeem', [field('code', t('code'), 24)], {}, 'enter', '', 'board')),
      ),
    );
  }
  function render() {
    if (view && !mayShow()) return;
    const focus = document.activeElement;
    const formKey = focus?.form?.dataset.draftKey;
    const keepFocus = formKey && draftFields.has(focus.name) && drafts.has(formKey);
    const start = keepFocus && focus.selectionStart;
    const end = keepFocus && focus.selectionEnd;
    body.replaceChildren();
    nav.replaceChildren();
    status.textContent = message ? t(message) : '';
    if (!view) {
      if (phase === 'denied') return guest();
      status.textContent = '';
      body.append(box('ap-guest', box('ap-lock', icon('lock')), el('p', t(message || 'loading'))));
      return;
    }
    if (issued) {
      const show = el('code', issued.code);
      show.dir = 'ltr';
      const copy = btn(t('copy'), async () => {
        try {
          if (!mayShow() || !show.isConnected) return;
          await navigator.clipboard.writeText(show.textContent);
          copy.textContent = t('copied');
        } catch {
          if (show.isConnected) getSelection().selectAllChildren(show);
        }
      });
      body.append(
        box(
          'ap-card ap-code',
          line(t('code'), 'code'),
          show,
          el('p', t('expires') + ' · ' + date(issued.expires)),
          copy,
          btn(lockedCopy[lang()][4], () => {
            if (!mayShow()) return;
            session.dismissCode();
            issued = null;
            render();
          }),
        ),
      );
    }
    if (view.room) {
      for (const name of ['board', 'events', 'members']) {
        const b = btn(t(name), () => switchTab(name), '', name);
        b.dataset.tab = name;
        if (name === tab) b.setAttribute('aria-current', 'page');
        nav.append(b);
      }
      ({ board, events, members })[tab]();
    }
    if (view.admin && (!view.room || tab === 'members')) management();
    for (const f of body.querySelectorAll('form[data-edited]')) {
      const panel = f.closest('details');
      if (panel) panel.open = true;
      if (keepFocus && f.dataset.draftKey === formKey) {
        const input = f.elements.namedItem(focus.name);
        input?.focus({ preventScroll: true });
        if (input && start !== null && end !== null) input.setSelectionRange(start, end);
      }
    }
  }
  const roomArgs = () => ({ room: view.room });
  function profileFields(r = {}) {
    return [field('title', t('title'), 80, r.title), field('tag', t('tag'), 10, r.tag)];
  }
  function board() {
    const r = view, flag = box('ap-flag');
    if (r.flag) {
      const img = el('img');
      img.alt = '';
      img.src = 'data:image/png;base64,' + r.flag;
      flag.append(img);
    } else {
      const tag = r.tag || Array.from(r.title).slice(0, 2).join('').toUpperCase();
      const label = el('bdi', tag);
      label.className = Array.from(tag).length > 4 ? 'ap-long-tag' : '';
      flag.append(label);
    }
    const title = el('h2', r.title + (r.tag ? ' [' + r.tag + ']' : ''));
    title.dir = 'auto';
    body.append(box('ap-identity', flag, box('ap-id', title, box('ap-badge', icon('lock'), t('pilot')))));
    const e = r.events.find(upcoming);
    const panel = box('ap-card ap-next', line(t('next'), 'events'));
    if (e) {
      const count = Object.keys(e.replies).length, total = r.people.length;
      const meter = el('progress');
      meter.max = total;
      meter.value = count;
      meter.setAttribute('aria-label', t('answered'));
      panel.append(
        el('h2', e.title),
        el('strong', date(e.start), 'ap-when'),
        el('small', t('local')),
        box('ap-count', icon('members'), t('answered') + ' · ' + count + ' / ' + total),
        meter,
      );
      if (needsReply(e)) panel.append(el('p', t('again'), 'ap-warn'));
    } else panel.append(el('p', t('empty')));
    panel.append(
      btn(t(e ? 'respond' : 'new_event'), () => switchTab('events', e ? '' : 'new_event'), 'ap-primary'),
    );
    body.append(panel);
    for (const [key, sym] of [['pinned', 'pinned'], ['tasks', 'tasks']]) {
      const text = r[key === 'pinned' ? 'pin' : 'tasks'];
      body.append(box('ap-card ap-note', line(t(key), sym), el('p', text || t('empty'))));
    }
    body.append(fold(
      t('edit') + ' · ' + t('board'),
      form(
        'board',
        [
          field('pin', t('pinned'), 360, r.pin, 'area', true),
          field('tasks', t('tasks'), 480, r.tasks, 'area', true),
        ],
        roomArgs(),
        'save',
      ),
    ));
    if (r.role === 'R5') {
      // The native input stays attached while Android hides and resumes the WebView.
      if (!upload.isConnected) dialog.append(upload);
      const pick = box('ap-file', btn(t('edit') + ' · ' + t('flag'), chooseFlag));
      const edit = fold(
        t('profile'),
        form('profile', profileFields(r), roomArgs(), 'save'),
        el('p', t('image')),
        pick,
      );
      if (r.flag) edit.append(confirmation(t('deleteFlag'), 'flag', { ...roomArgs(), file: '' }));
      body.append(edit);
    }
  }
  function upcoming(e) {
    return !e.cancelled && Date.parse(e.start) > Date.now();
  }
  function mySeat() {
    return view.people.find((p) => p.me).seat;
  }
  function needsReply(e) {
    return e.moves.length && !e.replies[mySeat()];
  }
  function person(p) {
    return p.label + (p.me ? ' · ' + t('you') : '');
  }
  function events() {
    const add = fold(
      '+ ' + t('new_event'),
      form('new_event', [
        field('title', t('event'), 100),
        field('start', t('start') + ' · ' + t('local'), 0, '', 'datetime-local'),
      ], roomArgs()),
    );
    add.open = expanded === 'new_event';
    body.append(line(t('events'), 'events'), add);
    if (!view.events.length) body.append(el('p', t('empty')));
    for (const e of view.events) {
      const args = { ...roomArgs(), event: e.id, revision: e.revision };
      const wrap = box('ap-event'), current = upcoming(e), me = mySeat();
      wrap.dataset.event = e.id;
      const card = box(
        'ap-card ap-event-title',
        line(e.title, 'events'),
        el('p', date(e.start) + ' · ' + t('local')),
      );
      wrap.append(card);
      if (e.cancelled) card.append(el('strong', t('cancelled'), 'ap-warn'));
      if (current) {
        if (needsReply(e)) card.append(el('p', t('again'), 'ap-warn'));
        const group = box('ap-answers');
        for (const answer of ['yes', 'no', 'maybe']) {
          const b = btn(t(answer), () => load(tab, 'respond', { ...args, answer }), '', answer);
          b.dataset.answer = answer;
          b.setAttribute('aria-pressed', String(e.replies[me] === answer));
          group.append(b);
        }
        wrap.append(group);
      }
      for (const squad of ['main', 'reserve']) {
        const card = box('ap-squad', line(t(squad), 'members'));
        const people = view.people.filter((p) => e.roster[p.seat] === squad);
        for (const p of people) {
          const reply = e.replies[p.seat] || 'unanswered';
          card.append(box('ap-row', el('bdi', person(p)), el('span', t(reply), 'ap-' + reply)));
        }
        if (!people.length) card.append(el('small', t('empty')));
        wrap.append(card);
      }
      const memo = box('ap-card ap-memo', line(t('memo'), 'memo'));
      memo.append(el('b', date(e.start) + ' · ' + t(e.roster[me] || 'none')));
      if (e.destination) memo.append(el('p', e.destination), el('p', e.instructions));
      else memo.append(el('small', t('empty')));
      wrap.append(memo, el('small', t('plan')));
      if (current) {
        const roster = fold(t('lineup'));
        roster.open = expanded === 'lineup' + e.id;
        for (const p of view.people) {
          const row = box('ap-pick');
          row.dataset.seat = p.seat;
          roster.append(el('p', person(p) + ' · ' + t(e.replies[p.seat] || 'unanswered')), row);
          for (const squad of ['main', 'reserve', 'none']) {
            const b = btn(t(squad), () => load(tab, 'lineup', { ...args, seat: p.seat, squad }, 'lineup' + e.id));
            b.dataset.squad = squad;
            b.setAttribute('aria-pressed', String((e.roster[p.seat] || 'none') === squad));
            row.append(b);
          }
        }
        wrap.append(
          roster,
          fold(
            t('briefing'),
            form(
              'memo',
              [
                field('destination', t('destination'), 120, e.destination),
                field('instructions', t('instructions'), 480, e.instructions, 'area'),
              ],
              args,
              'publish',
            ),
          ),
          fold(
            t('move'),
            form(
              'move',
              [field('start', t('start') + ' · ' + t('local'), 0, local(e.start), 'datetime-local')],
              args,
            ),
          ),
          confirmation(t('cancel_event'), 'cancel_event', args),
        );
      }
      if (e.moves.length || e.history.length) {
        const hist = fold(t('history'));
        for (const m of e.moves) hist.append(el('p', date(m.start) + ' · ' + t(m.answer || 'unanswered')));
        for (const h of e.history) {
          hist.append(
            el('p', date(h.at) + ' · ' + t(h.old) + ' → ' + t(h.answer) + (h.late ? ' · ' + t('late') : '')),
          );
        }
        wrap.append(hist);
      }
      if (current) body.append(wrap);
      else body.append(fold(e.title + ' · ' + (e.cancelled ? t('cancelled') : date(e.start)), wrap));
    }
  }
  function invitations(room, rank) {
    const list = room.invites, op = rank === 'R5' ? 'issue_leader' : 'issue_officer';
    const detail = rank === 'R5' ? 'admin' : 'invites';
    const holder = box('ap-invites');
    if (rank === 'R5') {
      if (!room.assigned && !list.some(p => ['pending', 'issued'].includes(p.status))) {
        const issue = btn(t(op), () => load(tab, op, { room: room.id }, detail), 'ap-primary', 'add');
        issue.dataset.invite = rank;
        holder.append(el('p', t('leaderCode')), issue);
      }
    } else {
      const reveal = btn(
        t(op),
        () => {
          issue.hidden = !issue.hidden;
          reveal.setAttribute('aria-expanded', String(!issue.hidden));
          reveal.className = issue.hidden ? 'ap-primary' : '';
          reveal.replaceChildren(
            icon(issue.hidden ? 'add' : 'close'),
            issue.hidden ? t(op) : lockedCopy[lang()][4],
          );
          if (!issue.hidden) issue.querySelector('input').focus();
        },
        'ap-primary',
        'add',
      );
      reveal.dataset.invite = rank;
      reveal.setAttribute('aria-expanded', 'false');
      const issue = box(
        'ap-issue',
        el('p', t('once')),
        form(
          op,
          [field('recipient', t('recipient'), 16, '', 'text', true)],
          { room: room.id || room.room },
          op,
          detail,
        ),
      );
      issue.hidden = true;
      holder.append(reveal, issue);
    }
    const all = fold(t('invites') + ' · ' + list.length);
    all.open = expanded === detail || list.some((i) => i.status === 'pending');
    for (const i of list) {
      const args = { room: room.id || room.room, pass: i.id };
      const row = box(
        'ap-ticket',
        el('b', i.rank + ' · ' + t(i.status)),
        el(
          'p',
          [i.label, rank === 'R4' && (i.claimant || i.recipient), t('expires') + ' ' + date(i.expires)].filter(Boolean).join(' · '),
        ),
      );
      if (rank === 'R4' && i.status === 'pending') row.append(confirmation(t('approve'), 'approve', args, detail, 'ap-primary'));
      if (['issued', 'pending'].includes(i.status)) {
        row.append(confirmation(t('withdraw'), 'withdraw', args, detail));
      }
      all.append(row);
    }
    if (list.length) holder.append(all);
    return holder;
  }
  function members() {
    const r = view;
    body.append(line(t('members'), 'members'));
    for (const [rank, key] of [['R5', 'leader'], ['R4', 'officers']]) {
      const staff = r.people.filter((p) => p.role === rank);
      const card = box('ap-card', line(t(key) + ' · ' + rank, key));
      if (!staff.length) card.append(el('p', t('empty')));
      for (const p of staff) {
        const row = box('ap-row', el('bdi', person(p)));
        if (r.role === 'R5' && rank === 'R4') {
          row.append(confirmation(t('remove'), 'remove', { ...roomArgs(), seat: p.seat }));
        }
        card.append(row);
      }
      body.append(card);
    }
    if (r.role === 'R5') {
      body.append(invitations(r, 'R4'), box('ap-card ap-help', line(t('code'), 'code'), el('p', t('once'))));
    }
    const log = fold(t('log'));
    for (const a of r.log) {
      log.append(
        box(
          'ap-ticket',
          el('bdi', a.actor + ' · ' + t(a.action)),
          el('p', [a.subject, date(a.at)].filter(Boolean).join(' · ')),
        ),
      );
    }
    if (!r.log.length) log.append(el('p', t('empty')));
    body.append(log);
  }
  function management() {
    const panel = fold('Hub · ' + t('pilot'));
    panel.open = !view.room || expanded === 'admin';
    panel.append(
      confirmation(t(view.paused ? 'reopen' : 'close_room') + ' · ' + t('pilot'), 'pause', {
        paused: !view.paused,
      }, 'admin'),
    );
    if (!view.paused) {
      panel.append(fold('+ ' + t('create'), form('create', profileFields(), {}, 'save', 'admin')));
      for (const room of view.admin) {
        const card = box('ap-card', line(room.title + (room.tag ? ' [' + room.tag + ']' : '')));
        if (!room.closed) card.append(invitations(room, 'R5'));
        card.append(
          confirmation(t(room.closed ? 'reopen' : 'close_room'), 'close_room', {
            room: room.id,
            closed: !room.closed,
          }, 'admin'),
        );
        panel.append(card);
      }
    }
    body.append(panel);
  }
  if (
    tg()?.initDataUnsafe?.start_param === 'alliance_pilot' ||
    new URL(location.href).searchParams.get('tgWebAppStartParam') === 'alliance_pilot'
  ) open();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
