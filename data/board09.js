/* International listings. The host application activates this module after v9 access succeeds. */
window.AOZBoard09 = (() => {
  'use strict';

  const games = ['global', 'v1', 'v3'];
  const currencies = ['USD', 'EUR', 'RUB', 'CNY'];
  const reasons = ['spam', 'scam', 'prohibited', 'abuse', 'other'];
  const roles = ['member', 'tester', 'moderator', 'blocked'];
  const notices = {
    approved: 'notice_approved', rejected: 'notice_rejected', hidden: 'notice_closed',
    closed: 'notice_closed', expired: 'notice_expired', report_resolved: 'notice_report_resolved',
  };
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const isOwner = role => role === 'owner';
  const canModerate = role => ['owner', 'moderator'].includes(role);
  const safeId = value => typeof value === 'string' && uuid.test(value);
  const validUsername = value => typeof value === 'string' && /^[A-Za-z0-9_]{5,32}$/.test(value);
  const first = value => Array.isArray(value) ? value : [];
  const imageLimit = 5;

  function targetUrl(value, fallback) {
    try {
      const url = new URL(value || fallback);
      return url.protocol === 'https:' ||
        (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))
        ? url : null;
    } catch {
      return null;
    }
  }

  function install({ root, config, language, telegram, prepareImage, onAvailable, onBackState }) {
    const endpoint = targetUrl(config.endpoint);
    const locales = window.AOZBoard09Locales;
    if (!endpoint || !locales) return null;
    const launchUrl = targetUrl(config.launchUrl);
    const imageOrigin = targetUrl(config.imageOrigin, endpoint.origin)?.origin;
    const strings = (key, vars) => locales.t(language(), key, vars);
    const displayLanguage = () => locales.bcp47(language());
    const formatNumber = value => new Intl.NumberFormat(displayLanguage()).format(value);
    const formatDate = value => {
      const date = new Date(value);
      return value && Number.isFinite(date.getTime())
        ? new Intl.DateTimeFormat(displayLanguage(), { dateStyle: 'medium' }).format(date) : '';
    };
    const categoryName = slug => {
      const key = 'category_' + slug;
      return locales.has(language(), key) ? strings(key) : slug;
    };

    let role = '';
    let categories = [];
    let tab = 'feed';
    let view = 'collection';
    let adminTab = 'moderation';
    let sequence = 0;
    let busy = false;
    let message = null;
    let filters = {};
    let filterDraft = {};
    let filtersOpen = false;
    let collection = null;
    let detail = null;
    let draft = null;
    let gallery = null;
    let unconfirmed = null;
    let reportDraft = null;

    const node = (tag, cls, text) => {
      const element = document.createElement(tag);
      if (cls) element.className = cls;
      if (text !== undefined && text !== null) element.textContent = text;
      return element;
    };
    const button = (key, click, { className = '', primary = false, pressed, disabled = false, vars } = {}) => {
      const element = node('button', className || (primary ? 'b9-primary' : ''), strings(key, vars));
      element.type = 'button';
      element.disabled = disabled;
      if (pressed !== undefined) element.setAttribute('aria-pressed', String(pressed));
      element.addEventListener('click', click);
      return element;
    };
    const actions = (...elements) => {
      const wrapper = node('div', 'b9-actions');
      wrapper.append(...elements.filter(Boolean));
      return wrapper;
    };
    const status = node('p', 'b9-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    function setMessage(key, error = false) {
      message = key ? { key, error } : null;
      renderStatus();
    }

    function renderStatus() {
      status.toggleAttribute('data-error', message?.error === true);
      status.textContent = message ? strings(message.key) : '';
    }

    function errorMessage(code) {
      const aliases = { telegram_auth: 'telegram_auth', unavailable: 'disabled', forbidden: 'forbidden',
        invalid: 'invalid', bad_action: 'invalid', image: 'image', category_disabled: 'disabled',
        limit: 'limit', rate: 'rate', expired: 'stale', not_found: 'not_found', conflict: 'conflict',
        stale: 'stale', blocked: 'blocked', owner_only: 'owner_only' };
      setMessage('error_' + (aliases[code] || 'default'), true);
    }

    async function api(action, parameters = {}) {
      const initData = telegram()?.initData;
      if (!initData) return { ok: false, error: 'telegram_auth' };
      try {
        const response = await fetch(endpoint.href, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...parameters, api: 9, action, initData }),
          credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
        });
        const result = await response.json();
        return result && typeof result === 'object' ? result : { ok: false };
      } catch {
        return { ok: false };
      }
    }

    const field = (key, id, options = {}) => {
      const { choices, value = '', type = 'text', placeholder, required = false, wide = false } = options;
      const label = node('label', 'b9-field' + (wide ? ' b9-wide' : ''));
      label.htmlFor = id;
      label.append(node('span', '', strings(key)));
      let control;
      if (choices) {
        control = node('select');
        for (const [name, caption] of choices) control.add(new Option(caption, name));
      } else if (type === 'textarea') {
        control = node('textarea');
        control.rows = 5;
      } else {
        control = node('input');
        control.type = type;
      }
      control.id = id;
      control.name = id;
      control.required = required;
      control.value = value ?? '';
      if (placeholder) control.placeholder = strings(placeholder);
      if (options.maxLength) control.maxLength = options.maxLength;
      if (options.min !== undefined) control.min = options.min;
      if (options.max !== undefined) control.max = options.max;
      if (options.step !== undefined) control.step = options.step;
      label.append(control);
      return { label, control };
    };

    const gameChoices = () => games.map(game => [game, strings('game_' + game)]);
    const allowedCategory = entry => entry.enabled === true &&
      !(entry.game === 'global' && entry.category === 'account_sale');

    function categoryChoices(game) {
      return [...new Set(categories.filter(entry => allowedCategory(entry) && (!game || entry.game === game))
        .map(entry => entry.category))].map(slug => [slug, categoryName(slug)]);
    }

    const currencyChoices = () => currencies.map(code => [code, code]);
    const dateEntry = (key, value) => (value && formatDate(value) ? [key, formatDate(value)] : null);
    const stat = (key, value) => {
      const pair = node('div');
      pair.append(node('dt', '', strings(key)), node('dd', '', value));
      return pair;
    };
    const panel = (title, ...children) => {
      const wrapper = node('section', 'b9-panel');
      if (title) wrapper.append(node('h3', '', strings(title)));
      wrapper.append(...children.filter(Boolean));
      return wrapper;
    };
    const empty = key => node('p', 'b9-muted', strings(key));
    const safePhoto = value => {
      try {
        const source = new URL(value);
        return source.origin === imageOrigin && source.pathname.startsWith('/storage/v1/object/sign/')
          ? source.href : '';
      } catch {
        return '';
      }
    };

    function showImage(index, urls, title) {
      if (gallery?.open) gallery.close();
      const dialog = node('dialog', 'b9-dialog');
      const image = node('img');
      const update = next => {
        index = (next + urls.length) % urls.length;
        image.src = urls[index];
        image.alt = title;
      };
      const exit = () => {
        if (dialog.open) dialog.close();
      };
      dialog.setAttribute('aria-label', strings('photos'));
      dialog.append(image, actions(
        urls.length > 1 && button('galleryPrevious', () => update(index - 1)),
        button('galleryClose', exit),
        urls.length > 1 && button('galleryNext', () => update(index + 1)),
      ));
      update(index);
      root.append(dialog);
      gallery = dialog;
      dialog.addEventListener('close', () => {
        dialog.remove();
        if (gallery === dialog) gallery = null;
        onBackState();
      }, { once: true });
      dialog.showModal();
      onBackState();
    }

    function filterForm() {
      const form = node('form', 'b9-panel');
      form.setAttribute('aria-label', strings('filters'));
      const query = field('search', 'b9-query', {
        type: 'search', value: filterDraft.q, placeholder: 'searchPlaceholder', maxLength: 120,
      });
      query.control.addEventListener('input', () => { filterDraft.q = query.control.value; });
      const details = node('details', 'b9-filters');
      details.open = filtersOpen;
      details.addEventListener('toggle', () => { filtersOpen = details.open; });
      details.append(node('summary', '', strings('filters')));
      const group = node('div', 'b9-fields');
      const options = [
        ['game', 'game', { choices: [['', strings('allGames')], ...gameChoices()] }],
        ['category', 'category', { choices: [['', strings('allCategories')], ...categoryChoices(filterDraft.game)] }],
        ['world', 'world', { maxLength: 40 }],
        ['currency', 'currency', { choices: [['', strings('anyCurrency')], ...currencyChoices()] }],
        ['priceMin', 'price_min', { type: 'number', min: 0, step: '0.01' }],
        ['priceMax', 'price_max', { type: 'number', min: 0, step: '0.01' }],
        ['levelMin', 'level_min', { type: 'number', min: 1, max: 999 }],
        ['levelMax', 'level_max', { type: 'number', min: 1, max: 999 }],
        ['powerMin', 'power_min', { type: 'number', min: 0 }],
        ['powerMax', 'power_max', { type: 'number', min: 0 }],
      ];
      for (const [key, name, props] of options) {
        const entry = field(key, 'b9-filter-' + name, { ...props, value: filterDraft[name] });
        entry.control.addEventListener('input', () => {
          filterDraft[name] = entry.control.value;
          if (name === 'game') {
            filterDraft.category = '';
            const category = form.querySelector('#b9-filter-category');
            category.replaceChildren(new Option(strings('allCategories'), ''),
              ...categoryChoices(filterDraft.game).map(([value, label]) => new Option(label, value)));
          }
        });
        group.append(entry.label);
      }
      const apply = button('apply', () => {}, { primary: true });
      apply.type = 'submit';
      form.addEventListener('submit', event => {
        event.preventDefault();
        filters = Object.fromEntries(Object.entries(filterDraft).filter(([, value]) => value.trim() !== ''));
        loadCollection();
      });
      details.append(group);
      form.append(query.label, details, actions(apply, button('clear', () => {
        filterDraft = {};
        filters = {};
        loadCollection();
      })));
      return form;
    }

    function listingMetadata(listing) {
      const meta = node('dl', 'b9-meta');
      const rows = [
        listing.world && ['world', listing.world], listing.city_level != null && ['cityLevel', formatNumber(listing.city_level)],
        listing.power != null && ['power', formatNumber(listing.power)],
        dateEntry('expires', listing.expires_at),
      ];
      for (const entry of rows.filter(Boolean)) meta.append(stat(...entry));
      return meta;
    }

    function listingHeader(listing, label = listing.title, withStatus = false) {
      const badges = node('div', 'b9-pills');
      badges.append(node('span', 'b9-pill', strings('game_' + listing.game)),
        node('span', 'b9-pill', categoryName(listing.category)));
      if (withStatus && listing.status) {
        const key = 'status_' + listing.status;
        const badge = node('span', 'b9-pill', locales.has(language(), key) ? strings(key) : strings('pendingModeration'));
        badge.dataset.tone = listing.status;
        badges.append(badge);
      }
      const header = node('header');
      header.append(badges, node('h3', '', label));
      if (listing.price != null && currencies.includes(listing.currency)) {
        header.append(node('p', 'b9-price', new Intl.NumberFormat(displayLanguage(), {
          style: 'currency', currency: listing.currency,
        }).format(listing.price)));
      }
      return header;
    }

    function listingCard(listing, admin = false) {
      const article = node('article', 'b9-card');
      article.append(listingHeader(listing, listing.title, admin || tab === 'mine'), listingMetadata(listing));
      if (listing.description) article.append(node('p', 'b9-summary', listing.description));
      const photoCount = Number(listing.image_count) || 0;
      const footer = actions(button('detail', () => {
        if (admin) showModeration(listing);
        else openDetail(listing.id);
      }));
      if (photoCount > 0) footer.prepend(node('span', 'b9-muted', strings('imageCount', { count: photoCount })));
      article.append(footer);
      if (tab === 'mine' && listing.draft) article.append(empty('pendingModeration'));
      return article;
    }

    function collectionView() {
      const container = node('div', 'b9-list');
      if (tab === 'feed') container.append(filterForm());
      if (tab === 'mine') {
        const canPost = categories.some(allowedCategory);
        container.append(actions(button('newListing', () => startForm(), { primary: true, disabled: !canPost }),
          button('refresh', () => loadCollection())));
        if (!canPost) container.append(empty('categoryUnavailable'));
      }
      const rows = collection?.listings || [];
      if (collection?.loading && !rows.length) container.append(empty('loading'));
      else if (!rows.length) container.append(panel('', empty(tab === 'mine' ? 'emptyMine' : 'empty')));
      else for (const listing of rows) container.append(listingCard(listing));
      if (collection?.next) container.append(button('more', () => loadCollection(collection.next), { disabled: collection.loading }));
      return container;
    }

    async function loadCollection(cursor) {
      const step = ++sequence;
      const listings = cursor ? collection.listings : [];
      collection = { loading: true, listings, next: cursor || null };
      setMessage(null);
      render();
      const params = tab === 'feed' ? filters : {};
      const result = await api(tab === 'mine' ? 'mine' : 'list', { ...params, cursor, limit: 20 });
      if (sequence !== step) return;
      collection = { loading: false, listings: [...listings, ...first(result.listings)], next: result.next || null };
      if (!result.ok) errorMessage(result.error);
      render();
    }

    function navigate(nextView) {
      sequence++;
      view = nextView;
      setMessage(null);
      render();
      window.scrollTo(0, 0);
    }

    async function openDetail(id, retain = false) {
      if (!safeId(id)) return;
      const previous = retain ? detail : null;
      detail = { id, loading: true, listing: previous?.listing, photos: previous?.photos };
      if (!retain) navigate('detail');
      else render();
      const step = sequence;
      const result = await api('detail', { id, lang: language() });
      if (step !== sequence || view !== 'detail') return;
      if (!result.ok) {
        detail.loading = false;
        errorMessage(result.error);
      } else {
        detail = { id, listing: result.listing, translation: result.translation,
          original: previous?.original, photos: previous?.photos };
      }
      render();
    }

    async function loadPhotos() {
      if (busy || !detail?.listing) return;
      const current = detail;
      const result = await api('images', { id: current.listing.id, revision_id: current.listing.revision_id });
      if (detail !== current) return;
      if (!result.ok) errorMessage(result.error);
      else current.photos = first(result.urls).map(safePhoto).filter(Boolean).slice(0, imageLimit);
      render();
    }

    function photosView() {
      if (!detail?.listing || !Number(detail.listing.image_count)) return null;
      if (!detail.photos) return panel('photos', button('showPhotos', loadPhotos));
      if (!detail.photos.length) return panel('photos', empty('noPhotos'));
      const list = node('div', 'b9-photos');
      detail.photos.forEach((url, index) => {
        const image = node('img');
        image.src = url;
        image.alt = '';
        image.loading = 'lazy';
        image.referrerPolicy = 'no-referrer';
        const open = button('showPhotos', () => showImage(index, detail.photos, detail.listing.title));
        open.setAttribute('aria-label', strings('photos') + ' ' + formatNumber(index + 1));
        open.replaceChildren(image);
        list.append(open);
      });
      return panel('photos', list);
    }

    function telegramLink(raw) {
      const tg = telegram();
      if (!tg?.openTelegramLink) return false;
      try {
        tg.openTelegramLink(raw);
        return true;
      } catch {
        return false;
      }
    }

    async function contactSeller() {
      const id = detail.id;
      const result = await api('contact', { id });
      if (detail?.id !== id || view !== 'detail') return;
      if (!result.ok) { errorMessage(result.error); return; }
      const username = result.username?.replace?.(/^@/, '');
      if (!validUsername(username)) { setMessage('contactUnavailable', true); return; }
      const url = 'https://t.me/' + username;
      if (!telegramLink(url)) {
        detail.contactUrl = url;
        render();
      }
    }

    function sharedLink(id) {
      if (!launchUrl || launchUrl.origin !== 'https://t.me' || !safeId(id)) return '';
      const url = new URL(launchUrl);
      url.searchParams.set('startapp', 'board_' + id);
      return url.href;
    }

    async function shareListing(id) {
      const url = sharedLink(id);
      if (!url) { setMessage('copyFailed', true); return; }
      try {
        await navigator.clipboard.writeText(url);
        setMessage('shareCopied');
      } catch {
        const share = 'https://t.me/share/url?' + new URLSearchParams({ url });
        if (!telegramLink(share)) {
          detail.shareUrl = url;
          setMessage('copyFailed', true);
          render();
        }
      }
    }

    function confirmAction(key, callback) {
      unconfirmed = { key, callback };
      render();
      onBackState();
      root.querySelector('.b9-confirm')?.scrollIntoView({ block: 'nearest' });
    }

    function confirmationView() {
      if (!unconfirmed) return null;
      const box = panel('', node('p', '', strings(unconfirmed.key)), actions(
        button('cancel', () => { unconfirmed = null; render(); }),
        button('confirm', () => {
          const callback = unconfirmed.callback;
          unconfirmed = null;
          callback();
        }, { className: 'b9-danger', disabled: busy }),
      ));
      box.classList.add('b9-confirm');
      return box;
    }

    function detailView() {
      const column = node('div', 'b9-list');
      if (!detail?.listing) {
        column.append(panel('', empty(detail?.loading ? 'loading' : 'error_not_found')));
        return column;
      }
      const item = detail.listing;
      const translation = detail.translation;
      const translated = !detail.original && typeof translation?.title === 'string' &&
        typeof translation?.description === 'string';
      const card = panel('', listingHeader(item, translated ? translation.title : item.title, item.own),
        listingMetadata(item), node('p', 'b9-description', translated ? translation.description : item.description));
      card.querySelector('.b9-description').dir = 'auto';
      if (typeof translation?.title === 'string' && typeof translation?.description === 'string') {
        card.append(actions(node('span', 'b9-muted', strings(translated ? 'translated' : 'original')),
          button(translated ? 'viewOriginal' : 'viewTranslated', () => {
            detail.original = translated;
            render();
          })));
      } else if (!detail.loading && translation?.state && translation.state !== 'same_language') {
        card.append(empty('translationUnavailable'));
      }
      if (item.draft || ['pending', 'rejected', 'uploading'].includes(item.status)) {
        card.append(empty('pendingModeration'));
        const reason = item.draft?.reason || item.reason;
        if (reason) card.append(node('p', 'b9-muted', reason));
      }
      const footer = actions(
        item.own && item.status !== 'deleted' && button('edit', () => startForm(item), { disabled: busy }),
        item.own && ['published', 'closed', 'expired', 'rejected'].includes(item.status) &&
          button('renew', () => confirmAction('confirmRenew', () => renewListing(item)), { disabled: busy }),
        item.own && item.status === 'published' && button('hideListing',
          () => confirmAction('confirmHide', () => changeListing('close', item.id, 'closed')), { disabled: busy }),
        item.own && item.status !== 'deleted' && button('delete',
          () => confirmAction('confirmDelete', () => changeListing('delete', item.id, 'deleted')), { className: 'b9-danger', disabled: busy }),
        !item.own && item.status === 'published' && button('contact', contactSeller, { primary: true }),
        !item.own && item.status === 'published' && button('report', () => {
          reportDraft = { id: item.id, reason: '', note: '' };
          navigate('report');
        }),
        item.status === 'published' && !!sharedLink(item.id) && button('share', () => shareListing(item.id)),
      );
      if (detail.contactUrl) {
        const link = node('a', 'b9-link', strings('contact'));
        link.href = detail.contactUrl;
        link.rel = 'noopener noreferrer';
        link.target = '_blank';
        footer.append(link);
      }
      if (detail.shareUrl) {
        const link = node('a', 'b9-link', detail.shareUrl);
        link.href = detail.shareUrl;
        link.rel = 'noopener noreferrer';
        card.append(link);
      }
      card.append(footer);
      column.append(card);
      const pictures = photosView();
      if (pictures) column.append(pictures);
      const confirmation = confirmationView();
      if (confirmation) column.append(confirmation);
      return column;
    }

    const requests = () => crypto.randomUUID();

    function startForm(listing) {
      const source = listing?.draft || listing || {};
      draft = {
        id: listing?.id || null,
        values: {
          game: source.game || '', category: source.category || '', world: source.world || '', title: source.title || '',
          description: source.description || '', price: source.price ?? '', currency: source.currency || '',
          city_level: source.city_level ?? '', power: source.power ?? '', contact: source.contact || '',
          source_lang: source.source_lang || language(),
        },
        keepImages: Boolean(source.image_count), existing: Number(source.image_count) || 0,
        files: [], images: null, request: null,
      };
      navigate('form');
    }

    const revoke = newFile => URL.revokeObjectURL(newFile.url);

    function replaceFiles(items) {
      if (items.length > imageLimit) {
        setMessage('photoLimit', true);
        return;
      }
      if (items.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size ||
        file.size > 20_000_000)) {
        setMessage('error_image', true);
        return;
      }
      draft.files.forEach(revoke);
      draft.files = items.map(file => ({ file, url: URL.createObjectURL(file) }));
      draft.keepImages = false;
      draft.images = null;
      draft.request = null;
      setMessage(null);
      render();
    }

    function discardDraft() {
      draft?.files.forEach(revoke);
      draft = null;
    }

    function editPhotos() {
      const entries = [];
      const uploader = field('photos', 'b9-photos', { type: 'file', wide: true });
      uploader.control.accept = 'image/jpeg,image/png,image/webp';
      uploader.control.multiple = true;
      uploader.control.addEventListener('change', () => replaceFiles([...uploader.control.files]));
      entries.push(uploader.label, empty('photosHelp'));
      if (draft.existing && draft.keepImages) {
        entries.push(actions(node('p', 'b9-muted', strings('imageCount', { count: draft.existing })),
          button('removePhoto', () => {
            draft.keepImages = false;
            draft.request = null;
            render();
          })));
      } else if (draft.existing && !draft.files.length) {
        entries.push(button('keepPhotos', () => {
          draft.keepImages = true;
          draft.request = null;
          render();
        }));
      }
      if (draft.files.length) {
        const gallery = node('div', 'b9-photos');
        draft.files.forEach((file, index) => {
          const fig = node('figure');
          const preview = node('img');
          preview.src = file.url;
          preview.alt = '';
          const remove = button('removePhoto', () => {
            revoke(draft.files.splice(index, 1)[0]);
            draft.images = null;
            draft.request = null;
            render();
          });
          remove.setAttribute('aria-label', strings('removePhoto') + ' ' + formatNumber(index + 1));
          fig.append(preview, remove);
          gallery.append(fig);
        });
        entries.push(gallery);
      }
      return entries;
    }

    function listingsForm() {
      const form = node('form', 'b9-panel');
      form.append(node('h3', '', strings(draft.id ? 'edit' : 'newListing')), empty('formHelp'));
      const grid = node('div', 'b9-fields');
      const gameOptions = gameChoices().filter(([value]) => categoryChoices(value).length > 0);
      const inputs = [
        ['game', 'game', { required: true, choices: [['', strings('selectOption')], ...gameOptions] }],
        ['category', 'category', { required: true, choices: [['', strings('selectOption')], ...categoryChoices(draft.values.game)] }],
        ['world', 'world', { required: true, maxLength: 40 }],
        ['cityLevel', 'city_level', { type: 'number', min: 1, max: 999 }],
        ['power', 'power', { type: 'number', min: 0 }],
        ['price', 'price', { type: 'number', min: 0, step: '0.01' }],
        ['currency', 'currency', { choices: [['', strings('selectOption')], ...currencyChoices()] }],
        ['contact', 'contact', { maxLength: 33 }],
        ['titleField', 'title', { required: true, maxLength: 100, wide: true }],
        ['description', 'description', { type: 'textarea', required: true, maxLength: 1500, wide: true }],
      ];
      for (const [key, name, options] of inputs) {
        const { label, control } = field(key, 'b9-listing-' + name, { ...options, value: draft.values[name] });
        if (['title', 'description', 'world'].includes(name)) control.dir = 'auto';
        if (name === 'contact') control.dir = 'ltr';
        control.disabled = busy;
        control.addEventListener('input', () => {
          draft.values[name] = control.value;
          draft.request = null;
          if (name === 'game') {
            draft.values.category = '';
            const next = grid.querySelector('#b9-listing-category');
            next.replaceChildren(new Option(strings('selectOption'), ''),
              ...categoryChoices(control.value).map(([value, text]) => new Option(text, value)));
          }
        });
        grid.append(label);
      }
      const submit = button(draft.id ? 'save' : 'submit', () => {}, { primary: true, disabled: busy });
      submit.type = 'submit';
      form.addEventListener('submit', event => {
        event.preventDefault();
        submitListing();
      });
      form.append(grid, ...editPhotos(), actions(submit, button('cancel', back, { disabled: busy })));
      return form;
    }

    async function mutation(action, parameters, successKey, next) {
      if (busy) return;
      const step = sequence;
      busy = true;
      setMessage(null);
      render();
      const result = await api(action, parameters);
      busy = false;
      if (step !== sequence) { render(); return; }
      if (!result.ok) {
        errorMessage(result.error);
        render();
      } else {
        await next?.(result);
        setMessage(successKey);
        render();
      }
    }

    async function submitListing() {
      if (busy || !draft) return;
      const current = draft;
      const values = Object.fromEntries(Object.entries(current.values).map(([key, value]) => [key, String(value).trim()]));
      if (!values.title || !values.description || !values.world ||
        !categoryChoices(values.game).some(([slug]) => slug === values.category)) {
        setMessage('error_invalid', true);
        return;
      }
      const username = values.contact.replace(/^@/, '');
      if ((username && !validUsername(username)) || (values.price && !currencies.includes(values.currency))) {
        setMessage('error_invalid', true);
        return;
      }
      const action = current.id ? 'edit' : 'create';
      const payload = {
        ...values, price: values.price === '' ? null : Number(values.price), currency: values.currency || null,
        city_level: values.city_level === '' ? null : Number(values.city_level),
        power: values.power === '' ? null : Number(values.power), contact: username || null,
      };
      if (current.files.length && !current.images) {
        busy = true;
        render();
        try {
          current.images = await Promise.all(current.files.map(entry => prepareImage(entry.file)));
        } catch {
          errorMessage('image');
          return;
        } finally {
          busy = false;
          render();
        }
      }
      current.request ||= requests();
      await mutation(action, { id: current.id || undefined, listing: payload, request_id: current.request,
        keep_images: current.keepImages, images: current.images || [] }, action === 'create' ? 'submitted' : 'saved', async () => {
        discardDraft();
        await switchTab('mine');
      });
    }

    function renewListing(item) {
      const id = item.id;
      if (!item.renewRequest) item.renewRequest = requests();
      mutation('renew', { id, request_id: item.renewRequest, keep_images: true, images: [] }, 'renewed',
        () => switchTab('mine'));
    }

    function changeListing(action, id, success) {
      mutation(action, { id }, success, () => switchTab('mine'));
    }

    function reportView() {
      const form = node('form', 'b9-panel');
      form.append(node('h3', '', strings('report')), empty('reportHelp'));
      const reason = field('reportReason', 'b9-report-reason', {
        choices: [['', strings('selectOption')], ...reasons.map(key => [key, strings('report_' + key)])],
        required: true, value: reportDraft.reason,
      });
      const note = field('reportDetails', 'b9-report-note', { type: 'textarea', value: reportDraft.note, maxLength: 500 });
      reason.control.addEventListener('input', () => { reportDraft.reason = reason.control.value; });
      note.control.addEventListener('input', () => { reportDraft.note = note.control.value; });
      const submit = button('report', () => {}, { className: 'b9-danger', disabled: busy });
      submit.type = 'submit';
      form.addEventListener('submit', event => {
        event.preventDefault();
        mutation('report', { id: reportDraft.id, reason: reportDraft.reason, note: reportDraft.note.trim() }, 'reportSent',
          () => openDetail(reportDraft.id));
      });
      form.append(reason.label, note.label, actions(submit, button('cancel', back, { disabled: busy })));
      return form;
    }
