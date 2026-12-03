const CityImportUI = (() => {
  'use strict';
  function install({node, button, lang, fmt, stamp, game, profile, canWrite, commit}) {
    const w = previewCopy?.screenshots || cityImportWords[lang], screen = CityImportDetails;
    const display = lang === 'zh-hans' && typeof CityProfileSimplifiedCopy !== 'undefined' ? CityProfileSimplifiedCopy.details : null;
    const statName = stat => display?.stats[stat.id] || stat.labels[lang] || stat.labels.en;
    const sectionName = (key, names) => display?.sections[key] || names[lang] || names.en;
    const section = node('section', 'cpSmart');
    const actions = node('div', 'cpActions'), file = node('input'), video = node('input');
    const vw = previewCopy?.video || cityVideoWords[lang];
    const status = node('p', 'cpHint cpSmartStatus'), output = node('div', 'cpSmartOutput');
    let controller, reviewing = false;
    const text = (key, args = {}) => w[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    function say(key, args) { status.textContent = key ? text(key, args) : ''; }
    status.setAttribute('role', 'status');
    file.type = 'file'; file.multiple = true; file.accept = 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp'; file.hidden = true;
    file.dataset.cityScreenshot = '';
    const choose = button(w.choose, () => file.click());
    choose.dataset.cityOcrChoose = '';
    choose.classList.add('cpSmartPrimary');
    video.type = 'file'; video.accept = 'video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm'; video.hidden = true;
    video.dataset.cityVideo = '';
    const chooseVideo = button(vw.choose, () => video.click());
    chooseVideo.dataset.cityVideoChoose = '';
    actions.append(choose, chooseVideo);
    section.append(node('h3', '', w.title), node('p', 'cpHint', w.hint),
      node('p', 'cpHint', vw.hint), node('p', 'cpHint cpVideoBetaHint', vw.arabicBetaHint), file, video, actions, status, output);
    function setDisabled(disabled) { choose.disabled = chooseVideo.disabled = disabled; }
    const videoText = (key, args = {}) => vw[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    function stop() { controller?.abort(); controller = null; }
    function restore() {
      stop(); reviewing = false; output.replaceChildren();
      const p = profile(), details = p.systems?.details, newer = details && details.schema !== 1;
      setDisabled(!canWrite() || Boolean(newer));
      if (choose.disabled) say(newer ? 'newer' : 'unavailable');
      if (details?.schema !== 1) return;
      const stampLine = node('p', 'cpHint', text('updated', {date: stamp(details.updatedAt)}));
      stampLine.dataset.cityOcrUpdated = '';
      const stored = node('details', 'cpSmartSaved');
      stored.append(node('summary', '', w.stored + ' · ' + fmt(Object.keys(details.stats).length)));
      for (const [key, names] of Object.entries(screen.sections)) {
        const list = node('dl', 'cpSmartList');
        for (const stat of screen.stats.filter(stat => stat.section === key && details.stats[stat.id])) {
          const value = node('dd'), isolated = node('bdi', '', CitySmartImport.format(details.stats[stat.id], lang));
          isolated.dir = 'ltr'; value.append(isolated);
          list.append(node('dt', '', statName(stat)), value);
        }
        if (list.childElementCount) stored.append(node('h4', '', sectionName(key, names)), list);
      }
      output.append(stampLine, stored);
      if (p.detailsUndo && !choose.disabled) {
        const undo = button(w.undo, () => {
          reviewing = true;
          const line = node('div', 'cpNotice');
          line.append(node('p', '', w.confirmUndo));
          const confirmation = node('div', 'cpActions');
          confirmation.append(button(w.undo, async () => {
            for (const control of confirmation.children) control.disabled = true;
            const state = await commit('undo');
            restore(); say(state);
          }), button(w.cancel, restore));
          line.append(confirmation); undo.replaceWith(line);
          confirmation.firstElementChild.focus();
        });
        undo.dataset.cityOcrUndo = '';
        output.append(undo);
      }
    }
    function preview(result) {
      if (result.rows.length) { reviewing = true; output.replaceChildren(); }
      else restore();
      const isVideo = Boolean(result.video);
      const sources = [...new Set(result.observations.filter(Boolean).map(image => image.lang))];
      const arabicVideoBeta = isVideo && sources.includes('ar');
      const validRows = result.rows.filter(row => isVideo ? CitySmartImport.completeEntry(row.readings[0]?.entry) : row.readings.some(reading => reading.entry));
      const certainCount = validRows.length;
      say('counts', {n: fmt(certainCount)});
      if (result.rejected.length) output.append(node('p', 'warn', isVideo ? videoText('ignored', {n: fmt(result.rejected.length)}) : text('ignored', {n: fmt(result.rejected.length)})));
      if (isVideo) {
        if (arabicVideoBeta) {
          const warning = node('p', 'warn cpVideoBetaReview', vw.arabicBetaReview);
          warning.dataset.cityArabicBeta = '';
          output.append(warning);
        }
        if (result.video.missingIds.length) output.append(node('p', 'warn', videoText('missing', {n: fmt(result.video.missingIds.length)})));
        if (result.video.truncated || result.retryError) output.append(node('p', 'warn', vw.partial));
      } else if (result.observations.some(image => image?.unmatched)) output.append(node('p', 'warn', w.partial));
      if (!result.rows.length) return;
      const heading = node('h4', 'cpSmartHeading', w.ready);
      const source = node('p', 'cpHint');
      source.append(node('bdi', '', (display?.title || screen.title[lang] || screen.title.en) + ' · ' + sources.map(l => screen.profile(l)?.name || l).join(' / ')));
      output.append(heading, source);
      const saved = profile().systems?.details?.stats || {};
      const controls = new Map();
      const form = node('div', 'cpSmartReview');
      let committing = false;
      const confirm = button(w.apply, async () => {
        const entries = {};
        for (const [id, control] of controls) if (control.include.checked && control.value()) entries[id] = control.value();
        if (committing || !Object.keys(entries).length) return;
        committing = true; cancel.disabled = true; setDisabled(true); update();
        const state = await commit('apply', entries);
        committing = false; cancel.disabled = false; setDisabled(!canWrite());
        if (state !== 'changed') restore();
        else update();
        say(state);
      });
      confirm.dataset.cityOcrApply = '';
      confirm.classList.add('cpSmartPrimary');
      function update() {
        const selected = [...controls.values()].filter(control => control.include.checked);
        confirm.disabled = committing || !selected.length || selected.some(control => !control.value());
      }
      for (const [key, names] of Object.entries(screen.sections)) {
        const rows = result.rows.filter(row => row.stat.section === key);
        if (!rows.length) continue;
        const group = node('details', 'cpSmartGroup');
        group.open = true;
        group.append(node('summary', '', sectionName(key, names) + ' · ' + fmt(rows.length)));
        for (const row of rows) {
          const {stat, conflict} = row, reading = row.readings[0];
          const review = row.review || arabicVideoBeta;
          const box = node('fieldset', review ? 'cpSmartRow cpSmartReviewRow' : 'cpSmartRow');
          box.dataset.cityOcrStat = stat.id;
          const legend = node('legend', '', statName(stat)); box.append(legend);
          if (review) box.append(node('p', 'warn', conflict ? (isVideo ? vw.conflict : w.conflict) : reading.entry ? w.review : w.noValue));
          const include = node('input');
          include.type = 'checkbox';
          include.checked = !review;
          include.setAttribute('aria-label', w.check + ' · ' + statName(stat));
          include.dataset.cityOcrInclude = '';
          const input = node('input');
          input.type = 'text'; input.dir = 'ltr'; input.maxLength = 100;
          input.autocomplete = 'off'; input.spellcheck = false;
          input.value = reading.entry && !conflict ? CitySmartImport.format(reading.entry, lang) : '';
          input.dataset.cityOcrValue = '';
          const field = node('label', 'cpField', w.value);
          field.append(input); box.append(field);
          if (saved[stat.id]) {
            const line = node('p', 'cpHint', w.current + ' '), bdi = node('bdi', '', CitySmartImport.format(saved[stat.id], lang));
            bdi.dir = 'ltr'; line.append(bdi); box.append(line);
          }
          if (conflict) {
            box.append(node('p', 'cpHint', w.alternatives));
            const alternatives = node('div', 'cpActions');
            for (const option of row.readings.filter(read => read.entry)) {
              const value = CitySmartImport.format(option.entry, lang);
              const pick = button(value, () => { input.value = value; include.checked = true; validate(); });
              pick.dir = 'ltr'; alternatives.append(pick);
            }
            box.append(alternatives);
          }
          const check = node('label', 'cpSmartCheck');
          check.append(include, node('span', '', w.check)); box.append(check);
          const value = () => {
          const entry = CitySmartImport.readValue(input.value, stat.unit, lang)?.entry || null;
          return isVideo && !CitySmartImport.completeEntry(entry) ? null : entry;
        };
          function validate() {
            input.setAttribute('aria-invalid', String((include.checked || input.value !== '') && !value()));
            update();
          }
          input.oninput = () => { include.checked = true; validate(); };
          include.onchange = validate;
          controls.set(stat.id, {value, include});
          group.append(box);
        }
        form.append(group);
      }
      const buttons = node('div', 'cpActions');
      const cancel = button(w.cancel, () => { restore(); say(); (isVideo ? chooseVideo : choose).focus(); });
      buttons.append(confirm, cancel);
      form.append(buttons);
      output.append(form);
      update();
    }
    async function importSelection(input, isVideo) {
      const selected = [...input.files]; input.value = '';
      if (!selected.length || !canWrite() || choose.disabled) return;
      stop(); reviewing = false; output.replaceChildren();
      const {files, fileBytes, batchBytes} = CityImportOCR.limits;
      const invalid = isVideo
        ? selected.length !== 1 || !selected[0].size || selected[0].size > CityVideoImport.limits.bytes
        : selected.length > files || selected.some(item => item.size > fileBytes) ||
          selected.reduce((total, item) => total + item.size, 0) > batchBytes;
      if (invalid) { restore(); if (isVideo) status.textContent = vw.size; else say('size'); return; }
      const run = new AbortController();
      controller = run;
      setDisabled(true);
      const progress = node('progress');
      progress.max = selected.length; progress.value = 0; progress.setAttribute('aria-label', isVideo ? vw.choose : w.title);
      output.append(progress, button(w.cancel, () => { restore(); say(); (isVideo ? chooseVideo : choose).focus(); }));
      if (isVideo) status.textContent = vw.start;
      try {
        const result = isVideo ? await CityVideoImport.importDetails(selected[0], {
          preferred: lang, game, signal: run.signal,
          // Keep the UI serial until real-device memory and responsiveness are verified.
          parallelWorkers: 1,
          onProgress({phase, done, total}) {
            if (controller !== run) return;
            progress.max = Math.max(1, total); progress.value = Math.min(done, total);
            status.textContent = videoText(phase === 'ocr' ? 'reading' : 'extracting', {done: fmt(Math.min(done, total)), total: fmt(total)});
          }
        }) : await CityImportOCR.scan(selected, {preferred: lang, game, signal: run.signal,
          onProgress(i, n) {
            if (controller !== run) return;
            progress.value = i;
            say('working', {done: fmt(Math.min(i + 1, n)), total: fmt(n)});
          }});
        if (controller === run) preview(result);
      } catch (error) {
        if (controller === run) {
          restore();
          if (isVideo) status.textContent = ['video-size', 'video-duration', 'video-dimensions'].includes(error?.message) ? vw.size : vw.failed;
          else say('failed');
        }
      } finally {
        if (controller === run) { controller = null; setDisabled(!canWrite()); }
      }
    }
    file.onchange = () => importSelection(file, false);
    video.onchange = () => importSelection(video, true);
    restore();
    return {element: section, stop, hasDraft: () => reviewing || Boolean(controller),
      cancel() { if (controller) { restore(); say(); } }};
  }
  return Object.freeze({install});
})();
