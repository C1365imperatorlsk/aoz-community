const CityStockUI = (() => {
  'use strict';
  const balances = ['food','oil','steel','minerals'];
  const ids = [...balances,'fuel','xp','universal','construction','healing','recruitment','research'];
  const key = game => 'aozInventory_v1:' + game;
  function load(storage, game) {
    const raw = storage.getItem(key(game));
    if (raw === null) return {};
    const data = JSON.parse(raw);
    if (data?.schema !== 1 || !data.rows || typeof data.rows !== 'object') throw Error('inventory-storage');
    const rows = {};
    for (const id of ids) {
      if (!Object.hasOwn(data.rows, id)) continue;
      const v = data.rows[id];
      const parsed = ids.indexOf(id) >= 6 ? StockOCR.duration(String(v?.text)) : StockOCR.balance(String(v?.text));
      if (!parsed || parsed.n !== v.n || parsed.approx !== v.approx) throw Error('inventory-storage');
      rows[id] = parsed;
    }
    return rows;
  }
  function effective(storage, game, stock) {
    const values = [...stock], approximate = [];
    try {
      const saved = load(storage,game);
      balances.forEach((id,i) => {
        if (values[i] !== '' || !saved[id]) return;
        values[i] = String(saved[id].n);
        approximate[i] = saved[id].approx;
      });
    } catch {}
    return {values,approximate};
  }
  // These two imported balances are not construction inputs.
  function overview({node,lang,fmt,game,storage}) {
    const words = CityStockWords[lang] || CityStockWords.en;
    const labels = lang === 'ru' ? ['Топливо (канистры)',words[7]] : words.slice(6,8);
    const element = node('dl','cpSmartList cpInventoryOverview');
    element.dataset.cityInventoryOverview = '';
    const refresh = () => {
      let rows = {};
      try { rows = load(storage,game); } catch {}
      element.replaceChildren();
      for (const [i,id] of ['fuel','xp'].entries()) {
        const row = rows[id], label = node('dt','',labels[i]), amount = node('dd');
        amount.dataset.cityInventoryBalance = id;
        amount.append(node('bdi','',row ? (row.approx ? '≈ ' : '') + fmt(row.n) : '—'));
        if (row) amount.dataset.value = String(row.n);
        element.append(label,amount);
      }
    };
    refresh();
    return {element,refresh};
  }
  function install({node,button,lang,fmt,game,storage,names,current,onSave,revealFeedback,guestNotice = ''}) {
    const [title,guideTitle,path,top,bottom,speed,...rest] = CityStockWords[lang] || CityStockWords.en;
    const labels = [...names.slice(0,4),...rest.slice(0,7)];
    const [note,unread,conflict,failure] = rest.slice(7);
    const ui = previewCopy?.screenshots || cityImportWords[lang] || cityImportWords.en;
    const city = globalThis.aozEarlyCopy?.city || cityProfileWords[lang] || cityProfileWords.en;
    const section = node('section','cpSmart cpInventory'); section.dataset.cityInventory = '';
    const guide = node('details','cpSmartSaved'), cards = node('ol','cpInventoryGuide');
    guide.append(node('summary','',guideTitle),node('p','cpHint',path),cards);
    for (const [heading,fields] of [[top,labels.slice(0,4)],[bottom,labels.slice(4,6)],[speed,labels.slice(6)]]) {
      const item = node('li','cpInventoryExample');
      item.append(node('strong','',heading));
      for (const field of fields) item.append(node('span','',field));
      cards.append(item);
    }
    const file = node('input'), actions = node('div','cpActions'), status = node('p','cpHint'), review = node('div'), saved = node('details','cpSmartSaved');
    file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp'; file.multiple = true; file.hidden = true;
    file.dataset.cityInventoryFile = '';
    status.setAttribute('role','status');
    let job, draft;
    const languageTitle=CityStockLanguageLabel[lang]||CityStockLanguageLabel.en;
    const languageField=node('label','cpField cpStockLanguage',languageTitle);
    const languageSelect=node('select');
    const available=HubLocales.available.filter(({id})=>CityStockGame.profiles[id]);
    const languageNames = lang === 'ka' && typeof CityImportGeorgianCopy !== 'undefined' ? CityImportGeorgianCopy.languages : null;
    for(const {id,label} of available)languageSelect.add(new Option(languageNames?.[id] || label,id));
    languageSelect.value=available.some(p=>p.id===lang)?lang:'en';
    languageField.append(languageSelect);
    if (lang === 'ka') guide.append(node('p','cpHint','აირჩიეთ იმ თამაშის ენა, რომელზეც ეკრანის სურათია გადაღებული. ქართული ტექსტის ამოცნობა მიუწვდომელია.'));
    const pick = button(ui.choose, () => file.click());
    pick.classList.add('cpSmartPrimary');
    const stop = button(ui.cancel, () => {
      job?.abort();
      job = null; draft = null;
      pick.disabled = false; languageSelect.disabled = false; stop.hidden = true;
      review.replaceChildren(); status.textContent = '';
    });
    stop.hidden = true;
    actions.append(pick,stop);
    const text = (value, data) => value.replace(/\{(\w+)\}/g,(_,n)=>data[n]??'');
    function list(rows, conflicts) {
      const dl = node('dl','cpSmartList');
      ids.forEach((id,i) => {
        const v = rows[id]; if (!v && !conflicts) return;
        const dt = node('dt','',labels[i]), dd = node('dd');
        const bdi = node('bdi','',v ? (i>=6?v.text:(v.approx?'≈ ':'')+fmt(v.n)) : (conflicts.includes(id)?conflict:unread));
        if (v) {dd.dataset.cityInventoryRow = id;dd.dataset.value = String(v.n);}
        dd.append(bdi); dl.append(dt,dd);
      });
      return dl;
    }
    function showSaved() {
      try {
        const rows = load(storage,game);
        saved.hidden = !Object.keys(rows).length;
        saved.replaceChildren(node('summary','',city.stock),list(rows));
      } catch {
        saved.hidden = true; status.textContent = city.saveError;
      }
    }
    file.onchange = async () => {
      const files = Array.from(file.files); file.value = ''; if (!files.length || job) return;
      draft = null; review.replaceChildren();
      if (files.length > 3) {status.textContent = failure; revealFeedback(status); return;}
      const controller = new AbortController();job=controller;
      pick.disabled = true; languageSelect.disabled = true; stop.hidden = false;
      status.textContent = text(ui.counts,{n:'…'});
      try {
        await CityOCRLoader.stock(controller.signal);
        if(job!==controller||controller.signal.aborted||!current())return;
        const result = await readStock(files,controller.signal,(i,n)=>{
          if (job === controller) status.textContent = fmt(Math.min(i+1,n)) + ' / ' + fmt(n);
        },languageSelect.value);
        if (job !== controller || !current()) return;
        const count = Object.keys(result.readings).length;
        status.textContent = text(ui.counts,{n:fmt(count)}) + ' · ' + fmt(ids.length);
        if (result.rejected.length) status.textContent += ' ' + text(ui.ignored,{n:fmt(result.rejected.length)});
        if (!count && !result.conflicts.length) {status.textContent = failure; revealFeedback(status); return;}
        draft = result.readings;
        const heading = node('h4','',ui.ready);
        review.append(heading,list(draft,result.conflicts));
        if (guestNotice) review.append(node('p','cpHint',guestNotice));
        const apply = button(ui.apply, () => {
          if (!draft || !current()) return;
          try {
            const confirmed = StockOCR.apply(load(storage,game),draft);
            storage.setItem(key(game),JSON.stringify({schema:1,rows:confirmed}));
          } catch {status.textContent = city.saveError;revealFeedback(status);return;}
          draft = null;review.replaceChildren();stop.hidden=true;
          status.textContent = guestNotice || city.saved;showSaved();onSave();
          revealFeedback(status);
        });
        apply.classList.add('cpSmartPrimary'); apply.dataset.cityInventoryApply = '';
        apply.disabled = !count;review.append(apply);
        revealFeedback(heading);
      } catch {
        if (job === controller) {status.textContent = failure; revealFeedback(status);}
      } finally {
        if (job === controller) {job=null;pick.disabled=false;languageSelect.disabled=false;stop.hidden=!draft;}
      }
    };
    section.append(node('h3','',title),guide,languageField,actions,file,status,review,saved,node('p','cpHint',[note,guestNotice].filter(Boolean).join(' ')));
    showSaved();
    return {element:section,stop:()=>{job?.abort();job=null;draft=null;pick.disabled=false;languageSelect.disabled=false;stop.hidden=true;review.replaceChildren();status.textContent='';},hasDraft:()=>Boolean(job || draft)};
  }
  return {install,effective,overview,read:load};
})();
