const CityProfileUI = (() => {
  'use strict';
  function install({root, meta, table, engines, lang, buildingName, resourceNames, fmt, storage: deviceStorage,
      cloudRequest, telegramCredential, telegramLink, goals = null, stockLocale = lang}) {
    let storage, accountId, cloud, verification;
    let data, status, writable, baseline, currentRaw, original;
    let pending = null, fileRequest = 0, readingFile = false, smartImport, stockImport, cloudSlot, cloudPrompt, goalView;
    function load(loaded = CityProfile.load(storage, meta)) {
      ({data, state: status, writable, baseline, raw: currentRaw} = loaded);
      original = loaded.raw;
    }
    function updateScope() {
      const credential = cloudRequest ? telegramCredential() : '';
      const launchChanged = verification?.credential !== credential;
      if (launchChanged) {
        verification?.controller?.abort();
        verification = {credential, candidate: credential && CityProfileSync.account(credential)};
      }
      const next = verification.accountId || null;
      if (storage && next === accountId) return launchChanged;
      cloud?.close();
      accountId = next;
      storage = next ? CityProfileSync.scopedStorage(deviceStorage, next) : deviceStorage;
      cloudPrompt = null;
      load();
      const verifiedCredential = verification.credential;
      cloud = next ? CityProfileSync.create({
        storage, meta, accountId, credential: () => telegramCredential() === verifiedCredential ? verifiedCredential : '',
        request: cloudRequest, online: () => navigator.onLine !== false, canReplace: canReceiveCloud,
        onReplace: () => { load(); render(); }, onChange: game => { if (game === data.version) renderCloud(); }
      }) : null;
      return true;
    }
    async function verify(force = false) {
      const launch = verification;
      if (!launch.candidate || launch.accountId || launch.controller || hasDraft() || (!force && launch.status)) return;
      const controller = new AbortController();
      launch.controller = controller;
      launch.status = 'checking';
      render();
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const account = await CityProfileSync.identify({storage: deviceStorage, initData: launch.credential,
          request: cloudRequest, online: () => navigator.onLine !== false, signal: controller.signal});
        if (controller.signal.aborted || telegramCredential() !== launch.credential) return;
        launch.accountId = account;
        launch.status = undefined;
      } catch (error) {
        launch.status = error.message === 'auth' ? 'auth' : navigator.onLine === false ? 'unverifiedOffline' : 'unverifiedError';
      } finally {
        clearTimeout(timeout);
        launch.controller = undefined;
        if (verification === launch) {
          if (launch.status === 'checking') launch.status = 'unverifiedError';
          render();
          if (launch.accountId) activate(true);
        }
      }
    }
    function hasDraft() {
      return Boolean(readingFile || pending || smartImport?.hasDraft() || stockImport?.hasDraft() || cloudPrompt ||
        document.activeElement?.matches('[data-city-stock][aria-invalid="true"]'));
    }
    function canReceiveCloud() {
      return writable && status !== 'saveError' && !hasDraft();
    }
    const node = (tag, cls, text) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text !== undefined) el.textContent = text;
      return el;
    };
    const w = () => globalThis.aozEarlyCopy?.city || cityProfileWords[lang()] || cityProfileWords.en;
    const profile = () => data.profiles[data.version];
    let saveLabel, result, transfer, textArea, message, recoverySlot;
    const statusKeys = {saved: 'saved', new: 'fresh', upgraded: 'upgraded', repaired: 'repaired', loadError: 'loadError', newer: 'newer', storageError: 'storageError', backupFailed: 'backupFailed'};
    const warnings = ['repaired', 'loadError', 'newer', 'storageError', 'backupFailed', 'saveError', 'localRecovered'];
    function button(text, action) {
      const b = node('button', 'cpButton', text); b.type = 'button'; b.onclick = action; return b;
    }
    function labelStatus() {
      if (status !== 'localRecovered') {
        saveLabel.textContent = w()[statusKeys[status] || 'saveError'];
      } else if (deviceStorage.accountScoped) {
        saveLabel.textContent = cityAccountEditBackedUp[stockLocale()] || cityAccountEditBackedUp.en;
      } else {
        saveLabel.textContent = (globalThis.aozEarlyCopy?.sync || citySyncWords[lang()]).localRecovered;
      }
      saveLabel.className = 'cpStatus' + (warnings.includes(status) ? ' warn' : '');
    }
    function editLocally(edit) {
      const scope = storage;
      if (!scope.exclusive) return edit();
      const result = scope.exclusive(() => {
        if (scope !== storage || updateScope()) { render(); activate(); return 'changed'; }
        return edit();
      });
      return result?.catch ? result.catch(() => {
        if (scope === storage && saveLabel) { status = 'saveError'; labelStatus(); }
        return 'changed';
      }) : result;
    }
    function save(options = {}) {
      if (updateScope()) { render(); activate(); return false; }
      pending = null; fileRequest++; readingFile = false; transfer?.replaceChildren();
      if (!writable) { labelStatus(); return false; }
      // The first write over a stored text that was never confirmed valid keeps a pinned copy of it.
      const guarded = accountId || deviceStorage.accountScoped;
      const condition = guarded ? {ifCurrent: currentRaw} : {};
      const ok = CityProfile.save(storage, data, meta, {baseline, reason: baseline === null ? 'original' : 'overwrite', ...condition, ...options});
      if (!ok && guarded) {
        try {
          if (storage.getItem(CityProfile.storageKey) !== currentRaw &&
              CityProfile.keepBackup(storage, CityProfile.serialize(data, meta), 'sync')) {
            load();
            status = 'localRecovered';
            render();
            return false;
          }
        } catch {}
      }
      if (ok) currentRaw = baseline = CityProfile.serialize(data, meta);
      status = ok ? 'saved' : 'saveError';
      labelStatus();
      if (recoverySlot) recovery(recoverySlot);
      if (ok) for (const game of CityProfile.games) cloud?.schedule(game, true);
      return ok;
    }
    function fileName(kind) { return 'AOZ-my-city-' + kind + new Date().toISOString().slice(0, 10) + '.json'; }
    function commitDetails(action, changes) {
      if (updateScope()) { render(); activate(); return 'changed'; }
      if (!writable) return 'unavailable';
      const previous = data, before = currentRaw;
      try {
        if (storage.getItem(CityProfile.storageKey) !== currentRaw) { load(); return 'changed'; }
        const next = action === 'undo' ? CityProfile.undoDetails(data, data.version) :
          CityProfile.applyDetails(data, data.version, changes);
        if (!next) return 'unchanged';
        data = next;
        const options = {ifCurrent: currentRaw, backup: true, reason: baseline === null ? 'original' : 'import'};
        if (save(options)) return action === 'undo' ? 'undone' : 'saved';
      } catch {}
      if (currentRaw === before) data = previous;
      return 'changed';
    }
    function offer(text, name) {
      const url = URL.createObjectURL(new Blob([text], {type: 'application/json'}));
      const a = node('a'); a.href = url; a.download = name;
      root.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    function stamp(at) {
      const date = at ? new Date(at) : null;
      if (!date || Number.isNaN(date.getTime())) return '—';
      try { return new Intl.DateTimeFormat(lang() === 'zh' ? 'zh-Hant' : lang(), {dateStyle: 'medium', timeStyle: 'short'}).format(date); }
      catch { return date.toISOString().slice(0, 16).replace('T', ' '); }
    }
    // Explicit recovery after a profile could not be read: the original text is kept before anything is written.
    function resume() {
      if (updateScope()) { render(); activate(); return; }
      writable = true;
      if (!save({reason: 'original'}) && status !== 'localRecovered') { writable = false; status = 'backupFailed'; }
      render();
    }
    // Shown while the original text has not been kept yet and saving is blocked or failing.
    function recovery(slot) {
      slot.replaceChildren();
      if (!original || baseline !== null || (writable && !['saveError', 'backupFailed'].includes(status))) return;
      const box = node('div', 'cpNotice cpRecovery'); box.setAttribute('role', 'alert');
      if (!writable) box.append(node('p', '', w().blocked));
      const actions = node('div', 'cpActions'), copyArea = node('div');
      actions.append(button(w().downloadOriginal, () => {
        offer(original, fileName('original-'));
        // Some in-app browsers ignore downloads, so the text is also shown for manual copying.
        const label = node('label', 'cpField', w().backupText), text = node('textarea', 'cpBackupText'), note = node('p', 'cpHint');
        text.readOnly = true; text.value = original; text.dir = 'ltr'; label.append(text); note.setAttribute('role', 'status');
        copyArea.replaceChildren(label, button(w().copy, async () => {
          try { await navigator.clipboard.writeText(original); note.textContent = w().copied; }
          catch { text.focus(); text.select(); note.textContent = w().copyManual; }
        }), note);
      }));
      if (!writable) actions.append(button(w().resume, () => editLocally(resume)));
      box.append(actions, copyArea);
      if (!writable) box.append(node('p', 'cpHint', w().resumeHint));
      slot.append(box);
    }
    function select(parent, title, key, values, value, onChange) {
      const label = node('label', 'cpField', title), input = node('select');
      input.dataset.cityField = key;
      for (const [v, text] of values) input.add(new Option(text, v === null ? '' : String(v)));
      input.value = value === null ? '' : String(value);
      input.onchange = () => onChange(input.value === '' ? null : Number(input.value));
      label.append(input); parent.append(label); return input;
    }
    function renderResult() {
      goalView?.render();
      const words = w(), p = profile(), names = resourceNames();
      result.replaceChildren(node('h3', '', words.result));
      const estimate = CityProfile.estimate(p, meta, table, engines);
      if (estimate.state !== 'ready') {
        result.append(node('p', estimate.state === 'invalidLevels' ? 'warn' : '', words[estimate.state]));
        if (estimate.invalid) result.append(node('p', '', estimate.invalid.map(buildingName).join(' · ')));
        return;
      }
      const {plan, assumed, lower, current} = estimate;
      const incomplete = plan.missing.length > 0 || plan.cycles.length > 0;
      result.append(node('p', 'cpRange', fmt(p.levels.main) + ' → ' + fmt(p.target)));
      if (!plan.steps.length) result.append(node('p', '', words.complete));
      if (incomplete) result.append(node('p', 'warn', words.partial));
      if (plan.review.length) result.append(node('p', 'warn', words.note));
      for (const [keys, key] of [[assumed, 'assumed'], [lower, 'lower']]) {
        if (keys.length) result.append(node('p', 'cpNotice', words[key] + ' ' + keys.map(k => buildingName(k) + ' ' + fmt(current[k] || 0)).join(' · ')));
      }
      const grid = node('div', 'cpBudget');
      const {values,approximate} = typeof CityStockUI === 'undefined' ? {values:p.stock,approximate:[]} : CityStockUI.effective(storage,data.version,p.stock);
      for (const [i, line] of CityProfile.budget(plan, values).entries()) {
        if (i === 5 && line.cost === 0 && !incomplete) continue;
        const card = node('div', 'cpResource'); card.dataset.cityResource = String(i);
        card.append(node('h4', '', names[i]));
        const missing = !incomplete && line.cost === 0 ? words.enough : line.have === null ? words.enterStock : incomplete ? (line.missing > 0 ? (approximate[i] ? '≈ ≥ ' : '≥ ') + fmt(line.missing) : words.unknownTotal) : approximate[i] ? '≈ ' + fmt(line.missing) : line.missing === 0 ? words.enough : fmt(line.missing);
        for (const [title, value] of [[words.cost, (incomplete ? '≥ ' : '') + fmt(line.cost)], [words.have, line.have === null ? '—' : (approximate[i] ? '≈ ' : '') + fmt(line.have)], [words.missing, missing]]) {
          const row = node('div', 'line'); row.append(node('span', '', title), node('strong', '', value)); card.append(row);
        }
        grid.append(card);
      }
      result.append(grid);
      if (plan.steps.length) {
        const details = node('details', 'cpSequence'), list = node('ol');
        details.append(node('summary', '', words.sequence));
        for (const step of plan.steps) list.append(node('li', '', buildingName(step.k) + ' → ' + fmt(step.l)));
        details.append(list); result.append(details);
      }
      result.append(node('p', 'cpHint', words.note));
    }
    function backupText() { return CityProfile.serialize(data, meta, 2); }
    function showText() {
      fileRequest++; pending = null;
      transfer.replaceChildren();
      const label = node('label', 'cpField', w().backupText); textArea = node('textarea', 'cpBackupText');
      textArea.readOnly = true; textArea.value = backupText(); textArea.dir = 'ltr'; label.append(textArea);
      message = node('p', 'cpHint'); message.setAttribute('role', 'status');
      transfer.append(label, button(w().copy, async () => {
        try { await navigator.clipboard.writeText(textArea.value); message.textContent = w().copied; }
        catch { textArea.focus(); textArea.select(); message.textContent = w().copyManual; }
      }), message);
    }
    function download() {
      offer(backupText(), fileName(''));
      showText();
    }
    function offerReplacement(imported, done) {
      pending = imported; transfer.append(node('p', '', w().importReady));
      if (deviceStorage.accountScoped && done === 'import') {
        const preview = node('div', 'cpNotice');
        preview.dataset.cityImportPreview = '';
        for (const [game, title] of [['global', 'Global'], ['v3', 'China V1 / V3']]) {
          const incoming = imported.profiles[game];
          const summary = node('p', '', title + ' · ' + w().hall + ' ');
          summary.append(node('bdi', '', incoming.levels.main === null ? '—' : fmt(incoming.levels.main)));
          summary.append(document.createTextNode(' · ' + w().target + ' '), node('bdi', '', fmt(incoming.target)));
          preview.append(summary);
        }
        transfer.append(preview);
      }
      const actions = node('div', 'cpActions');
      actions.append(button(w().apply, () => editLocally(() => {
        if (updateScope()) { render(); activate(); return; }
        if (!pending) return;
        const previous = {data, writable, currentRaw};
        data = pending; writable = true;
        // The profile being replaced is kept as a local copy first.
        if (!save({backup: true, reason: done}) && currentRaw === previous.currentRaw) {
          data = previous.data; writable = previous.writable;
        }
        render();
        if (status === 'saved') { message.textContent = w().imported; message.closest('details').open = true; }
      })), button(w().cancel, () => { pending = null; fileRequest++; transfer.replaceChildren(); }));
      transfer.append(actions);
    }
    function restorePrevious(item) {
      ++fileRequest; pending = null; transfer.replaceChildren();
      const checked = CityProfile.inspect(item.raw, meta);
      if (!['valid', 'upgraded', 'repaired'].includes(checked.kind)) {
        transfer.append(node('p', 'warn', w().previousInvalid));
        return;
      }
      if (checked.kind === 'repaired') transfer.append(node('p', 'warn', w().repaired));
      offerReplacement(checked.data, 'restore');
    }
    async function importFile(file) {
      const request = ++fileRequest; pending = null; readingFile = true; transfer.replaceChildren();
      try {
        if (!file || file.size > 100000) throw new Error('city-size');
        const imported = CityProfile.parse(await file.text(), meta);
        if (request !== fileRequest) return;
        offerReplacement(imported, 'import');
      } catch {
        if (request === fileRequest) transfer.append(node('p', 'warn', w().importInvalid));
      } finally {
        if (request === fileRequest) readingFile = false;
      }
    }
    function cloudCopy(game, incoming) {
      const exported = CityProfile.empty(meta);
      exported.version = game;
      exported.profiles[game] = incoming;
      offer(CityProfile.serialize(exported, meta, 2), fileName('cloud-'));
    }
    function differences(device, server, words) {
      const rows = [];
      const diff = (title, left, right) => {
        if (left !== right) rows.push([title, left, right]);
      };
      const display = (value, toText = fmt) => value === null || value === undefined || value === '' ? '—' : toText(value);
      diff(w().target, display(device.target), display(server.target));
      for (const key of Object.keys(meta)) {
        diff(buildingName(key), display(device.levels[key]), display(server.levels[key]));
      }
      resourceNames().forEach((name, i) => diff(name, display(device.stock[i]), display(server.stock[i])));
      const localStats = device.systems?.details?.stats || {}, cloudStats = server.systems?.details?.stats || {};
      for (const stat of CityImportDetails.stats) {
        const toText = value => CitySmartImport.format(value, lang());
        diff(stat.labels[lang()], display(localStats[stat.id], toText), display(cloudStats[stat.id], toText));
      }
      if (!rows.length) return null;
      const table = node('table', 'cpCloudDiff');
      const header = node('tr');
      for (const title of ['', words.device, words.cloud]) {
        const heading = node('th', '', title); heading.scope = 'col'; header.append(heading);
      }
      const head = node('thead'), body = node('tbody');
      head.append(header); table.append(head, body);
      for (const [title, local, copy] of rows) {
        const row = node('tr'), heading = node('th', '', title);
        heading.scope = 'row'; row.append(heading);
        for (const value of [local, copy]) {
          const cell = node('td');
          cell.append(node('bdi', '', value)); row.append(cell);
        }
        body.append(row);
      }
      return table;
    }
    function oldProfiles() {
      if (!accountId) return null;
      const legacy = CityProfile.load(deviceStorage, meta);
      return legacy.raw !== null || CityProfile.games.some(game => legacy.data.profiles[game].stock.some(Boolean)) ? legacy : null;
    }
    function copyProfiles(legacy) {
      if (updateScope()) { render(); activate(); return; }
      const previous = {data, currentRaw};
      data = legacy.data;
      if (!save({backup: true, reason: 'import'}) && currentRaw === previous.currentRaw) data = previous.data;
      render();
    }
    function renderCloud() {
      if (!cloudSlot) return;
      const game = data.version, words = globalThis.aozEarlyCopy?.sync || citySyncWords[lang()] || citySyncWords.en;
      const focused = cloudSlot.contains(document.activeElement) ? document.activeElement?.dataset.citySync : null;
      const panel = node('section', 'cpCloud');
      panel.append(node('h3', '', words.title));
      const actions = node('div', 'cpActions');
      const action = (id, title, callback, disabled = false) => {
        const control = button(title, callback);
        control.dataset.citySync = id;
        control.disabled = disabled; actions.append(control);
        return control;
      };
      function show() {
        if (actions.childElementCount) panel.append(actions);
        cloudSlot.replaceChildren(panel);
        if (focused) cloudSlot.querySelector('[data-city-sync="' + focused + '"]')?.focus({preventScroll: true});
      }
      if (!cloud) {
        const state = verification.status || (verification.candidate ? 'checking' : 'guest');
        panel.dataset.citySyncState = state;
        const notice = node('p', 'cpHint', words[state]);
        notice.setAttribute('role', 'status');
        panel.append(notice);
        if (state === 'unverifiedOffline' || state === 'unverifiedError')
          action('verify', words.verify, () => verify(true));
        if (state === 'guest' || state === 'auth') {
          const link = node('a', 'cpCloudLink', words.open);
          link.href = telegramLink; link.target = '_blank'; link.rel = 'noopener noreferrer';
          panel.append(link);
        }
        show(); return;
      }
      const view = cloud.view(game), {enabled, conflict} = view, busy = view.status === 'syncing';
      const state = view.status === 'enablePending' ? 'pending' : view.status;
      panel.dataset.citySyncState = state;
      const statusText = conflict !== undefined && !conflict?.data && state === 'conflict' ? words.cloudMissing : words[state];
      const notice = node('p', ['conflict', 'invalidCloud', 'storageError', 'auth', 'error', 'deleteConflict'].includes(state) ?
        'warn' : 'cpHint', statusText || words.pending);
      notice.setAttribute('role', 'status');
      panel.append(notice);
      if (state !== 'deletePending' && view.deletePending && state !== 'deleteConflict' && !busy)
        panel.append(node('p', 'cpHint', words.deletePending));
      const legacy = oldProfiles();
      if (cloudPrompt === 'delete') {
        panel.append(node('p', 'cpNotice', words.confirmDelete));
        action('confirm-delete', words.delete, () => { cloudPrompt = null; cloud.remove(game); });
        action('cancel', w().cancel, () => { cloudPrompt = null; renderCloud(); });
      } else if (cloudPrompt === 'copy' && legacy?.writable) {
        panel.append(node('p', 'cpNotice', currentRaw === null ? words.copyConfirm : words.replaceConfirm));
        action('confirm-copy', words.copyLocal, () => editLocally(() => {
          if (cloudPrompt !== 'copy') return;
          cloudPrompt = null; copyProfiles(legacy);
        }));
        action('cancel', w().cancel, () => { cloudPrompt = null; renderCloud(); });
      } else if (conflict !== undefined) {
        if (conflict?.data) {
          const table = differences(profile(), conflict.data, words);
          if (table) panel.append(table);
          action('export-cloud', words.exportCloud, () => cloudCopy(game, conflict.data), busy);
        }
        action('keep-device', conflict?.data ? words.keepDevice : words.uploadAgain, () => cloud.resolve(game, 'device'), busy);
        action('use-cloud', conflict?.data ? words.useCloud : words.deviceOnly, () => cloud.resolve(game, 'cloud'), busy);
      } else {
        if (!enabled && !view.deletePending) {
          panel.append(node('p', 'cpHint', words.purpose));
          action('enable', words.enable, () => cloud.enable(game), busy || !writable || status === 'repaired');
        } else if (enabled) {
          action('retry', words.retry, () => cloud.run(game), busy);
          action('pause', words.pause, () => cloud.pause(game), busy);
        }
        if (view.canDelete) action('delete', words.delete, () => { cloudPrompt = 'delete'; renderCloud(); }, busy);
        if (legacy) {
          panel.append(node('p', 'cpHint', words.copyHint));
          if (legacy.state === 'repaired') panel.append(node('p', 'warn', w().repaired));
          if (legacy.writable && writable) action('copy-local', words.copyLocal, () => { cloudPrompt = 'copy'; renderCloud(); }, busy);
          if (legacy.raw) {
            if (!legacy.writable) panel.append(node('p', 'warn', w()[statusKeys[legacy.state]]));
            action('download-local', words.downloadLocal, () => offer(legacy.raw, fileName('original-')), busy);
          }
        }
      }
      show();
    }
    function render() {
      updateScope();
      goalView=null;
      smartImport?.stop(); stockImport?.stop(); stockImport = null;
      fileRequest++; pending = null; readingFile = false;
      const words = w(), gameForFields = data.version, p = profile(), section = node('section', 'cpPanel');
      const editField = (change, readField, redraw = renderResult) => editLocally(() => {
        if (!writable) return;
        let refreshed = false;
        if (deviceStorage.accountScoped) {
          const latest = CityProfile.load(storage, meta);
          const displayed = data.profiles[gameForFields];
          const received = latest.data.profiles[gameForFields];
          // Reapply only this edit when the fields it depends on haven't changed.
          if (latest.raw !== currentRaw && latest.raw !== null && latest.writable &&
              latest.data.version === gameForFields && readField(displayed) === readField(received)) {
            load(latest);
            refreshed = true;
          }
        }
        change(data.profiles[gameForFields]);
        if (!save()) return;
        if (!refreshed) { redraw(); return; }

        const active = document.activeElement;
        const stock = active?.dataset?.cityStock;
        const start = active?.selectionStart, end = active?.selectionEnd;
        const field = active?.dataset?.cityField;
        render();
        const replacement = stock !== undefined ? root.querySelector('[data-city-stock="' + stock + '"]') :
          field !== undefined ? root.querySelector('[data-city-field="' + field + '"]') : null;
        replacement?.focus({preventScroll: true});
        if (Number.isInteger(start) && Number.isInteger(end)) replacement?.setSelectionRange?.(start, end);
      });
      const hero = node('div', 'cpHero');
      hero.append(node('div', 'cpBrand', 'AOZ COMMUNITY HUB'), node('h2', '', words.title), node('p', '', words.lead));
      section.append(hero);
      if (cloudRequest && !cloud && verification.candidate && (!verification.status || verification.status === 'checking')) {
        cloudSlot = node('div', 'cpCloudSlot');
        section.append(cloudSlot);
        renderCloud();
        root.replaceChildren(section);
        return;
      }
      saveLabel = node('p', 'cpStatus'); saveLabel.setAttribute('role', 'status'); section.append(saveLabel); labelStatus();
      recoverySlot = node('div'); section.append(recoverySlot); recovery(recoverySlot);
      if (cloudRequest) {
        cloudSlot = node('div', 'cpCloudSlot');
        section.append(cloudSlot);
        renderCloud();
      }
      const hall = node('div', 'cpFields');
      const hallAndTarget = current => current.levels.main + ':' + current.target;
      select(hall, words.hall, 'main', [[null, words.unknown], ...Array.from({length: meta.main.max}, (_, i) => [i + 1, fmt(i + 1)])], p.levels.main,
        value => editField(current => CityProfile.setLevel(current, 'main', value, meta), hallAndTarget, render));
      const min = p.levels.main || 1;
      select(hall, words.target, 'target', Array.from({length: meta.main.max - min + 1}, (_, i) => [min + i, fmt(min + i)]), p.target,
        value => editField(current => { current.target = Math.max(current.levels.main || 1, value); }, hallAndTarget));
      section.append(hall);
      result = node('div', 'cpResult'); section.append(result); renderResult();
      if(goals&&globalThis.AOZCityGoalsUI) {
        const host=node('section');host.dataset.cityGoals='';
        section.append(host);
        goalView=AOZCityGoalsUI.mount(host,{...goals,snapshot:goalsSnapshot,get:getGoals,change:changeGoals});
      }
      const buildings = node('details', 'cpBuildings'); buildings.open = p.levels.main === null;
      buildings.append(node('summary', '', words.levels), node('p', 'cpHint', words.levelsHint));
      const fields = node('div', 'cpFields');
      for (const k of Object.keys(meta).filter(k => k !== 'main')) {
        const opts = [[null, words.unknown], [0, words.notBuilt], ...Array.from({length: meta[k].max}, (_, i) => i + 1).filter(n => k !== 'workshop' || n >= 13).map(n => [n, fmt(n)])];
        select(fields, buildingName(k), k, opts, p.levels[k], value => editField(current => CityProfile.setLevel(current, k, value, meta), current => current.levels[k]));
      }
      buildings.append(fields); section.append(buildings);
      const resources = node('details', 'cpStock'); resources.open = true;
      resources.append(node('summary', '', words.stock), node('p', 'cpHint', words.stockHint));
      const inputs = node('div', 'cpFields');
      resourceNames().forEach((name, i) => {
        const label = node('label', 'cpField', name), input = node('input');
        input.type = 'text'; input.inputMode = 'numeric'; input.maxLength = 24; input.placeholder = '—'; input.value = p.stock[i];
        input.dataset.cityStock = String(i);
        const error = node('small', 'warn'); error.id = 'cityStockError' + i; error.hidden = true;
        input.setAttribute('aria-describedby', error.id);
        input.oninput = () => {
          const value = CityProfile.normalizeStock(input.value);
          input.setCustomValidity(value === null ? w().invalidStock : '');
          input.setAttribute('aria-invalid', String(value === null));
          error.hidden = value !== null; error.textContent = value === null ? w().invalidStock : '';
          if (value === null) return;
          editField(current => { current.stock[i] = value; }, current => current.stock[i]);
        };
        label.append(input, error); inputs.append(label);
      });
      resources.append(inputs); section.append(resources);
      const provisions = typeof CityStockUI === 'undefined' || typeof CityStockUI.overview !== 'function' ? null : CityStockUI.overview({
        node,lang:stockLocale(),fmt,game:gameForFields,storage
      });
      if (provisions) section.append(provisions.element);
      if (typeof CityImportUI !== 'undefined') {
        smartImport = CityImportUI.install({node, button, lang: lang(), fmt, stamp, game: data.version, profile,
          canWrite: () => writable, commit: (action, changes) => editLocally(() => {
            if (root.hidden || data.version !== gameForFields) return 'changed';
            return commitDetails(action, changes);
          })});
        section.append(smartImport.element);
      }
      if (typeof CityStockUI !== 'undefined') {
        const scope = storage;
        const id = accountId;
        stockImport = CityStockUI.install({node,button,lang:stockLocale(),fmt,game:gameForFields,storage:scope,names:resourceNames(),
          current:()=>!root.hidden && scope===storage && id===accountId && gameForFields===data.version,
          onSave:()=>{renderResult(); provisions?.refresh();}});
        section.append(stockImport.element);
      }
      const backup = node('details', 'cpTransfer'); backup.append(node('summary', '', words.backup));
      const actions = node('div', 'cpActions'), file = node('input');
      file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true;
      file.onchange = () => { const selected = file.files[0]; file.value = ''; if (selected) importFile(selected); };
      actions.append(button(words.export, download), button(words.showCopy, showText), button(words.import, () => file.click()));
      transfer = node('div', 'cpImport'); message = node('p', 'cpHint'); message.setAttribute('role', 'status');
      if (deviceStorage.accountScoped) {
        backup.append(node('p', 'cpHint', cityAccountImportHint[stockLocale()] || cityAccountImportHint.en));
      }
      backup.append(actions, file);
      // Every kept copy (newest first) can be restored after confirmation or downloaded.
      CityProfile.backups(storage).forEach((item, i) => {
        const line = node('p', 'cpHint', words.previous + ' '), when = node('bdi', '', stamp(item.at)), row = node('div', 'cpActions');
        line.append(when); row.dataset.cityBackup = String(i);
        row.append(button(words.restorePrevious, () => restorePrevious(item)), button(words.downloadPrevious, () => offer(item.raw, fileName('previous-'))));
        backup.append(line, row);
      });
      backup.append(transfer, message); section.append(backup);
      root.replaceChildren(section);
    }
    function activate(all = false, reconnect = false) {
      if (updateScope()) render();
      if (root.hidden || document.hidden) return;
      if (!cloud) {
        verify(reconnect && ['unverifiedOffline', 'unverifiedError'].includes(verification.status));
        return;
      }
      for (const game of all ? CityProfile.games : [data.version]) cloud.schedule(game, false, reconnect);
    }
    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(() => {
        if (root.hidden) {
          smartImport?.cancel(); stockImport?.stop();
          if (cloudPrompt) { cloudPrompt = null; renderCloud(); }
        } else if (cloudRequest) activate();
      }).observe(root, {attributes: true, attributeFilter: ['hidden']});
    }
    if (cloudRequest) {
      window.addEventListener('online', () => activate(true, true));
      window.addEventListener('focus', () => activate(true, navigator.onLine !== false));
      document.addEventListener('visibilitychange', () => activate(true));
      window.addEventListener('storage', event => {
        if (!storage.contains?.(event.key)) return;
        if (updateScope()) { render(); activate(); return; }
        const profileKey = CityProfile.storageKey + ':telegram:' + accountId;
        if (event.key === profileKey && currentRaw !== event.newValue && canReceiveCloud()) {
          editLocally(() => {
            if (currentRaw && currentRaw === event.oldValue) CityProfile.keepBackup(storage, currentRaw, 'sync');
            if (currentRaw !== storage.getItem(CityProfile.storageKey) && canReceiveCloud()) { load(); render(); }
          });
        }
        renderCloud();
      });
    }
    render();
    // Keep the player's previously selected storage slot. Calculations use the shared game table.
    function recruitmentSnapshot() {
      if (updateScope()) render();
      if (!writable || status === 'saveError' ||
          (verification?.candidate && !verification.accountId)) return null;
      const game = data.version, p = profile();
      const effective = typeof CityStockUI !== 'undefined'
        ? CityStockUI.effective(storage, game, p.stock) : {values:p.stock, approximate:[]};
      let inventory = {};
      try { inventory = typeof CityStockUI !== 'undefined' ? CityStockUI.read(storage,data.version) : {}; } catch {}
      const stats = p.systems?.details?.stats || {};
      const speed = key => stats[key]?.unit === 'percent' ? Number(stats[key].value) : null;
      const stock = {}, approximate = {};
      ['food','oil','steel','minerals','uranium','badges'].forEach((key,i)=>{
        if (effective.values[i] !== '') {
          stock[key] = Number(effective.values[i]);
          approximate[key] = Boolean(effective.approximate[i]);
        }
      });
      const speedups = {};
      for (const key of ['recruitment','universal']) if (inventory[key]) {
        speedups[key] = {n:inventory[key].n,approx:inventory[key].approx};
      }
      return {stock,approximate,speedups,ordinarySpeed:speed('training.speed'),
        biochemicalSpeed:speed('biochemical.trainingSpeed')};
    }
    function getGoals(){return profile().systems?.goalQueue ?? null;}
    function goalsSnapshot(){
      const snap=recruitmentSnapshot();if(!snap)return null;
      const p=profile(),stats=p.systems?.details?.stats||{};
      const known=Object.fromEntries(Object.entries(p.levels).filter(([,v])=>v!==null));
      const levelState=CityProfile.estimate(p,meta,table,engines);
      const levels=levelState.state==='ready'?levelState.current:known;
      if(levelState.state==='invalidLevels')levels.main=null;
      let construction;
      try{construction=CityStockUI.read(storage,data.version).construction}catch{}
      return {...snap,levels,unknownLevels:Object.keys(p.levels).filter(k=>p.levels[k]===null),
        buildSpeed:stats['construction.speed']?.unit==='percent'?Number(stats['construction.speed'].value):null,
        recruitSpeed:snap.ordinarySpeed,bioSpeed:snap.biochemicalSpeed,
        speedups:construction?{...snap.speedups,construction:{n:construction.n,approx:construction.approx}}:snap.speedups};
    }
    function changeGoals(command){
      if(!globalThis.AOZCityGoals||!goalsSnapshot())return false;
      try{
        if (storage.getItem(CityProfile.storageKey)!==currentRaw){load();render();return false;}
        const fresh=AOZCityGoals.edit(getGoals(),command);if(!fresh)return false;
        const prior=data, game=prior.version, next=JSON.parse(JSON.stringify(prior)), p=next.profiles[game];
        p.systems??={};p.systems.goalQueue=fresh;
        // Refuse a write if the City profile sanitizer would drop or move the plan.
        const roundtrip=CityProfile.parse(CityProfile.serialize(next,meta),meta);
        if(JSON.stringify(roundtrip?.profiles?.[game]?.systems?.goalQueue)!==JSON.stringify(fresh))return false;
        data=next;const before=currentRaw;
        if(!save({ifCurrent:before})){if(currentRaw===before)data=prior;render();return false;}
        return true;
      }catch{return false;}
    }
    return Object.freeze({render,recruitmentSnapshot,changeGoals});
  }
  return Object.freeze({install});
})();
