/* International listings. The host application activates this module after v9 access succeeds. */
window.AOZBoard09 = (() => {
  'use strict';

  const games = ['global', 'v1', 'v3'];
  const tradeCategories = ['account_buy','account_sale','rss_buy','rss_sale'];
  const resourceKinds = ['food','oil','steel','minerals','mixed'];
  const categoryFor = (subject,side) => subject && side ? subject + '_' + (side === 'sell' ? 'sale' : 'buy') : '';
  const currencies = ['USD', 'EUR', 'RUB', 'CNY', 'VND', 'USDT', 'USDC'];
  const paymentNames = {usdt_trc20:'USDT — TRC20',usdt_ton:'USDT — TON',usdt_bep20:'USDT — BEP20',usdc:'USDC',paypal:'PayPal',wise:'Wise',revolut:'Revolut',alipay:'Alipay',wechat:'WeChat Pay',sbp:'',bank:'',agreement:''};
  const paymentCodes = Object.keys(paymentNames);
  const reasons = ['spam', 'scam', 'prohibited', 'abuse', 'other'];
  const roles = ['member', 'tester', 'moderator', 'blocked'];
  const notices = {
    moderator_assigned:'notice_moderator_assigned', moderation_pending:'notice_moderation_pending', approved: 'notice_approved', rejected: 'notice_rejected', hidden: 'notice_hidden',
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

  function sharedLink(launchUrl, id) {
    const launch = targetUrl(launchUrl);
    if (!launch || launch.origin !== 'https://t.me' || !safeId(id)) return '';
    launch.searchParams.set('startapp', 'board_' + id);
    return launch.href;
  }

  // Only moderated public fields are exported. Suppress explicit contact-like
  // strings even if they occur in free-form title/world text; no seller lookup.
  function shareField(value, limit) {
    if (typeof value !== 'string') return '';
    const compact = value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
      .replace(/\s+/g, ' ').trim();
    if (/@|(?:https?:|tg:|www\.|t\.me\/|telegram\.me\/|wa\.me\/)|\+?\p{Nd}(?:[\s().-]*\p{Nd}){6,}/iu.test(compact)) return '';
    return compact.slice(0, limit);
  }

  function buildListingShare(listing, launchUrl, lang, locales) {
    if (!listing || listing.status !== 'published') return null;
    const url = sharedLink(launchUrl, listing.id);
    if (!url) return null;
    const label = key => locales.t(lang, key);
    const number = new Intl.NumberFormat(locales.bcp47(lang));
    const title = shareField(listing.title, 100) ||
      (tradeCategories.includes(listing.category) ? label('category_' + listing.category) : label('board'));
    const world = shareField(listing.world, 32);
    const rows = [title];
    if (world) rows.push(label('world') + ': ' + world);
    const level = listing.city_level == null ? NaN : Number(listing.city_level);
    if (Number.isInteger(level) && level > 0 && level <= 99) rows.push(label('cityLevel') + ': ' + number.format(level));
    const price = listing.price == null || listing.price === '' ? NaN : Number(listing.price);
    if (Number.isFinite(price) && price >= 0 && currencies.includes(listing.currency)) {
      const money = ['USDT','USDC'].includes(listing.currency)
        ? new Intl.NumberFormat(locales.bcp47(lang), {maximumFractionDigits: 2}).format(price) + ' ' + listing.currency
        : new Intl.NumberFormat(locales.bcp47(lang), {style: 'currency', currency: listing.currency, currencyDisplay: 'code'}).format(price);
      rows.push(label('price') + ': ' + money);
    }
    rows.push('', label('detail') + ': AOZ Community Hub');
    const text = rows.join('\n');
    return { url, text, shareUrl: 'https://t.me/share/url?' + new URLSearchParams({ url, text }), copyText: text + '\n' + url };
  }

  function install({ root, config, language, uiLanguage=language, telegram, prepareImage, onAvailable, onBackState, onDecline }) {
    const endpoint = targetUrl(config.endpoint);
    const locales = window.AOZBoard09Locales;
    if (!endpoint || !locales) return null;
    const launchUrl = targetUrl(config.launchUrl);
    const imageOrigin = targetUrl(config.imageOrigin, endpoint.origin)?.origin;
    const strings = (key, vars) => locales.t(uiLanguage(), key, vars);
    const displayLanguage = () => locales.bcp47(uiLanguage());
    const rejectionReasons = ["mod_photos_unreadable","mod_photos_inappropriate","mod_wrong_category","mod_missing_details","mod_misleading","mod_prohibited","mod_duplicate"];
    const localizedReason = reason => rejectionReasons.includes(reason) ? strings(reason) : reason;
    const formatNumber = value => new Intl.NumberFormat(displayLanguage()).format(value);
    const formatDate = value => {
      const date = new Date(value);
      return value && Number.isFinite(date.getTime())
        ? new Intl.DateTimeFormat(displayLanguage(), { dateStyle: 'medium' }).format(date) : '';
    };
    const categoryName = slug => {
      const key = 'category_' + slug;
      return locales.has(uiLanguage(), key) ? strings(key) : slug;
    };

    let role = '', sellerConfirmation=false;
    let invite=null, sellerDraft=null;
    let categories = [];
    let tab = 'feed';
    let view = 'collection';
    let adminTab = 'moderation', reviewTeam=false, managedPage=0;
    let sequence = 0;
    let busy = false;
    const displayedRulesVersion=1;
    let rulesVersion=0, rulesAccepted=false, rulesSaving=false, pendingEntry=null, entrySequence=0, rulesOpen=false;
    let submissionProgress = null;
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
    let translationTimer = null;
    let checkingAccess = false;
    let cacheSession = null, cacheEpoch = 0;
    const collectionCache = new Map(), collectionRequests = new Map();
    function clearCollections() {
      cacheEpoch++; collectionCache.clear(); collectionRequests.clear();
    }
    function collectionKey(kind, params) {
      const session = telegram()?.initData || null;
      if (session !== cacheSession) { clearCollections(); cacheSession = session; }
      return JSON.stringify([kind, language(), Object.entries(params).sort(([a],[b]) => a.localeCompare(b))]);
    }
    function requestCollection(kind, params) {
      const key = collectionKey(kind, params), epoch = cacheEpoch;
      if (collectionRequests.has(key)) return collectionRequests.get(key);
      const request = api(kind === 'mine' ? 'mine' : 'list', { ...params, limit: 20 }).then(result => {
        if (epoch === cacheEpoch && cacheSession === telegram()?.initData && result.ok === true) {
          collectionCache.delete(key);
          collectionCache.set(key, { at: Date.now(), result });
          while (collectionCache.size > 8) collectionCache.delete(collectionCache.keys().next().value);
        }
        return result;
      }).finally(() => { if (collectionRequests.get(key) === request) collectionRequests.delete(key); });
      collectionRequests.set(key, request);
      return request;
    }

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
      if(code==='rules_required'){rulesAccepted=false;render();}
      const aliases = { processed:'processed', bot_unavailable:'bot_unavailable', rules_required:'rules_required', telegram_auth: 'telegram_auth', unavailable: 'disabled', forbidden: 'forbidden',
        terms_required: 'terms_required', reason_required: 'reason_required', invalid: 'invalid', bad_action: 'invalid', image: 'image', category_disabled: 'disabled',
        limit: 'limit', quota: 'limit', rate: 'rate', expired: 'stale', not_found: 'not_found', conflict: 'conflict',
        state: 'state', pending_upload: 'pending_upload', already_reported: 'already_reported',
        self_action: 'self_action', contact_unavailable: 'contact_unavailable', restricted_category: 'restricted_category',
        stale: 'stale', blocked: 'blocked', owner_only: 'owner_only' };
      setMessage('error_' + (aliases[code] || 'default'), true);
    }

    async function api(action, parameters = {}) {
      const initData = telegram()?.initData;
      if (!initData) return { ok: false, error: 'telegram_auth' };
      try {
        const response = await fetch(endpoint.href, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lang: language(), ...parameters, api: 9, action, initData }),
          credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
          signal: AbortSignal.timeout(40_000),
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
      tradeCategories.includes(entry.category);

    function categoryChoices(game) {
      return [...new Set(categories.filter(entry => allowedCategory(entry) && (!game || entry.game === game))
        .map(entry => entry.category))].map(slug => [slug, categoryName(slug)]);
    }

    const sideChoices = () => [['buy',strings('tradeBuy')],['sell',strings('tradeSell')]];
    const subjectChoices = () => [['account',strings('subjectAccount')],['rss',strings('subjectRss')]];
    const resourceChoices = () => resourceKinds.map(code => [code,strings('resource_'+code)]);
    const currencyChoices = () => currencies.map(code => [code, code]);
    const paymentLabel = code => paymentNames[code] || strings('pay_' + code);
    function marketRules() {
      const rules = node('details', 'b9-panel b9-rules');
      rules.open = rulesOpen;
      rules.addEventListener('toggle',()=>{rulesOpen=rules.open;});
      rules.append(node('summary', '', strings('marketRules')), node('p', 'b9-description', strings('marketDisclaimer')));
      return rules;
    }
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
    const empty = (key, vars) => node('p', 'b9-muted', strings(key, vars));
    const safePhoto = value => {
      try {
        const source = new URL(value);
        return source.origin === imageOrigin && source.pathname.startsWith('/storage/v1/object/sign/aoz-board-v09-private/')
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
        ['game', 'game', { choices: [['', strings('allGames')], ...gameChoices().filter(([value])=>categoryChoices(value).length>0)] }],
        ['tradeSide', 'trade_side', { choices: [['', strings('tradeAll')], ...sideChoices()] }],
        ['tradeSubject', 'trade_subject', { choices: [['', strings('subjectAll')], ...subjectChoices()] }],
        ['world', 'world', { maxLength: 32 }],
        ['currency', 'currency', { choices: [['', strings('anyCurrency')], ...currencyChoices()] }],
        ['priceMin', 'price_min', { type: 'number', min: 0, step: '0.01' }],
        ['priceMax', 'price_max', { type: 'number', min: 0, step: '0.01' }],
        ['levelMin', 'level_min', { type: 'number', min: 1, max: 99 }],
        ['levelMax', 'level_max', { type: 'number', min: 1, max: 99 }],
        ['powerMin', 'power_min', { type: 'number', min: 0 }],
        ['powerMax', 'power_max', { type: 'number', min: 0 }],
      ];
      if(filterDraft.trade_subject==='rss') options.push(['resourceType','resource_type',{choices:[['',strings('selectOption')],...resourceChoices()]}]);
      for (const [key, name, props] of options) {
        if(filterDraft.trade_subject!=='account' && ['level_min','level_max','power_min','power_max'].includes(name)) continue;
        const entry = field(key, 'b9-filter-' + name, { ...props, value: filterDraft[name] });
        entry.control.addEventListener('input', () => {
          filterDraft[name] = entry.control.value;
          if (name === 'trade_subject') {
            for(const k of ['level_min','level_max','power_min','power_max','resource_type']) delete filterDraft[k];
            filtersOpen=true;
            render();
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
        resourceKinds.includes(listing.resource_type) && ['resourceType',strings('resource_'+listing.resource_type)],
        listing.resource_amount != null && ['resourceAmount',formatNumber(listing.resource_amount)],
        first(listing.payment_methods).some(code=>paymentCodes.includes(code)) && ['paymentMethods', first(listing.payment_methods).filter(code=>paymentCodes.includes(code)).map(paymentLabel).join(' · ')],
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
        const badge = node('span', 'b9-pill', locales.has(uiLanguage(), key) ? strings(key) : strings('pendingModeration'));
        badge.dataset.tone = listing.status;
        badges.append(badge);
      }
      const header = node('header','b9-listing-header');
      const title = node('h3', '', label);
      title.dir = 'auto';
      header.append(badges, title);
      if (listing.price != null && currencies.includes(listing.currency)) {
        const price = ['USDT','USDC'].includes(listing.currency)
          ? new Intl.NumberFormat(displayLanguage(), {maximumFractionDigits:2}).format(listing.price) + ' ' + listing.currency
          : new Intl.NumberFormat(displayLanguage(), {style:'currency',currency:listing.currency}).format(listing.price);
        header.append(node('p','b9-price',price));
      }
      return header;
    }

    function listingCard(listing, admin = false) {
      const article = node('article', 'b9-card');
      if(!admin&&safeId(listing.id))article.dataset.listingId=listing.id;
      const translation = !admin && tab === 'feed' && listing.translation?.state === 'ready' ? listing.translation : null;
      article.append(listingHeader(listing, translation?.title || listing.title, admin || tab === 'mine'), listingMetadata(listing));
      if (translation?.description || listing.description) {
        const summary = node('p', 'b9-summary', translation?.description || listing.description);
        summary.dir = 'auto';
        article.append(summary);
      }
      if (translation) article.append(empty('translatedBy'));
      else if(!admin&&tab==='feed'&&listing.translation?.state==='pending')article.append(empty('translationPending'));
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
      if (collection?.loading && !collection.cached && !rows.length) container.append(empty('loading'));
      else if (!rows.length) container.append(panel('', empty(tab === 'mine' ? 'emptyMine' : 'empty')));
      else for (const listing of rows) container.append(listingCard(listing));
      if (collection?.next) container.append(button('more', () => loadCollection(collection.next), { disabled: collection.loading }));
      return container;
    }

    async function loadCollection(cursor) {
      const step = ++sequence;
      const kind = tab, params = kind === 'feed' ? {...filters} : {};
      const key = collectionKey(kind, params), cached = !cursor && collectionCache.get(key);
      const age = cached ? Date.now() - cached.at : Infinity;
      const snapshot = age >= 0 && age < 20000 ? cached.result : null;
      const listings = cursor ? collection.listings : [];
      collection = { loading: true, cached: !!snapshot, listings: cursor ? listings : first(snapshot?.listings), next: cursor || snapshot?.next || null };
      setMessage(null);
      render();
      const request = cursor ? api(kind === 'mine' ? 'mine' : 'list', { ...params, cursor, limit: 20 }) : requestCollection(kind, params);
      // Warm the owner's list only after the market is actually opened, never at app startup.
      if (!cursor && kind === 'feed' && !root.hidden) {
        const mine = collectionCache.get(collectionKey('mine', {}));
        if (!mine || Date.now() - mine.at >= 20000) void requestCollection('mine', {});
      }
      const result = await request;
      if (sequence !== step) return;
      collection = { loading: false, listings: [...listings, ...first(result.listings)], next: result.next || null };
      if (!result.ok) { clearCollections(); errorMessage(result.error); }
      render();
      if(tab==='feed'&&collection.listings.some(item=>item.translation?.state==='pending'))
        pollFeedTranslations(step,language(),20);
    }

    function pollFeedTranslations(step,requestedLanguage,attempts){
      clearTimeout(translationTimer);
      translationTimer=setTimeout(async()=>{
        if(root.hidden||sequence!==step||tab!=='feed'||view!=='collection'||language()!==requestedLanguage)return;
        const pending=collection.listings.filter(item=>item.translation?.state==='pending').slice(0,3);
        for(const item of pending){
          const result=await api('translation',{id:item.id,lang:requestedLanguage});
          if(root.hidden||sequence!==step||tab!=='feed'||view!=='collection'||language()!==requestedLanguage)return;
          if(!result.ok||!result.translation||result.translation.state==='pending')continue;
          item.translation=result.translation;
          const card=[...root.querySelectorAll('[data-listing-id]')].find(el=>el.dataset.listingId===item.id);
          if(card)card.replaceWith(listingCard(item));
        }
        if(attempts>1&&collection.listings.some(item=>item.translation?.state==='pending'))pollFeedTranslations(step,requestedLanguage,attempts-1);
      },3000);
    }

    function navigate(nextView) {
      clearTimeout(translationTimer);
      sequence++;
      view = nextView;
      setMessage(null);
      render();
      window.scrollTo(0, 0);
    }

    async function openDetail(id, retain = false) {
      if (!safeId(id)) return;
      clearTimeout(translationTimer);
      const requestedLanguage = language();
      const previous = retain ? detail : null;
      detail = { id, loading: true, listing: previous?.listing, photos: previous?.photos };
      if (!retain) navigate('detail');
      else { sequence++; render(); }
      const step = sequence;
      const result = await api('detail', { id, lang: requestedLanguage });
      if (step !== sequence || view !== 'detail' || language() !== requestedLanguage) return;
      if (!result.ok) {
        detail = { id, loading: false };
        errorMessage(result.error);
      } else {
        detail = { id, listing: result.listing, translation: result.translation,
          original: previous?.original, photos: previous?.listing?.revision_id === result.listing?.revision_id ? previous?.photos : null };
        if (result.listing?.status === 'published' && result.translation?.state === 'pending') waitForTranslation(id, requestedLanguage, step, 20);
      }
      render();
    }

    function waitForTranslation(id, requestedLanguage, step, attempts) {
      translationTimer = setTimeout(async () => {
        if (root.hidden || step !== sequence || view !== 'detail' || language() !== requestedLanguage) return;
        const result = await api('translation', { id, lang: requestedLanguage });
        if (root.hidden || step !== sequence || view !== 'detail' || language() !== requestedLanguage) return;
        if (result.translation?.state === 'pending' && attempts > 1) {
          waitForTranslation(id, requestedLanguage, step, attempts - 1);
          return;
        }
        detail.translation = result.translation?.state === 'pending' ? { state: 'unavailable' } : result.translation;
        render();
      }, 3000);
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

    async function shareListing(id) {
      const current = detail;
      if (view !== 'detail' || !current || current.id !== id || current.loading) return;
      const share = buildListingShare(current.listing, launchUrl, uiLanguage(), locales);
      if (!share) { setMessage('copyFailed', true); return; }
      if (telegramLink(share.shareUrl)) return;
      try {
        await navigator.clipboard.writeText(share.copyText);
        if (detail === current && view === 'detail') setMessage('shareCopied');
      } catch {
        if (detail !== current || view !== 'detail') return;
        current.shareUrl = share.url;
        current.shareText = share.text;
        setMessage('copyFailed', true);
        render();
      }
    }

    function dismissConfirmation() {
      const previous = unconfirmed;
      unconfirmed = null;
      const dialog = root.querySelector('.b9-confirm');
      if (dialog?.open && typeof dialog.close === 'function') dialog.close();
      dialog?.remove();
      const shell = root.querySelector('.b9-shell');
      if (shell) shell.inert = false;
      if (previous?.trigger?.isConnected) previous.trigger.focus({preventScroll:true});
      onBackState();
    }

    function confirmAction(key, callback, subject='') {
      if (busy || unconfirmed) return;
      unconfirmed = { key, callback, subject, trigger: document.activeElement };
      showConfirmation();
      onBackState();
    }

    function showConfirmation() {
      if (!unconfirmed || root.querySelector('.b9-confirm')) return;
      const pending = unconfirmed;
      const dialog = node('dialog', 'b9-dialog b9-confirm');
      const prompt = node('p', 'b9-confirm-question', strings(pending.key)+(pending.subject?' · '+pending.subject:''));
      prompt.id = 'b9-confirm-question';
      dialog.setAttribute('aria-labelledby', prompt.id);
      dialog.setAttribute('aria-modal', 'true');
      const cancel = button('cancel', dismissConfirmation);
      cancel.autofocus = true;
      const confirm = button('confirm', () => {
        if (unconfirmed !== pending || busy) return;
        dismissConfirmation();
        pending.callback();
      }, { className: pending.key === 'confirmRenew' || pending.key === 'marketContactWarning' || pending.key === 'sellerApprovalQuestion' ? 'b9-primary' : 'b9-danger', disabled: busy });
      dialog.append(prompt, actions(cancel, confirm));
      dialog.addEventListener('cancel', event => { event.preventDefault(); dismissConfirmation(); });
      dialog.addEventListener('click', event => { if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dismissConfirmation();} });
      root.append(dialog);
      try { dialog.showModal(); } catch { dialog.setAttribute('open','');dialog.classList.add('b9-confirm-fallback');const shell=root.querySelector('.b9-shell');if(shell)shell.inert=true; }
      cancel.focus({preventScroll:true});
    }

    function invitationUrl(token) {
      if(!launchUrl||launchUrl.origin!=='https://t.me'||!safeId(token))return '';
      const url=new URL(launchUrl);url.searchParams.set('startapp','board_seller_'+token);return url.href;
    }
    async function shareInvitation(){
      const url=invitationUrl(invite?.token);if(!url)return;
      const share='https://t.me/share/url?'+new URLSearchParams({url,text:strings('sellerInviteShare')});
      if(telegramLink(share))return;
      try{await navigator.clipboard.writeText(url);setMessage('shareCopied');}
      catch{setMessage('copyFailed',true);}
    }
    async function retrieveInvite(id){
      const result=await api('delegate_link',{id});
      if(!result.ok||!safeId(result.token)){errorMessage(result.error||'state');return;}
      invite={token:result.token};navigate('invite');
    }
    function inviteView(){
      const url=invitationUrl(invite?.token),link=node('a','b9-link',url);link.href=url;link.rel='noopener noreferrer';
      return panel('sellerInviteTitle',empty('sellerInviteHelp'),link,actions(button('sellerInviteSend',shareInvitation,{primary:true}),button('mine',()=>switchTab('mine'))));
    }
    async function openSellerPreview(token){
      if(!sellerConfirmation||!safeId(token)){setMessage('error_not_found',true);return;}
      sellerDraft={token,loading:true};navigate('seller');
      const previous=sellerDraft,step=sequence,res=await api('delegate_preview',{token});
      if(sellerDraft!==previous||view!=='seller'||step!==sequence)return;
      if(!res.ok){sellerDraft.loading=false;errorMessage(res.error);render();return;}
      sellerDraft={token,listing:res.listing,photos:first(res.urls).map(safePhoto).filter(Boolean).slice(0,imageLimit)};
      render();
    }
    async function acceptSellerDraft(){
      if(busy||!sellerDraft?.listing||!validUsername(telegram()?.initDataUnsafe?.user?.username))return;
      const current=sellerDraft;busy=true;render();
      const result=await api('delegate_accept',{token:current.token,accepted:true});busy=false;
      if(sellerDraft!==current||view!=='seller')return;
      if(!result.ok){errorMessage(result.error);render();return;}
      sellerDraft=null;clearCollections();await switchTab('mine');setMessage('submitted');
    }
    function sellerView(){
      if(!sellerDraft?.listing)return panel('sellerReview',empty(sellerDraft?.loading?'loading':'error_not_found'));
      const item=sellerDraft.listing,u=telegram()?.initDataUnsafe?.user?.username;
      const card=panel('sellerReview',empty('sellerReviewHelp'),listingHeader(item,item.title),listingMetadata(item),node('p','b9-description',item.description));
      if(sellerDraft.photos?.length){const photos=node('div','b9-photos');sellerDraft.photos.forEach((url,i)=>{const img=node('img');img.src=url;img.alt='';img.referrerPolicy='no-referrer';const b=button('showPhotos',()=>showImage(i,sellerDraft.photos,item.title));b.replaceChildren(img);photos.append(b);});card.append(photos);}
      card.append(validUsername(u)?empty('contactPublicName',{username:'@'+u}):empty('sellerContactRequired'));
      card.append(actions(button('sellerApprove',()=>confirmAction('sellerApprovalQuestion',acceptSellerDraft),{primary:true,disabled:busy||!validUsername(u)}),button('cancel',()=>switchTab('feed'),{disabled:busy})));
      return card;
    }

    function detailView() {
      const column = node('div', 'b9-list');
      if (!detail?.listing) {
        column.append(panel('', empty(detail?.loading ? 'loading' : 'error_not_found')));
        return column;
      }
      const item = detail.listing;
      const translation = item.status === 'published' ? detail.translation : null;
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
      } else if (!detail.loading && translation?.state && !['original', 'same_language'].includes(translation.state)) {
        card.append(empty(translation.state === 'pending' ? 'translationPending' : 'translationUnavailable'));
      }
      if (item.draft || ['pending', 'rejected', 'uploading'].includes(item.status)) {
        card.append(empty('pendingModeration'));
        const reason = item.draft?.reason || item.reason;
        if (reason) card.append(node('strong', 'b9-description', strings('reason') + ': ' + localizedReason(reason)));
      }
      const footer = actions(
        item.own && sellerConfirmation && item.status==='awaiting_seller' && button('sellerInviteSend',()=>retrieveInvite(item.id),{primary:true}),
        item.own && ['published', 'pending', 'rejected'].includes(item.status) && button('edit', () => startForm(item), { disabled: busy }),
        item.own && ['published', 'closed', 'expired', 'hidden'].includes(item.status) &&
          button('renew', () => confirmAction('confirmRenew', () => renewListing(item)), { disabled: busy }),
        item.own && item.status === 'published' && button('hideListing',
          () => confirmAction('confirmHide', () => changeListing('close', item.id, 'closed')), { disabled: busy }),
        item.own && item.status !== 'deleted' && button('delete',
          () => confirmAction('confirmDelete', () => changeListing('delete', item.id, 'deleted')), { className: 'b9-danger', disabled: busy }),
        !item.own && item.status === 'published' && item.contact === true && button('contact', () => confirmAction('marketContactWarning', contactSeller), { primary: true }),
        !item.own && item.status === 'published' && button('report', () => {
          reportDraft = { id: item.id, reason: '', note: '' };
          navigate('report');
        }),
        item.status === 'published' && !detail.loading && !!sharedLink(launchUrl, item.id) && button('share', () => shareListing(item.id)),
      );
      if (detail.contactUrl) {
        const link = node('a', 'b9-link', strings('contact'));
        link.href = detail.contactUrl;
        link.rel = 'noopener noreferrer';
        link.target = '_blank';
        footer.append(link);
      }
      if (detail.shareUrl) {
        if (detail.shareText) {
          const summary = node('p', 'b9-description', detail.shareText);
          summary.dir = 'auto';
          card.append(summary);
        }
        const link = node('a', 'b9-link', detail.shareUrl);
        link.href = detail.shareUrl;
        link.rel = 'noopener noreferrer';
        card.append(link);
      }
      card.append(footer);
      column.append(card);
      const pictures = photosView();
      if (pictures) column.append(pictures);
      return column;
    }

    const requests = () => crypto.randomUUID();

    function startForm(listing) {
      const source = listing?.draft || listing || {};
      draft = {
        id: listing?.id || null,
        mode:'self',
        values: {
          game: source.game || '', category: source.category || '', world: source.world || '', title: source.title || '',
          description: source.description || '', price: source.price ?? '', currency: source.currency || '',
          city_level: source.city_level ?? '', power: source.power ?? '', contact: source.contact === true,
          trade_side: source.category?.endsWith('_buy') ? 'buy' : source.category?.endsWith('_sale') ? 'sell' : '',
          trade_subject: source.category?.startsWith('rss_') ? 'rss' : source.category?.startsWith('account_') ? 'account' : '',
          resource_type: source.resource_type || '', resource_amount: source.resource_amount ?? '',
          source_lang: source.source_lang || language(),
        },
        keepImages: Boolean(source.image_count), existing: Number(source.image_count) || 0,
        paymentMethods: first(source.payment_methods).filter(code=>paymentCodes.includes(code)), paymentOpen:false, termsAccepted:rulesAccepted,
        files: [], images: null, request: null,
      };
      navigate('form');
    }

    const revoke = newFile => URL.revokeObjectURL(newFile.url);

    function appendPhoto(file) {
      if (!draft || busy || draft.keepImages || draft.files.length >= imageLimit) {
        setMessage('photoLimit', true);
        return;
      }
      if (!file || !['image/jpeg','image/png','image/webp'].includes(file.type) || !file.size || file.size > 20_000_000) {
        setMessage('error_image',true); return;
      }
      draft.files.push({file,url:URL.createObjectURL(file)});
      draft.images=null; draft.request=null;
      setMessage(null); render();
    }

    // Crop geometry uses percentages of the displayed image, not screen coordinates.
    function cropDrag(bounds, mode, dx, dy, minX, minY){
      const [l,t,r,b]=bounds;
      const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
      if(mode==='move'){
        const x=clamp(dx,-l,100-r),y=clamp(dy,-t,100-b);
        return [l+x,t+y,r+x,b+y];
      }
      return [
        mode.includes('w')?clamp(l+dx,0,r-minX):l,
        mode.includes('n')?clamp(t+dy,0,b-minY):t,
        mode.includes('e')?clamp(r+dx,l+minX,100):r,
        mode.includes('s')?clamp(b+dy,t+minY,100):b
      ];
    }

    function cropPhoto(entry) {
      if (!draft || busy || !draft.files.includes(entry)) return;
      if (gallery?.open) gallery.close();
      const current=draft, dialog=node('dialog','b9-dialog b9-crop');
      const workspace=node('div','b9-crop-workspace');
      const stage=node('div','b9-crop-stage'), image=node('img'), rect=node('div','b9-crop-rect');
      image.alt='';image.draggable=false;
      const shades=Array.from({length:4},()=>node('div','b9-crop-shade'));
      stage.append(image,...shades,rect);stage.dir='ltr';workspace.append(stage);
      const error=node('p','b9-status');error.setAttribute('role','status');
      let bounds=[0,0,100,100],origin=null,saving=false;
      const apply=button('cropApply',save,{primary:true,disabled:true});
      const handles=[];
      const limits=()=>{const box=stage.getBoundingClientRect();return [Math.min(25,Math.max(2,24/Math.max(1,box.width)*100)),Math.min(25,Math.max(2,24/Math.max(1,box.height)*100))];};
      for(const [mode,label] of [['nw','cropTopLeft'],['n','cropTop'],['ne','cropTopRight'],['e','cropRight'],['se','cropBottomRight'],['s','cropBottom'],['sw','cropBottomLeft'],['w','cropLeft']]){
        const handle=node('button','b9-crop-handle b9-crop-'+mode);
        handle.type='button';handle.dataset.cropMode=mode;handle.setAttribute('aria-label',strings(label));
        handle.addEventListener('keydown',e=>{
          const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
          if(!delta||saving)return;e.preventDefault();const step=e.shiftKey?5:1;
          bounds=cropDrag(bounds,mode,delta[0]*step,delta[1]*step,...limits());paint();
        });
        handles.push(handle);rect.append(handle);
      }
      rect.tabIndex=0;rect.setAttribute('aria-label',strings('cropMove'));
      rect.addEventListener('keydown',e=>{
        if(e.target!==rect||saving)return;
        const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
        if(!delta)return;e.preventDefault();const step=e.shiftKey?5:1;bounds=cropDrag(bounds,'move',delta[0]*step,delta[1]*step,...limits());paint();
      });
      function paint(){
        rect.style.left=bounds[0]+'%';rect.style.top=bounds[1]+'%';
        rect.style.width=(bounds[2]-bounds[0])+'%';rect.style.height=(bounds[3]-bounds[1])+'%';
        const [l,t,r,b]=bounds;
        const areas=[[0,0,100,t],[0,b,100,100-b],[0,t,l,b-t],[r,t,100-r,b-t]];
        shades.forEach((el,i)=>{const [x,y,w,h]=areas[i];Object.assign(el.style,{left:x+'%',top:y+'%',width:w+'%',height:h+'%'});});
        apply.disabled=saving||!image.naturalWidth||!image.naturalHeight;
        handles.forEach(h=>{h.disabled=apply.disabled;});
      }
      stage.addEventListener('pointerdown',e=>{
        if(saving||!image.naturalWidth||!e.isPrimary||e.button!==0)return;
        const box=stage.getBoundingClientRect();if(!box.width||!box.height)return;
        const mode=e.target.closest('[data-crop-mode]')?.dataset.cropMode||(rect.contains(e.target)?'move':null);
        if(!mode)return;
        e.preventDefault();origin={id:e.pointerId,x:e.clientX,y:e.clientY,bounds:bounds.slice(),mode,width:box.width,height:box.height};
        stage.setPointerCapture(e.pointerId);
      });
      stage.addEventListener('pointermove',e=>{
        if(!origin||origin.id!==e.pointerId||saving)return;
        bounds=cropDrag(origin.bounds,origin.mode,(e.clientX-origin.x)/origin.width*100,(e.clientY-origin.y)/origin.height*100,...limits());paint();
      });
      const stop=e=>{if(origin?.id===e.pointerId)origin=null;};
      stage.addEventListener('pointerup',stop);stage.addEventListener('pointercancel',stop);stage.addEventListener('lostpointercapture',stop);
      function save(){
        if(saving||!image.naturalWidth||!image.naturalHeight)return;
        if(bounds.every((v,i)=>v===[0,0,100,100][i])){dialog.close();return;}
        saving=true;paint();
        const x=Math.min(image.naturalWidth-1,Math.floor(image.naturalWidth*bounds[0]/100));
        const y=Math.min(image.naturalHeight-1,Math.floor(image.naturalHeight*bounds[1]/100));
        const w=Math.max(1,Math.min(image.naturalWidth-x,Math.ceil(image.naturalWidth*bounds[2]/100)-x));
        const h=Math.max(1,Math.min(image.naturalHeight-y,Math.ceil(image.naturalHeight*bounds[3]/100)-y));
        const canvas=node('canvas'),scale=Math.min(1,1920/Math.max(w,h));
        canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
        const fail=()=>{saving=false;error.textContent=strings('cropError');paint();};
        try {
          const ctx=canvas.getContext('2d');
          ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
          ctx.drawImage(image,x,y,w,h,0,0,canvas.width,canvas.height);
          canvas.toBlob(blob=>{
            if(!dialog.open||draft!==current||!current.files.includes(entry))return;
            if(!blob||!blob.size){fail();return;}
            const file=new File([blob],'crop.jpg',{type:'image/jpeg'});
            const url=URL.createObjectURL(file);revoke(entry);entry.file=file;entry.url=url;
            current.images=null;current.request=null;dialog.close();render();
          },'image/jpeg',.98);
        }catch{fail();}
      }
      dialog.setAttribute('aria-label',strings('cropTitle'));
      const header=node('div','b9-crop-header');header.append(node('h3','',strings('cropTitle')),button('cancel',()=>dialog.close()));
      const toolbar=actions(button('cropReset',()=>{if(!saving){bounds=[0,0,100,100];paint();}}),apply);
      toolbar.classList.add('b9-crop-toolbar');
      dialog.append(header,workspace,empty('cropHelp'),error,toolbar);
      image.addEventListener('load',paint);image.addEventListener('error',()=>{error.textContent=strings('cropError');});
      root.append(dialog);gallery=dialog;
      dialog.addEventListener('close',()=>{dialog.remove();if(gallery===dialog)gallery=null;onBackState();},{once:true});
      dialog.showModal();image.src=entry.url;paint();onBackState();
    }

    function discardDraft() {
      draft?.files.forEach(revoke);
      draft = null;
    }

    function editPhotos() {
      const entries = [];
      const count=draft.keepImages?draft.existing:draft.files.length;
      const picker=node('input'); picker.type='file'; picker.accept='image/jpeg,image/png,image/webp'; picker.hidden=true;
      picker.addEventListener('change',()=>{const file=picker.files?.[0];if(file)appendPhoto(file);});
      entries.push(node('strong','',strings('photoCounter',{count:formatNumber(count)})));
      entries.push(picker,button('addPhoto',()=>picker.click(),{primary:true,disabled:busy||draft.keepImages||count>=imageLimit}));
      if(count>=imageLimit)entries.push(empty('photoLimitReached'));
      else if(draft.keepImages)entries.push(empty('photoReplaceHint'));
      else entries.push(empty('photosHelp'));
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
          fig.append(preview, button('cropPhoto',()=>cropPhoto(file),{disabled:busy}), remove);
          gallery.append(fig);
        });
        entries.push(gallery);
      }
      return entries;
    }

    function paymentPicker(){
      const current=draft;
      const wrapper=node('div','b9-payment-picker b9-wide');
      wrapper.append(node('span','b9-payment-label',strings('paymentMethods')));
      const details=node('details','b9-payment-dropdown');
      details.open=!busy&&current.paymentOpen===true;
      const summary=node('summary','b9-payment-summary');
      const caption=node('span','b9-payment-caption');
      const chips=node('span','b9-payment-chips');
      const arrow=node('span','b9-payment-chevron');arrow.setAttribute('aria-hidden','true');
      const line=node('span','b9-payment-line');line.append(caption,arrow);
      summary.append(line,chips);details.append(summary);
      const list=node('fieldset','b9-payment b9-payment-options');
      list.setAttribute('aria-label',strings('paymentMethods'));
      const repaint=()=>{
        const selected=paymentCodes.filter(code=>current.paymentMethods.includes(code));
        caption.textContent=selected.length?strings('paymentSelected',{count:formatNumber(selected.length)}):strings('paymentChoose');
        chips.replaceChildren(...selected.map(code=>node('span','b9-payment-chip',paymentLabel(code))));
        chips.hidden=!selected.length;
      };
      for(const code of paymentCodes){
        const label=node('label','b9-checkbox');
        const input=node('input');input.type='checkbox';input.checked=current.paymentMethods.includes(code);input.disabled=busy;
        input.addEventListener('change',()=>{
          if(draft!==current||busy)return;
          current.paymentMethods=input.checked?[...new Set([...current.paymentMethods,code])]:current.paymentMethods.filter(x=>x!==code);
          current.request=null;repaint();
        });
        label.append(input,node('span','',paymentLabel(code)));list.append(label);
      }
      const done=button('paymentDone',()=>{details.open=false;current.paymentOpen=false;summary.focus();},{primary:true,disabled:busy});
      const options=node('div','b9-payment-content');options.append(list,done);details.append(options);
      details.addEventListener('toggle',()=>{if(draft===current&&!busy)current.paymentOpen=details.open;});
      summary.addEventListener('click',e=>{if(busy)e.preventDefault();});
      if(busy){summary.setAttribute('aria-disabled','true');summary.tabIndex=-1;}
      repaint();wrapper.append(details);return wrapper;
    }

    function listingsForm() {
      const form = node('form', 'b9-panel');
      form.append(node('h3', '', strings(draft.id ? 'edit' : 'newListing')), empty('formHelp'));
      const grid = node('div', 'b9-fields');
      const gameOptions = gameChoices().filter(([value]) => categoryChoices(value).length > 0);
      const inputs = [
        ['game', 'game', { required: true, choices: [['', strings('selectOption')], ...gameOptions] }],
        ['tradeSide','trade_side',{required:true,choices:[['',strings('selectOption')],...sideChoices()]}],
        ['tradeSubject','trade_subject',{required:true,choices:[['',strings('selectOption')],...subjectChoices()]}],
        ['world', 'world', { required: true, maxLength: 32 }],
        ['cityLevel', 'city_level', { type: 'number', min: 1, max: 99 }],
        ['power', 'power', { type: 'number', min: 0 }],
        ['resourceType','resource_type',{required:true,choices:[['',strings('selectOption')],...resourceChoices()]}],
        ['resourceAmount','resource_amount',{type:'number',required:true,min:1,max:999999999999,step:1}],
        ['price', 'price', { type: 'number', min: 0, step: '0.01' }],
        ['currency', 'currency', { choices: [['', strings('selectOption')], ...currencyChoices()] }],
        ['titleField', 'title', { required: true, maxLength: 100, wide: true }],
        ['description', 'description', { type: 'textarea', required: true, maxLength: 1500, wide: true }],
      ];
      for (const [key, name, options] of inputs) {
        if(['city_level','power'].includes(name)&&draft.values.trade_subject!=='account')continue;
        if(['resource_type','resource_amount'].includes(name)&&draft.values.trade_subject!=='rss')continue;
        const { label, control } = field(key, 'b9-listing-' + name, { ...options, value: draft.values[name] });
        if (['title', 'description', 'world'].includes(name)) control.dir = 'auto';
        control.disabled = busy;
        control.addEventListener('input', () => {
          draft.values[name] = control.value;
          draft.request = null;
          if(name==='trade_subject'){
            for(const k of ['city_level','power','resource_type','resource_amount'])draft.values[k]='';
            render();
          }
        });
        grid.append(label);
        if(name==='currency')grid.append(paymentPicker());
      }
      if(sellerConfirmation&&!draft.id){
        grid.append(panel('sellerMode',actions(
          button('sellerSelf',()=>{draft.mode='self';draft.request=null;render();},{pressed:draft.mode==='self',disabled:busy}),
          button('sellerDelegate',()=>{draft.mode='delegate';draft.request=null;render();},{pressed:draft.mode==='delegate',disabled:busy})),
          empty(draft.mode==='delegate'?'sellerDelegateHelp':'sellerSelfHelp')));
      }
      const verifiedUsername = telegram()?.initDataUnsafe?.user?.username;
      const contact = field('contactConsent', 'b9-listing-contact', { type: 'checkbox', wide: true });
      contact.label.classList.add('b9-checkbox');
      contact.control.checked = draft.values.contact;
      contact.control.disabled = busy;
      contact.control.addEventListener('change', () => { draft.values.contact = contact.control.checked; draft.request = null; });
      if(draft.mode!=='delegate'){
        grid.append(contact.label);
        if (validUsername(verifiedUsername)) grid.append(empty('contactPublicName', { username: '@' + verifiedUsername }));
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
      clearCollections();
      const result = await api(action, parameters);
      clearCollections();
      busy = false;
      if (step !== sequence) { render(); return; }
      if (!result.ok) {
        if(action==='moderate'&&result.error==='processed')await switchTab('admin');
        if(result.error==='forbidden'&&tab==='admin'){
          moderation=null;collection=null;role='member';view='collection';tab='feed';
        }
        errorMessage(result.error);
        render();
      } else {
        await next?.(result);
        setMessage(successKey);
        render();
      }
    }

    function submissionScreen() {
      const dialog = node('dialog', 'b9-submit-progress');
      dialog.setAttribute('aria-label', strings('submitProgressTitle'));
      dialog.setAttribute('aria-modal', 'true');
      dialog.addEventListener('cancel', event => event.preventDefault());
      const body = node('div', 'b9-submit-body');
      const spinner = node('div', 'b9-submit-spinner'); spinner.setAttribute('aria-hidden','true');
      const state = node('p','b9-submit-state',strings(submissionProgress.phase==='prepare'?'submitPreparing':'submitSending'));
      state.setAttribute('role','status');
      const count = node('p','b9-submit-count');
      count.setAttribute('aria-live','polite');
      if(submissionProgress.phase==='prepare') count.textContent=strings('submitPhotoProgress',{done:formatNumber(submissionProgress.done),total:formatNumber(submissionProgress.total)});
      body.append(spinner,node('h3','',strings('submitProgressTitle')),state,count,empty('submitKeepOpen'));
      dialog.append(body);
      return dialog;
    }

    async function submitListing() {
      if (busy || !draft) return;
      const current = draft;
      if(current.files.length>imageLimit){setMessage('photoLimit',true);return;}
      if(!rulesAccepted){setMessage('error_rules_required',true);render();return;}
      const values = Object.fromEntries(Object.entries(current.values).map(([key, value]) => [key, String(value).trim()]));
      values.category=categoryFor(values.trade_subject,values.trade_side);
      if(values.trade_subject==='rss'&&(!resourceKinds.includes(values.resource_type)||!Number.isSafeInteger(Number(values.resource_amount))||Number(values.resource_amount)<1||Number(values.resource_amount)>999999999999)){setMessage('error_invalid',true);return;}
      if (!values.title || !values.description || !values.world ||
        !categoryChoices(values.game).some(([slug]) => slug === values.category)) {
        setMessage('error_invalid', true);
        return;
      }
      if (values.price && !currencies.includes(values.currency)) {
        setMessage('error_invalid', true);
        return;
      }
      const action = current.id ? 'edit' : sellerConfirmation&&current.mode==='delegate'?'delegate_create':'create';
      if(sellerConfirmation&&!current.id&&current.mode==='self'&&(!current.values.contact||!validUsername(telegram()?.initDataUnsafe?.user?.username))){setMessage('sellerContactRequired',true);return;}
      const payload = {
        ...values, payment_methods:current.paymentMethods, price: values.price === '' ? null : Number(values.price), currency: values.price && values.currency || null,
        city_level: values.trade_subject==='account'&&values.city_level!==''?Number(values.city_level):null,
        power: values.trade_subject==='account'&&values.power!==''?Number(values.power):null, contact: action==='delegate_create'?false:current.values.contact,
        resource_type: values.trade_subject==='rss'?values.resource_type:null,
        resource_amount: values.trade_subject==='rss'?Number(values.resource_amount):null,
      };
      const step=sequence;
      const needsImages=current.files.length>0&&!current.images;
      busy=true;
      submissionProgress={phase:needsImages?'prepare':'send',done:0,total:current.files.length};
      setMessage(null);
      render();
      let result;
      try {
        if(needsImages){
          const prepared=[];
          for(const entry of current.files){
            prepared.push(await prepareImage(entry.file));
            if(draft!==current||step!==sequence)return;
            submissionProgress.done=prepared.length;
            const count=root.querySelector('.b9-submit-count');
            if(count)count.textContent=strings('submitPhotoProgress',{done:formatNumber(prepared.length),total:formatNumber(current.files.length)});
          }
          current.images=prepared;
        }
        if(draft!==current||step!==sequence)return;
        submissionProgress.phase='send';
        render();
        current.request ||= requests();
        clearCollections();
        result=await api(action,{id:current.id||undefined,listing:payload,terms_accepted:true,request_id:current.request,
          ...(sellerConfirmation&&action==='create'?{seller_mode:'self'}:{}),
          keep_images:current.keepImages,images:current.images||[]});
        if(draft!==current||step!==sequence)return;
        if(!result.ok){
          if(result.error)errorMessage(result.error);
          else setMessage('submitUnconfirmed',true);
        }
      }catch{
        if(draft===current&&step===sequence){
          if(submissionProgress.phase==='prepare')errorMessage('image');
          else setMessage('submitUnconfirmed',true);
        }
      }finally{
        busy=false;
        submissionProgress=null;
        render();
      }
      if(draft!==current||step!==sequence)return;
      clearCollections();
      if(result?.ok){
        discardDraft();
        if(action==='delegate_create'&&safeId(result.token)){invite={token:result.token};tab='mine';navigate('invite');return;}
        await switchTab('mine');
        setMessage('submitted');
        render();
        status.scrollIntoView({block:'nearest'});
      }else{
        status.scrollIntoView({block:'center'});
      }
    }

    function renewListing(item) {
      const id = item.id;
      if (!item.renewRequest) item.renewRequest = requests();
      mutation('renew', { id, request_id: item.renewRequest, terms_accepted:true, keep_images: true, images: [] }, 'renewed',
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

    function notificationsView() {
      const column = node('div', 'b9-list');
      const rows = first(collection?.notifications);
      const unread = rows.some(notice => !notice.read_at);
      column.append(actions(button('refresh', loadNotices), unread && button('markAllRead', () => markNotices())));
      if (!rows.length) {
        column.append(panel('', empty(collection?.loading ? 'loading' : 'emptyNotices')));
        return column;
      }
      for (const notice of rows) {
        const threshold = Number(notice.data?.threshold);
        const caption = notice.kind === 'translation_quota' && [70, 85, 95].includes(threshold)
          ? strings('usageWarning', { percent: formatNumber(threshold) })
          : strings(notices[notice.kind] || (notice.kind === 'translation_quota' ? 'notice_translation_quota' : 'notice_default'));
        const card = panel('', node('h3', '', caption), node('p', 'b9-muted', formatDate(notice.created_at)));
        card.classList.add('b9-notice');
        card.dataset.unread = String(!notice.read_at);
        if (typeof notice.data?.reason === 'string' && notice.data.reason) {
          const reason = node('strong', 'b9-description', strings('reason') + ': ' + localizedReason(notice.data.reason));
          reason.dir = 'auto';
          card.append(reason);
        }
        card.append(actions(
          ['moderation_pending','moderator_assigned'].includes(notice.kind) ? (!notice.data?.processed&&!notice.data?.inactive&&canModerate(role)&&button('openModeration',()=>{adminTab='moderation';switchTab('admin');})) : (safeId(notice.listing_id) && button('detail', () => openDetail(notice.listing_id))),
          !notice.read_at && safeId(notice.id) && button('markRead', () => markNotices(notice.id), { disabled: busy }),
        ));
        column.append(card);
      }
      return column;
    }

    async function loadNotices() {
      const step = ++sequence;
      collection = { ...collection, loading: true };
      setMessage(null);
      render();
      const result = await api('notifications');
      if (step !== sequence) return;
      collection = { notifications: first(result.notifications) };
      if (!result.ok) errorMessage(result.error);
      render();
    }

    function markNotices(id) {
      mutation('read_notifications', id ? { id } : {}, null, loadNotices);
    }

    async function loadAdmin() {
      const step = ++sequence;
      collection = { ...collection, loading: true };
      setMessage(null);
      render();
      const result = await api('admin');
      if(step!==sequence)return;
      if(result.ok&&['managed','hidden'].includes(adminTab)){
        const page=await api('managed',{page:managedPage,hidden:adminTab==='hidden'});
        if(!page.ok){result.ok=false;result.error=page.error;}
        else result.items=page.items;
      }
      if (step !== sequence) return;
      collection = result.ok ? { ...result, translation: collection?.translation } : {};
      if (result.ok) categories = first(result.categories);
      else {
        if(result.error==='forbidden'){role='member';moderation=null;view='collection';tab='feed';}
        errorMessage(result.error);
      }
      render();
      if (result.ok && adminTab === 'translation') await loadTranslator();
    }

    async function loadTranslator() {
      const step = sequence;
      collection = { ...collection, translation: { loading: true } };
      render();
      const result = await api('translation_settings');
      if (step !== sequence || adminTab !== 'translation') return;
      collection = { ...collection, translation: result };
      if (!result.ok) errorMessage(result.error);
      render();
    }

    let moderation = null;
    let moderationTranslation = null, moderationOriginal = false;
    let moderationReason = '';
    let rejectionCode = '';
    let userId = '';
    let userRole = 'blocked';

    function showModeration(listing) {
      if (!safeId(listing?.id)) return;
      moderation = listing;
      moderationTranslation = null;
      moderationOriginal = false;
      moderationReason = '';
      rejectionCode = '';
      detail = { id: listing.id, listing };
      navigate('moderation');
      if (safeId(listing.revision_id)) void loadModerationTranslation(listing, language(), sequence, 20);
    }

    async function loadModerationTranslation(listing, requestedLanguage, step, attempts, enqueue=false, override=false) {
      const current = () => !root.hidden && sequence === step && view === 'moderation' && moderation === listing && language() === requestedLanguage && canModerate(role);
      if (!current()) return;
      if (gallery?.open || unconfirmed || busy) {
        if (attempts > 0) translationTimer=setTimeout(()=>loadModerationTranslation(listing,requestedLanguage,step,attempts-1,enqueue,override),3000);
        return;
      }
      if (enqueue && moderationTranslation?.state!=='pending') {
        moderationTranslation={state:'pending'};
        render();
      }
      const result=await api('moderation_translation',{id:listing.id,revision_id:listing.revision_id,lang:requestedLanguage,enqueue,override});
      if (!current()) return;
      if (gallery?.open || unconfirmed || busy) {
        if(attempts>0) translationTimer=setTimeout(()=>loadModerationTranslation(listing,requestedLanguage,step,attempts-1,enqueue,override),3000);
        return;
      }
      const translation=result.ok===true ? result.translation : null;
      if (enqueue && translation?.state==='pending' && attempts>1) {
        translationTimer=setTimeout(()=>loadModerationTranslation(listing,requestedLanguage,step,attempts-1,enqueue,override),3000);
        return;
      }
      moderationTranslation=translation?.state==='pending' ? {state:enqueue?'unavailable':'manual'} : translation || {state:'unavailable'};
      render();
    }

    function moderationView() {
      if (!moderation) return panel('', empty('adminEmpty'));
      const listing = moderation;
      const translation=moderationTranslation;
      const ready=translation?.state==='ready'&&typeof translation.title==='string'&&typeof translation.description==='string';
      const translated=ready&&!moderationOriginal;
      const description = node('p', 'b9-description', translated?translation.description:listing.description);
      description.dir = 'auto';
      const translationControls=ready?actions(node('span','b9-muted',strings(translated?'translated':'original')),
        button(translated?'viewOriginal':'viewTranslated',()=>{moderationOriginal=translated;render();})):
        translation?.state==='manual'?actions(button('translationRequest',()=>{void loadModerationTranslation(listing,language(),sequence,20,true,false);},{primary:true,disabled:busy})):
        translation?.state==='quota'?nodeWithChildren('div','b9-list',empty('translationDailyLimit'),isOwner(role)?actions(button('translationOverride',()=>{void loadModerationTranslation(listing,language(),sequence,20,true,true);},{disabled:busy})):null):
        translation?.state&&!['original','same_language'].includes(translation.state)?empty(translation.state==='pending'?'translationPending':'translationUnavailable'):null;
      const explanation = field('moderationNotes', 'b9-moderation-notes', {
        type: 'textarea', value: moderationReason, maxLength: 500,
      });
      explanation.control.dir = 'auto';
      explanation.control.addEventListener('input', () => { moderationReason = explanation.control.value; });
      const rejectReason = field('chooseRejectReason', 'b9-reject-reason', { type: 'select', choices: [['', strings('selectOption')], ...rejectionReasons.map(key => [key, strings(key)])], value: rejectionCode });
      rejectReason.control.addEventListener('change', () => { rejectionCode = rejectReason.control.value; });
      const decide = decision => {
        if (decision === 'reject' && !rejectionReasons.includes(rejectionCode)) { errorMessage('reason_required'); return; }
        return mutation('moderate', {
          id: listing.id, revision_id: listing.revision_id, review_version:listing.review_version, decision, reason: decision === 'reject' ? rejectionCode : moderationReason.trim(),
        }, 'saved', () => switchTab('admin'));
      };
      const card = panel('', listingHeader(listing, translated?translation.title:listing.title, true), listingMetadata(listing), description,
        translationControls, photosView(), listing.status === 'pending' ? rejectReason.label : explanation.label, actions(
          listing.status === 'pending' && button('approve', () => decide('approve'), { primary: true, disabled: busy }),
          listing.status === 'pending' && button('reject', () => decide('reject'), { className: 'b9-danger', disabled: busy }),
          listing.status === 'hidden' && button('restoreListing',
            () => confirmAction('restoreListing', () => decide('restore')), { primary:true, disabled:busy }),
          listing.status === 'published' && button('hideListing',
            () => confirmAction('confirmHide', () => decide('hide')), { className: 'b9-danger', disabled: busy }),
        ));
      return nodeWithChildren('div', 'b9-list', card);
    }

    function nodeWithChildren(tag, className, ...children) {
      const container = node(tag, className);
      container.append(...children.filter(Boolean));
      return container;
    }

    function reportsView() {
      const rows = first(collection?.reports);
      if (!rows.length) return panel('', empty('adminEmpty'));
      const list = node('div', 'b9-list');
      for (const report of rows) {
        const reportLabel = reasons.includes(report.reason) ? strings('report_' + report.reason) : strings('report_other');
        const reportStatus = { open: 'reportOpen', resolved: 'reportResolved', dismissed: 'reportDismissed' };
        const card = panel('', node('h3', '', reportLabel), node('p', 'b9-muted',
          strings(reportStatus[report.status] || 'reportOpen') + ' · ' + formatDate(report.created_at)));
        if (report.listing?.title) {
          const title = node('p', '', report.listing.title);
          title.dir = 'auto';
          card.append(title);
        }
        if (report.note) {
          const note = node('p', 'b9-description', report.note);
          note.dir = 'auto';
          card.append(note);
        }
        const resolve = status => mutation('resolve_report', { report_id: report.id, status }, 'saved', loadAdmin);
        card.append(actions(
          report.listing?.status === 'published' && button('detail', () => showModeration(report.listing)),
          report.status === 'open' && button('resolve', () => resolve('resolved'), { disabled: busy }),
          report.status === 'open' && button('dismiss', () => resolve('dismissed'), { disabled: busy }),
        ));
        list.append(card);
      }
      return list;
    }

    function categoriesView() {
      const group = node('div', 'b9-list');
      for (const game of games) {
        const wrapper = panel('game_' + game);
        for (const category of categories.filter(entry => entry.game === game)) {
          const restricted = category.restricted;
          const next = !category.enabled;
          const row = actions(node('strong', '', categoryName(category.category)),
            node('span', 'b9-muted', strings(category.enabled ? 'enabled' : 'disabled')),
            button(next ? 'enableCategory' : 'disableCategory', () => mutation('set_category', {
              game, category: category.category, enabled: next,
            }, 'saved', loadAdmin), { disabled: busy || restricted }));
          if (restricted) row.append(empty('categoryUnavailable'));
          wrapper.append(row);
        }
        group.append(wrapper);
      }
      return group;
    }

    function usersView() {
      const form = node('form', 'b9-panel');
      const input = field('telegramId', 'b9-user-id', { required: true, value: userId, maxLength: 16 });
      input.control.inputMode = 'numeric';
      input.control.dir = 'ltr';
      input.control.pattern = '[1-9][0-9]{0,15}';
      const choices = (isOwner(role) ? roles : ['member', 'blocked']).map(value => [value, strings('role_' + value)]);
      const selected = field(reviewTeam?'boardRole':'userRestriction', 'b9-user-role', { value: userRole, choices });
      input.control.addEventListener('input', () => { userId = input.control.value; });
      selected.control.addEventListener('change', () => { userRole = selected.control.value; });
      const submit = button('save', () => {}, { primary: true, disabled: busy });
      submit.type = 'submit';
      const update = () => mutation('set_user', { telegram_id: userId, role: userRole }, 'saved', loadAdmin);
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (!/^[1-9][0-9]{0,15}$/.test(userId) || !Number.isSafeInteger(Number(userId))) {
          setMessage('invalidUser', true);
          return;
        }
        if (userRole === 'moderator') confirmAction('role_moderator',update,userId);
        else if (userRole === 'blocked') confirmAction('confirmBlockSeller', update);
        else update();
      });
      form.append(node('h3', '', strings('manageUser')), nodeWithChildren('div', 'b9-fields', input.label, selected.label), actions(submit));
      const list = nodeWithChildren('div', 'b9-list', form);
      if(reviewTeam&&isOwner(role)){
        list.append(actions(button('copyTeamInvite',async()=>{
          try{
            await navigator.clipboard.writeText(strings('teamInvite')+'\nhttps://t.me/AOZV3CommunityBot?start=board');
            setMessage('shareCopied');
          }catch{setMessage('copyFailed',true);}
        })));
        for(const entry of first(collection?.team)){
          const delivery=({queued:'queued',sending:'queued',sent:'sent',failed:'failed'})[entry.delivery]||'uncertain';
          const label=strings('role_moderator')+' · '+entry.id;
          list.append(panel('',node('strong','',label),empty(entry.delivery==='bot_unavailable'?'error_bot_unavailable':'delivery_'+delivery),
            node('p','b9-muted',strings('moderationAlerts')+' · '+(entry.alerts?'✓':'—')),
            actions(button('revokeRole',()=>confirmAction('revokeRole',()=>mutation('set_user',
              {telegram_id:entry.id,role:'member',revoke:true},'saved',()=>{userId='';userRole='member';return loadAdmin();}),entry.id),{disabled:busy}))));
        }
      }
      for (const entry of first(collection?.members)) {
        if(reviewTeam&&entry.role==='moderator')continue;
        const text = strings('role_' + entry.role);
        const current = panel('', node('strong', '', String(entry.telegram_id)),
          node('p', 'b9-muted', text), button('manageUser', () => {
            userId = String(entry.telegram_id);
            userRole = choices.some(([value]) => value === entry.role) ? entry.role : 'blocked';
            render();
            root.querySelector('#b9-user-id')?.focus();
          }, { disabled: !isOwner(role) && entry.role === 'moderator' }));
        list.append(current);
      }
      return list;
    }

    function translationView() {
      const translation = collection?.translation;
      if (translation?.loading || !translation) return panel('', empty('loading'));
      if (!translation.ok) return panel('', empty('translationUnavailable'), button('refresh', loadTranslator));
      const shown = (key, value) => value == null ? null : stat(key, formatNumber(value));
      const usage = nodeWithChildren('dl', 'b9-stats',
        translation.month && stat('usageMonth', formatDate(translation.month)),
        shown('usageUsed', translation.used), shown('usageLimit', translation.quota),
        shown('usageRemaining', translation.remaining));
      const alerts = first(translation.alerts).filter(value => [70, 85, 95].includes(Number(value)));
      return panel('adminTranslation', node('p', 'b9-muted', strings(translation.enabled ? 'enabled' : 'disabled')),
        usage, alerts.length && node('h3', '', strings('usageAlerts')),
        ...alerts.map(percent => node('p', 'b9-muted', strings('usageWarning', { percent: formatNumber(percent) }))),
        actions(button(translation.enabled ? 'translationOff' : 'translationOn', () => mutation('translation_settings',
          { enabled: !translation.enabled }, 'translationSaved', result => { collection.translation = result; }), { disabled: busy }),
        button('refresh', loadTranslator)));
    }

    function statsView() {
      const stats = collection?.stats;
      if (!stats) return panel('', empty('adminEmpty'));
      const rows = Object.entries({
        total: 'statsAll', published: 'statsPublished', pending: 'statsPending', reports: 'statsReports',
        users: 'statsUsers', blocked: 'blocked', media_cleanup: 'statsMediaCleanup', media_bytes: 'statsMediaBytes',
      }).filter(([key]) => stats[key] != null).map(([key, label]) => stat(label, formatNumber(stats[key])));
      return panel('adminStats', nodeWithChildren('dl', 'b9-stats', ...rows));
    }

    function adminView() {
      const tabs = [
        ['moderation', 'moderation'],
        ...(reviewTeam?[['managed','status_published'],['hidden','status_hidden']]:[]),
        ...(isOwner(role)?[['reports','adminReports'],['users','adminUsers'],...(reviewTeam?[['history','teamLog']]:[])]:[]),
        ...(isOwner(role) ? [['categories', 'adminCategories'], ['translation', 'adminTranslation'], ['stats', 'adminStats']] : []),
      ];
      if(!tabs.some(([value])=>value===adminTab))adminTab='moderation';
      const menu = nodeWithChildren('div', 'b9-tabs', ...tabs.map(([value, label]) => button(label, () => {
        adminTab = value;managedPage=0;
        unconfirmed = null;
        setMessage(null);
        if (['hidden','managed'].includes(value))loadAdmin();
        else if (value === 'translation') loadTranslator();
        else render();
      }, { pressed: adminTab === value, disabled: busy })));
      let content = panel('', empty('loading'));
      if (!collection?.loading) {
        switch (adminTab) {
          case 'managed':
          case 'hidden': {
            const items=first(collection?.items);
            const change=n=>{managedPage+=n;loadAdmin();};
            content=nodeWithChildren('div','b9-list',...items.slice(0,20).map(item=>listingCard(item,true)),
              items.length?null:empty('adminEmpty'),actions(managedPage>0&&button('back',()=>change(-1)),items.length>20&&button('more',()=>change(1))));
            break;
          }
          case 'history': {
            const labels={hide:'hideListing',restore:'restoreListing',approve:'approve',reject:'reject'};
            content=panel('teamLog',...first(collection?.history).map(row=>node('p','b9-description',
              [formatDate(row.created_at),row.actor_id,strings(labels[row.outcome]||'role_'+row.outcome),row.subject,
               row.review_reason&&localizedReason(row.review_reason)].filter(Boolean).join(' · '))));
            break;
          }
          case 'reports': content = reportsView(); break;
          case 'users': content = usersView(); break;
          case 'categories': content = categoriesView(); break;
          case 'translation': content = translationView(); break;
          case 'stats': content = statsView(); break;
          default: {
            const pending = first(collection?.pending);
            content = pending.length ? nodeWithChildren('div', 'b9-list', ...pending.map(listing => listingCard(listing, true)))
              : panel('', empty('adminEmpty'));
          }
        }
      }
      let alerts=null;
      if(!collection?.loading&&typeof collection?.moderation_alerts==='boolean'){
        const pref=field('moderationAlertsHelp','b9-moderation-alerts',{type:'checkbox',wide:true});
        pref.label.classList.add('b9-checkbox');
        pref.control.checked=collection.moderation_alerts;pref.control.disabled=busy;
        pref.control.addEventListener('change',()=>mutation('moderation_alerts',{enabled:pref.control.checked},'saved',loadAdmin));
        alerts=panel('moderationAlerts',pref.label);
      }
      return nodeWithChildren('div', 'b9-list', menu, alerts, actions(button('refresh', loadAdmin, { disabled: busy })), content);
    }

    function switchTab(next) {
      if(submissionProgress||!rulesAccepted)return;
      clearTimeout(translationTimer);
      if (!['feed', 'mine', 'notices', 'admin'].includes(next) || next === 'admin' && !canModerate(role)) return;
      sequence++;
      if (gallery?.open) gallery.close();
      discardDraft();
      unconfirmed = null;
      reportDraft = null;
      moderation = null;
      detail = null;
      if (tab !== next) collection = null;
      tab = next;
      view = 'collection';
      window.scrollTo(0, 0);
      if (next === 'notices') return loadNotices();
      if (next === 'admin') return loadAdmin();
      return loadCollection();
    }

    function back() {
      if(!rulesAccepted){if(!rulesSaving)declineRules();return true;}
      if (gallery?.open) { gallery.close(); return true; }
      if (busy) return true;
      if (unconfirmed) { dismissConfirmation(); return true; }
      if (view === 'form') {
        discardDraft();
        navigate(detail?.listing ? 'detail' : 'collection');
        return true;
      }
      if (view === 'report') {
        reportDraft = null;
        navigate('detail');
        return true;
      }
      if(view==='seller'||view==='invite'){sellerDraft=null;invite=null;switchTab('mine');return true;}
      if (view === 'detail' || view === 'moderation') {
        detail = null;
        if (!collection) switchTab(tab);
        else navigate('collection');
        return true;
      }
      return false;
    }

    function render() {
      root.lang = displayLanguage();
      root.dir = locales.direction(uiLanguage());
      if (gallery?.open) gallery.close();
      const shell = node('div', 'b9-shell');
      shell.append(nodeWithChildren('div', 'b9-hero', node('h2', '', strings('title')),
        node('p', 'b9-muted', strings('intro'))));
      if (!role) return;
      if(checkingAccess){shell.append(status,empty('loading'));root.replaceChildren(shell);onBackState();return;}
      if(!rulesAccepted){
        shell.append(status,rulesGate());renderStatus();root.replaceChildren(shell);onBackState();return;
      }
      const tabs = [
        ['feed', 'feed'], ['mine', 'mine'], ['notices', 'notifications'],
        ...(canModerate(role) ? [['admin', isOwner(role)?'admin':'openModeration']] : []),
      ];
      shell.append(nodeWithChildren('div', 'b9-tabs', ...tabs.map(([key, label]) => button(label, () => switchTab(key),
        { pressed: tab === key && view === 'collection', disabled: busy }))));
      if (view !== 'collection') shell.append(actions(button('back', back, { disabled: busy })));
      shell.append(status);
      if(view==='collection' && tab==='feed') shell.append(marketRules());
      switch (view) {
        case 'detail': shell.append(detailView()); break;
        case 'invite': shell.append(inviteView()); break;
        case 'seller': shell.append(sellerView()); break;
        case 'form': shell.append(listingsForm()); break;
        case 'report': shell.append(reportView()); break;
        case 'moderation': shell.append(moderationView()); break;
        default:
          if (tab === 'notices') shell.append(notificationsView());
          else if (tab === 'admin') shell.append(adminView());
          else shell.append(collectionView());
      }
      renderStatus();
      if(submissionProgress){
        shell.setAttribute('aria-busy','true');
        shell.inert=true;
        const progress=submissionScreen();
        root.replaceChildren(shell,progress);
        try{progress.showModal();}catch{progress.setAttribute('open','');progress.classList.add('b9-submit-fallback');}
      }else {root.replaceChildren(shell);showConfirmation();}
      onBackState();
    }

    async function init(initialAccess) {
      if (!telegram()?.initData) return false;
      const access = await (initialAccess || api('access'));
      if (access.api !== 9 || access.ok !== true || access.allowed !== true) return false;
      role = access.role;
      reviewTeam=access.review_team===true;sellerConfirmation=access.seller_confirmation===true;
      rulesVersion=access.rules_version;
      rulesAccepted=access.rules_accepted===true && rulesVersion===displayedRulesVersion;
      categories = first(access.categories);
      root.classList.add('b9');
      render();
      onAvailable();
      return true;
    }

    function declineRules(){
      entrySequence++;pendingEntry=null;setMessage(null);onDecline?.();
    }

    function rulesGate(){
      const card=panel('marketRules',node('p','b9-description',strings('marketDisclaimer')),
        empty('rulesVersion',{version:formatNumber(displayedRulesVersion)}));
      card.classList.add('b9-rules-gate');
      if(rulesVersion!==displayedRulesVersion)card.append(empty('rulesUpdateApp'));
      if(rulesSaving)card.append(empty('rulesSaving'));
      card.append(actions(button('rulesAgree',acceptRules,{primary:true,disabled:rulesSaving||rulesVersion!==displayedRulesVersion}),
        button('rulesDecline',declineRules,{disabled:rulesSaving})));
      return card;
    }
    async function acceptRules(){
      if(rulesSaving||rulesAccepted||rulesVersion!==displayedRulesVersion)return;
      rulesSaving=true;setMessage(null);render();
      const step=entrySequence;
      const result=await api('accept_rules',{rules_version:displayedRulesVersion});
      rulesSaving=false;
      if(step!==entrySequence){render();return;}
      if(result.ok!==true||result.rules_accepted!==true||result.rules_version!==displayedRulesVersion){
        errorMessage(result.error);render();return;
      }
      rulesAccepted=true;categories=first(result.categories);setMessage(null);
      const id=pendingEntry;pendingEntry=null;enterAccepted(id);
    }
    function enterAccepted(id){
      if(id==='admin'&&canModerate(role)){adminTab='moderation';switchTab('admin');}
      else if(id==='mine')switchTab('mine');
      else if(typeof id==='string'&&id.startsWith('seller_')&&safeId(id.slice(7)))openSellerPreview(id.slice(7));
      else if(safeId(id))openDetail(id);
      else if(view==='collection')switchTab(tab);
      else render();
    }
    function open(id, justVerified=false){
      if(!role)return false;
      if(justVerified){pendingEntry=id;if(rulesAccepted){pendingEntry=null;enterAccepted(id);}else render();return true;}
      if(submissionProgress||rulesSaving)return true;
      pendingEntry=id;
      const step=++entrySequence;
      checkingAccess=true;
      if(rulesAccepted && view==='collection' && !safeId(id) && id!=='admin' && (id==='mine'||['feed','mine'].includes(tab))) {
        const kind=id==='mine'?'mine':tab;
        void requestCollection(kind,kind==='feed'?{...filters}:{});
      }
      // Recheck server-side version on each entry, including deep links.
      void (async()=>{
        const access=await api('access');
        if(step!==entrySequence)return;
        checkingAccess=false;
        if(access.ok!==true||access.allowed!==true){
          clearCollections(); collection=null; detail=null; unconfirmed=null; rulesAccepted=false;errorMessage(access.error);render();return;
        }
        if(role!==access.role){clearCollections(); collection=null; detail=null; unconfirmed=null; view='collection'; tab='feed';}
        role=access.role;reviewTeam=access.review_team===true;sellerConfirmation=access.seller_confirmation===true;rulesVersion=access.rules_version;
        rulesAccepted=access.rules_accepted===true&&rulesVersion===displayedRulesVersion;
        categories=first(access.categories);
        if(rulesAccepted){pendingEntry=null;enterAccepted(id);}
        else{setMessage(null);render();}
      })();
      render();
      return true;
    }

    function relabel() {
      if (!role) return;
      if(submissionProgress||!rulesAccepted){render();return;}
      clearCollections();
      void api('access');
      render();
      if (detail?.id && view === 'detail') openDetail(detail.id, true);
      else if(view==='moderation'&&moderation&&safeId(moderation.revision_id)){
        clearTimeout(translationTimer);sequence++;moderationTranslation=null;moderationOriginal=false;
        void loadModerationTranslation(moderation,language(),sequence,20);
      }
      else if (['feed','mine'].includes(tab) && collection && view === 'collection') loadCollection();
    }

    return { init, open, back, relabel, canBack: () => Boolean(!rulesAccepted || gallery?.open || unconfirmed || view !== 'collection') };
  }

  return { install, buildListingShare };
})();
