(() => {
  const node=(tag,cls,text)=>{
    const e=document.createElement(tag);
    if(cls)e.className=cls;
    if(text!==undefined)e.textContent=text;
    return e;
  };
  const langTag={zh:'zh-Hant','zh-hans':'zh-Hans',pt:'pt-BR'};
  const defaults={food:['Food','Провизия'],oil:['Oil','Нефть'],steel:['Steel','Железо'],minerals:['Minerals','РЗЭ'],uranium:['Uranium','Уран'],biochemical:['Biochemical materials','Биохимические материалы']};
  const ruTypes={infantry:'Пехота',gunner:'Пулемётчик',rocket:'Ракетчик',sniper:'Снайпер',
    tank:'Танк',cannon:'Пушка',shredder:'Шреддер',biker:'Байкер',stormTrooper:'Штурмовик',
    shielder:'Щитоносец',armored:'Бронированный солдат',empCannon:'ЭМИ-пушка',biochemicalZombie:'Биохимический зомби'};
  const enTypes={infantry:'Infantry',gunner:'Gunner',rocket:'Rocket launcher',sniper:'Sniper',
    tank:'Tank',cannon:'Cannon',shredder:'Shredder',biker:'Biker',stormTrooper:'Storm trooper',
    shielder:'Shielder',armored:'Armored soldier',empCannon:'EMP cannon',biochemicalZombie:'Biochemical zombie'};
  const observedCopy={
    ru:['Время с экрана, дд:чч:мм:сс','Время с экрана','Стоимость базовая, без скидок за вербовку.'],
    en:['Time shown in game, dd:hh:mm:ss','Time shown in game','Base resource cost, before recruitment discounts.'],
    es:['Tiempo del juego, dd:hh:mm:ss','Tiempo del juego','Coste base sin descuentos de reclutamiento.'],
    vi:['Thời gian trong game, dd:hh:mm:ss','Thời gian trong game','Chi phí cơ bản chưa gồm giảm giá tuyển quân.'],
    ar:['المدة في اللعبة، dd:hh:mm:ss','المدة في اللعبة','التكلفة الأساسية قبل خصومات التجنيد.'],
    zh:['遊戲顯示時間，dd:hh:mm:ss','遊戲顯示時間','基礎費用，不含招募折扣。'],
    'zh-hans':['游戏显示时间，dd:hh:mm:ss','游戏显示时间','基础费用，不含招募折扣。'],
    hr:['Vrijeme u igri, dd:hh:mm:ss','Vrijeme u igri','Osnovni trošak bez popusta na regrutiranje.'],
    it:['Tempo nel gioco, dd:hh:mm:ss','Tempo nel gioco','Costo base senza sconti di reclutamento.'],
    pt:['Tempo no jogo, dd:hh:mm:ss','Tempo no jogo','Custo base sem descontos de recrutamento.'],
    de:['Zeit im Spiel, tt:hh:mm:ss','Zeit im Spiel','Basiskosten ohne Rekrutierungsrabatte.'],
    nl:['Tijd in het spel, dd:uu:mm:ss','Tijd in het spel','Basiskosten zonder rekruteringskorting.'],
    fr:['Temps dans le jeu, jj:hh:mm:ss','Temps dans le jeu','Coût de base sans remise de recrutement.'],
    ja:['ゲーム内の時間、dd:hh:mm:ss','ゲーム内の時間','募集割引を含まない基本コスト。'],
    ko:['게임 표시 시간, dd:hh:mm:ss','게임 표시 시간','모집 할인 전 기본 비용입니다.'],
    th:['เวลาในเกม dd:hh:mm:ss','เวลาในเกม','ต้นทุนพื้นฐานก่อนส่วนลดการเกณฑ์ทหาร'],
    tr:['Oyundaki süre, gg:ss:dd:sn','Oyundaki süre','Asker alımı indirimleri hariç temel maliyet.'],
    pl:['Czas w grze, dd:gg:mm:ss','Czas w grze','Koszt podstawowy bez rabatów na rekrutację.'],
    ms:['Masa dalam permainan, hh:jj:mm:ss','Masa dalam permainan','Kos asas tanpa diskaun pengambilan.'],
    id:['Waktu dalam permainan, hh:jj:mm:ss','Waktu dalam permainan','Biaya dasar tanpa diskon perekrutan.']
  };
  function mount(root,opts){
    const data=globalThis.AozRecruitmentData,core=globalThis.AozRecruitmentCore;
    if(!data||!core)throw new Error('Recruitment data unavailable');
    const list=Array.isArray(data.units)?data.units:Object.values(data.units);
    const resolve=(value,locale)=>{
      if(typeof value==='string')return value;
      if(Array.isArray(value))return value[0];
      return value?.[locale]||value?.en||value?.ru||'';
    };
    const code=opts.lang, words=()=>globalThis.AOZExpansionCopy[code()]||globalThis.AOZExpansionCopy.en;
    const nf=()=>new Intl.NumberFormat(langTag[code()]||code());
    function duration(seconds) {
      if(seconds===null||seconds===undefined||!Number.isFinite(seconds)||seconds<0)return '—';
      let remaining=Math.round(seconds);const t=langTag[code()]||code();
      try {
        const out=[];
        for(const [step,unit] of [[86400,'day'],[3600,'hour'],[60,'minute'],[1,'second']]){
          const q=Math.floor(remaining/step);remaining%=step;
          if(q||!out.length&&step===1)out.push(new Intl.NumberFormat(t,{style:'unit',unit,unitDisplay:'short'}).format(q));
        }
        return out.join(' ');
      }catch{return nf().format(Math.round(seconds))+' s';}
    }
    let city=null,useCity=false, universal=false, qty='1', speed='', cap='', observed='', selected=String(list[0]?.id||'');
    const numericText=value=>String(value).normalize('NFKC').replace(/[٠-٩۰-۹๐-๙]/g,c=>{
      const cp=c.charCodeAt(0);return String(cp-(cp>=0x0e50?0x0e50:cp>=0x06f0?0x06f0:0x0660));
    }).replace(/٫/g,'.').trim();
    const num=(value,min,max,integer)=>{
      if(typeof value==='string'&&value.trim()==='')return null;
      const text=numericText(value);
      if(!/^(?:\d+)(?:[.,]\d+)?$/.test(text))return null;
      const n=Number(text.replace(',','.'));
      return Number.isFinite(n)&&n>=min&&n<=max&&(!integer||Number.isSafeInteger(n))?n:null;
    };
    const button=(label,action)=>{const b=node('button','',label);b.type='button';b.onclick=action;return b};
    function render(){
      const l=words(),loc=code(), number=nf();
      const panel=node('div','exp-panel exp-recruit'),head=node('header','exp-hero');
      const portrait=node('img','exp-portrait');portrait.alt='';portrait.hidden=true;
      const heroCopy=node('div','exp-hero-copy'), heroUnit=node('p','exp-hero-unit');
      heroCopy.append(node('h1','',l[0]),heroUnit);
      head.append(heroCopy,portrait);panel.append(head);
      const form=node('div','exp-card'),unitLabel=node('label','exp-field'),select=node('select');
      select.dataset.recruitUnit='';
      const actual=observedCopy[loc]||observedCopy.en;
      const current=list.find(u=>String(u.id)===selected)||list[0];
      const buildingId=String(current.buildingId),buildingList=data.buildings||[];
      const group=node('div','exp-building-tabs');
      const groupName=(bid,display=false)=>{
        const v=Array.isArray(buildingList)?buildingList.find(x=>String(x.id)===String(bid)):buildingList[bid];
        if(display&&v?.key==='main')return (loc==='ru'?'Биозомби':resolve(list.find(u=>u.buildingKey==='main')?.names,loc))||'Biochemical zombies';
        return opts.buildingName?.(v?.key)||resolve(v?.names||v?.name||v,loc)||l[3];
      };
      const unitLabelName=u=>loc==='ru'?(ruTypes[u.type]||resolve(u.names,loc)):resolve(u.names||u.name,loc);
      for(const bid of new Set(list.map(u=>String(u.buildingId)))){
        const b=button(groupName(bid,true),()=>{if(buildingId===bid)return;selected=String(list.find(u=>String(u.buildingId)===bid).id);observed='';render();root.querySelector('[data-recruit-building][aria-pressed="true"]')?.focus()});
        b.replaceChildren(node('span','exp-building-label',groupName(bid,true)));
        b.setAttribute('aria-pressed',String(bid===buildingId));b.dataset.recruitBuilding=bid;group.append(b);
      }
      const byBuilding=list.filter(u=>String(u.buildingId)===buildingId);
      const type=node('select');type.dataset.recruitType='';
      for(const key of new Set(byBuilding.map(u=>u.type))){
        const first=byBuilding.find(u=>u.type===key);
        const lbl=(loc==='ru'?ruTypes[key]:loc==='en'?enTypes[key]:null)||unitLabelName(first);
        const o=node('option','',lbl);o.value=key;type.append(o);
      }
      type.value=current.type;
      type.onchange=()=>{selected=String(byBuilding.find(u=>u.type===type.value).id);observed='';render();root.querySelector('[data-recruit-type]')?.focus()};
      for(const u of byBuilding.filter(v=>v.type===current.type).sort((a,b)=>a.tier-b.tier)){
        const o=node('option','',u.tier?'T'+u.tier:unitLabelName(u));o.value=String(u.id);select.append(o);
      }
      select.value=selected;
      select.onchange=()=>{selected=select.value;observed='';observedField.input.value='';update()};
      const typeLabel=node('label','exp-field');typeLabel.append(node('span','exp-muted',l[3]),type);
      unitLabel.append(node('span','exp-muted','T'),select);
      const unitGrid=node('div',type.options.length>1?'exp-grid':'exp-field');
      if(type.options.length>1)unitGrid.append(typeLabel);
      unitGrid.append(unitLabel);
      const requirements=node('p','exp-muted');requirements.style.margin='7px 0 10px';
      const grid=node('div','exp-grid');
      function field(label,value,id,mode,onInput){
        const wrap=node('label'),input=node('input');input.type='text';input.inputMode=mode;input.maxLength=12;input.value=value;
        input.dataset[id]=''; input.oninput=()=>{onInput(input.value);update()};
        wrap.append(node('span','exp-muted',label),input);return {wrap,input};
      }
      const count=field(l[4],qty,'recruitQuantity','numeric',v=>{qty=v;observed='';observedField.input.value=''});
      const bonus=field(l[5],speed,'recruitSpeed','decimal',v=>speed=v);
      const capacity=field(l[6],cap,'recruitCapacity','numeric',v=>cap=v);
      const observedField=field(actual[0],observed,'recruitObserved','numeric',v=>observed=v);
      observedField.input.placeholder='00:00:00:00';
      grid.append(count.wrap,bonus.wrap,capacity.wrap,observedField.wrap);
      const resources=node('div','exp-card'),timing=node('div','exp-card');
      timing.setAttribute('aria-live','polite');resources.setAttribute('aria-live','polite');
      const actions=node('div','exp-actions');
      const cityToggle=button(l[7],()=>{useCity=!useCity;city=useCity?(opts.snapshot?.()||null):null;update()});
      cityToggle.dataset.recruitCity='';
      actions.append(cityToggle,button(l[21],()=>opts.openCity?.()));
      const addGoal=opts.addGoal&&opts.goalLabel?button(opts.goalLabel(),()=>{
        if(!opts.addGoal?.(draftGoal))addGoal.setAttribute('aria-invalid','true');
      }):null;
      let draftGoal=null;
      if(addGoal){addGoal.dataset.recruitAddGoal='';actions.append(addGoal);}
      const info=node('p','exp-muted',l[22]);info.style.marginTop='8px';
      const stockStatus=node('p','exp-muted');stockStatus.style.marginTop='6px';stockStatus.setAttribute('role','status');
      const universalWrap=node('label','exp-bonus'),universalInput=node('input');
      universalInput.type='checkbox';universalInput.checked=universal;universalInput.onchange=()=>{universal=universalInput.checked;update()};
      universalWrap.append(universalInput,node('span','',l[20]));
      form.append(group,unitGrid,requirements,grid,actions,universalWrap,info,stockStatus);
      panel.append(form,timing,resources);root.replaceChildren(panel);
      function update(){
        if(useCity)city=opts.snapshot?.()||null;
        const u=list.find(v=>String(v.id)===selected);
        const art=globalThis.AOZRecruitmentArt?.[selected];
        portrait.hidden=!art;
        if(art)portrait.src='data/expansion/troops/'+art;
        head.dataset.family=u?.buildingKey||'camp';
        heroUnit.textContent=u?('T'+u.tier+' · '+unitLabelName(u)):'';

        const n=num(qty,1,1000000,true);
        const isBio=u?.type==='biochemicalZombie';
        const citySpeed=isBio?city?.biochemicalSpeed:city?.ordinarySpeed;
        bonus.input.placeholder=useCity&&citySpeed!==null&&citySpeed!==undefined?String(citySpeed):'—';
        cityToggle.setAttribute('aria-pressed',String(useCity));
        universalWrap.hidden=!city||isBio;
        stockStatus.textContent=useCity&&!city?l[15]:city&&Object.values(city.approximate||{}).some(Boolean)?l[17]:'';
        const chosenSpeed=num(speed,0,100000,false);
        const chosenCap=num(cap,1,1000000,true);
        const parts=/^([0-9]{1,4}):([0-9]{2}):([0-9]{2}):([0-9]{2})$/.exec(numericText(observed));
        const seen=parts&&Number(parts[2])<24&&Number(parts[3])<60&&Number(parts[4])<60
          ? Number(parts[1])*86400+Number(parts[2])*3600+Number(parts[3])*60+Number(parts[4]) : null;
        const invalidObserved=Boolean(observed.trim()&&(!seen||seen<1));
        observedField.input.setAttribute('aria-invalid',String(invalidObserved));
        requirements.textContent=u?[groupName(u.buildingId)+' '+number.format(u.buildingLevel),...u.prerequisites.map(p=>resolve(p.names||p.name,loc)+' '+number.format(p.level))].join(' · '):'';
        const invalid=invalidObserved||!n||(!chosenCap&&cap.trim()!=='')||(chosenSpeed===null&&speed.trim()!=='');
        count.input.setAttribute('aria-invalid',String(!n));
        bonus.input.setAttribute('aria-invalid',String(chosenSpeed===null&&speed.trim()!==''));
        capacity.input.setAttribute('aria-invalid',String(!chosenCap&&cap.trim()!==''));
        draftGoal=null;
        if(addGoal){addGoal.disabled=true;addGoal.removeAttribute('aria-invalid');}
        timing.replaceChildren(); resources.replaceChildren();
        if(invalid||!u){timing.append(node('p','exp-muted',n?l[16]:l[23]));resources.hidden=true;return}
        resources.hidden=false;
        const speedups=city&&!isBio?{...city.speedups}:null;
        if(speedups&&!universal)delete speedups.universal;
        const sp=chosenSpeed??citySpeed??null;
        let q;
        try{q=core.quote(u,{quantity:n,speedPercent:sp,displayedCapacity:chosenCap,stock:city?.stock,speedups,includeUniversal:universal,observedTotalSeconds:seen})}
        catch{timing.append(node('p','exp-muted',l[16]));resources.hidden=true;return}
        draftGoal={kind:'recruit',unit:u.id,quantity:n,...(chosenSpeed===null?{}:{speed:chosenSpeed}),
          ...(seen===null?{}:{observed:seen}),...(chosenCap===null?{}:{capacity:chosenCap})};
        if(addGoal)addGoal.disabled=false;
        const metrics=node('div','exp-summary');
        function add(label,val){const d=node('div');d.append(node('span','exp-muted',label),node('strong','',val));metrics.append(d)}
        add(l[8],'≈ '+duration(q.baseSeconds));
        if(seen)add(actual[1],duration(q.durationSeconds));
        else if(sp!==null)add(l[9],duration(q.estimatedSeconds));
        if(!isBio&&q.batches!==null&&q.batches!==undefined)add(l[10],number.format(q.batches));
        if(city) {
          if(!isBio&&city.speedups.recruitment)add(l[18],duration(city.speedups.recruitment.n));
          if(!isBio&&universal&&city.speedups.universal)add(l[19],duration(city.speedups.universal.n));
          if(!isBio&&(sp!==null||seen))add(l[13],(q.speedupApproximate&&q.speedupDeficitSeconds!=null?'≈ ':'')+duration(q.speedupDeficitSeconds));
        }
        timing.append(metrics);
        resources.append(node('h2','',l[11]),node('p','exp-muted',actual[2]));
        const rows=node('dl','exp-resources');
        if(city){const h=node('div');h.append(node('dt','', ''),node('dd','',l[11]),node('dd','',l[12]));rows.append(h)}
        for(const [key,value] of Object.entries(q.cost||{})) {
          if(!value)continue;
          const fallback=defaults[key]||[key,key];
          const rdata=Array.isArray(data.resources)?data.resources.find(v=>v.key===key):data.resources?.[key];
          const alias=(loc==='ru'&&rdata?.names?.ru)||opts.resourceName?.(key)||resolve(rdata?.names||rdata?.name||rdata,loc)||fallback[loc==='ru'?1:0];
          const r=node('div');r.append(node('dt','',alias),node('dd','',number.format(value)));
          const deficit=q.resourceDeficit?.[key];
          if(city)r.append(node('dd','',deficit==null?'—':(city.approximate?.[key]?'≈ ':'')+number.format(deficit)));
          rows.append(r);
        }
        resources.append(rows);
      }
      update();
    }
    render();
    return {render,refresh(){if(useCity)city=opts.snapshot?.()||null;render()}};
  }
  globalThis.AOZRecruitmentUI={mount};
})();
