const HubUpdate = (()=>{
 const data = {"avatars":[[[1,1,1250,50397427,50],[2,1,2900,50397427,74],[3,1,5000,50397427,98],[4,1,7500,50397427,122],[5,1,10390,50397427,146],[6,2,17300,50397427,170],[7,2,21250,50397427,194],[8,2,25500,50397427,218],[9,2,37540,50397427,242],[10,3,42880,50397427,266]],[[1,1,1250,50397428,50],[2,1,2900,50397428,74],[3,1,5000,50397428,98],[4,1,7500,50397428,122],[5,1,10390,50397428,146],[6,2,17300,50397428,170],[7,2,21250,50397428,194],[8,2,25500,50397428,218],[9,2,37540,50397428,242],[10,3,42880,50397428,266]]],"levels":[[1,3750,2,2,[50397244,30]],[2,11250,2,2,[50462871,300,50397244,75]],[3,45000,3,3,[50462871,600,50397254,25,50397255,25,50397244,100]],[4,180000,3,3,[50462871,1000,50397254,60,50397255,60,50397244,100]],[5,480000,4,4,[50462871,1500,50397254,100,50397255,100,50397244,100]]],"donations":[[1,1,4],[2,2,10],[2,2,9999]]};
 const locale=()=>HubLocales.identify(document.getElementById('lang').value)||'en';
 const copy=()=>HubUpdateCopy.messages[locale()];
 const fmt=n=>new Intl.NumberFormat(HubLocales.languageTag(locale())).format(n);
 function el(tag,text,cls){
   const e=document.createElement(tag);
   if(text!=null)e.textContent=text;
   if(cls)e.className=cls;
   return e;
 }
 function image(id){
   const img=el('img');
   img.src='data/expansion/updates/'+id+'.png';
   img.alt='';
   return img;
 }
 function line(parent,key,value){
   const r=el('div',null,'au-line');
   r.append(el('span',key),el('bdi',value));parent.append(r);return r;
 }
 function action(label,fn,icon){
   const b=el('button',null,'au-action');
   b.type='button';
   if(icon)b.append(image(icon));
   b.append(el('span',label));b.onclick=fn;
   return b;
 }
 function card(title,icon){
   const box=el('section',null,'au-box');
   const h=el('h3');
   if(icon)h.append(image(icon));
   h.append(el('span',title));box.append(h);return box;
 }
 function avatars(section){
   const m=copy(), wrap=el('details',null,'au-wrap');
   wrap.append(el('summary',m.avatars+' · '+m.fragment));
   line(wrap,m.chest,m.fragment).dataset.searchTarget='fragment';
   wrap.append(el('p',m.choose));wrap.lastChild.dataset.searchTarget='choose';
   data.avatars.forEach((rows,i)=>{
     const box=card(m.vera+' · '+(i?m.nightstar:m.starveil),i?'nightstar':'starveil');
     box.append(el('p',officerAttributeLabel(rows[0][3],lang())));
     const tab=el('table'),head=tab.createTHead().insertRow();
     for(const title of [m.level,'×',m.power,'%'])head.append(el('th',title));
     const body=tab.createTBody();
     for(const [lv,count,power,,raw] of rows){
       const row=body.insertRow();
       for(const value of [lv,count,power,raw/10])row.insertCell().textContent=fmt(value);
     }
     box.dataset.searchTarget=i?'nightstar':'starveil';box.append(tab);wrap.append(box);
   });
   section.append(wrap);
 }
 function goalRows(){
   const m=copy(),tables=globalThis.aozPreviewTables;
   const words=tables?.officerWords||officerWords[lang()];
   const extras=tables?.officerExtraWords||officerExtraWords[lang()];
   const gear=tables?.officerEquipmentWords||officerEquipmentWords[lang()];
   const tools=tables?.officerHubWords||officerHubWords[lang()];
   return [[words[0]+' · '+words[10],21],[words[0],1155],[extras[0],525],[tools[5],1260],[words[14],378],[extras[2],3150],[gear[0],1600],[m.expertise,1600]];
 }
 function goals(section){
   const m=copy(),block=el('details',null,'au-wrap');
   block.append(el('summary',m.goals));
   goalRows().forEach(([label,value],i)=>{
     if(i===1)block.append(el('h3',m.total));
     line(block,label,fmt(value)).dataset.searchTarget='goal'+i;
   });
   section.append(block);
 }
 function mount(root){
   function render(){
     const m=copy();
     const eq=globalThis.aozPreviewTables?.officerEquipmentWords||officerEquipmentWords[lang()]||officerEquipmentWords.en;
     const names={50397244:eq[50],50462871:eq[45],50397254:eq[21],50397255:eq[22]};
     const page=el('section',null,'au-wrap');
     page.dir=locale()==='ar'?'rtl':'ltr';
     page.append(el('h2',m.decor));
     const hero=card(m.scales,'scales1'),bar=el('div',null,'au-bar'),stats=el('div');
     hero.dataset.searchTarget='scales';
     stats.setAttribute('aria-live','polite');
     function select(i){
       const [lv,val,w,h,eff]=data.levels[i];
       hero.querySelector('img').replaceWith(image('scales'+lv));
       Array.from(bar.children).forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
       stats.replaceChildren();
       line(stats,m.level+' '+lv,w+' × '+h);
       line(stats,m.contribution,fmt(val));
       for(let j=0;j<eff.length;j+=2){
         const id=eff[j],v=eff[j+1];
         line(stats,names[id],'+'+officerEffectText(id,v));
       }
     }
     data.levels.forEach(([lv],i)=>{
       const b=action(String(lv),()=>select(i));
       b.setAttribute('aria-label',m.level+' '+lv);bar.append(b);
     });
     const policy=el('details');
     policy.append(el('summary',m.leader),el('p',m.placement),el('p',m.membership));
     hero.append(bar,stats,el('p',m.rules),policy);select(0);
     const donations=card(m.contribution);
     data.donations.forEach(([points,honor,times],i)=>{
       const item=el('div',null,'au-donate');
       line(item,[m.free,m.origin,m.starlight][i],times===9999?'':'× '+fmt(times));
       item.append(el('small',m.contribution+' +'+points+' · '+m.honor+' +'+honor));
       item.dataset.searchTarget=['free','origin','starlight'][i];donations.append(item);
     });
     donations.append(el('p',m.server),el('bdi','00:00 · 06:00 · 12:00 · 18:00'));
     donations.append(el('p',m.reset));
     const temp=card(m.decor);
     for(const [name,days,bonus] of [[m.sumer,15,5],[m.night,7,8]]){
       line(temp,name,m.days+' · '+fmt(days)).dataset.searchTarget=name===m.sumer?'sumer':'night';
       temp.append(el('small',eq[21]+' +'+bonus+'% · '+eq[22]+' +'+bonus+'%'));
     }
     const daily=card(m.daily);
     daily.dataset.searchTarget='daily';
     line(daily,m.points,'80 · 210 · 270');
     line(daily,m.origin,'+1');
     daily.append(el('p',m.level+' · 0 / 9 / 14 / 19 / 27'));
     donations.append(el('p',[m.mobilize,m.group,m.hunt].join(' · ')));
     page.append(hero,donations,temp,daily);
     root.replaceChildren(page);
   }
   render();return {render};
 }
 function news(open){
   const splash=document.getElementById("aozSplash");
   if(splash&&!splash.hidden){
     const wait=new MutationObserver(()=>{if(splash.hidden){wait.disconnect();news(open)}});
     wait.observe(splash,{attributes:true,attributeFilter:["hidden"]});return;
   }
   const key='aozHub.whatsNew.1.3.888';
   const start=window.Telegram?.WebApp?.initDataUnsafe?.start_param||new URLSearchParams(location.search).get('tgWebAppStartParam');
   const hash=new URLSearchParams(location.hash.slice(1));
   const anchored=location.hash&&!Array.from(hash.keys()).some(k=>k.startsWith('tgWebApp'));
   if(hubActive!=='home'||document.querySelector('dialog[open]')||anchored||start||hash.get('tgWebAppStartParam'))return;
   try{if(localStorage.getItem(key))return}catch{return}
   const m=copy(), dialog=el('dialog',null,'au-news');
   dialog.dir=locale()==='ar'?'rtl':'ltr';
   const title=el('h2',m.news);title.id='au-title';
   dialog.setAttribute('aria-labelledby',title.id);
   const dismiss=()=>dialog.close();
   const gifts=el('details',null,'au-rewards');
   gifts.append(el('summary',m.rewards));
   for(const row of rewardRows(m))line(gifts,...row);
   dialog.append(title,action(m.vera+' · '+m.strike,()=>{dismiss();open('officer',{adapter:true,id:218103856})},'vera'),
     action(m.decor+' · '+m.scales,()=>{dismiss();open('allianceDecor')},'scales5'),
     gifts,action(m.close,dismiss));
   dialog.addEventListener('close',()=>dialog.remove(),{once:true});
   document.body.append(dialog);dialog.showModal();
   try{localStorage.setItem(key,'1')}catch{dismiss()}
 }
 const searchTerms={
   'ru':["Флаг альянса", "Чёрная земля", "Наборы", "Активация"],
   'en':["Alliance Flag", "Black Earth", "Packs", "Activate"],
   'es':["Bandera de la alianza", "Tierra Negra", "Paquetes", "Activar"],
   'vi':["Cờ liên minh", "Đất Đen", "Gói", "Kích hoạt"],
   'ar':["علم التحالف", "الأرض السوداء", "الحزم", "تفعيل"],
   'zh':["聯盟旗幟", "黑土地", "禮包", "啟用"],
   'zh-hans':["联盟旗帜", "黑土地", "礼包", "激活"],
   'hr':["Zastava saveza", "Crna zemlja", "Paketi", "Aktiviraj"],
   'it':["Bandiera dell’alleanza", "Terra Nera", "Pacchetti", "Attiva"],
   'pt':["Bandeira da aliança", "Terra Negra", "Pacotes", "Ativar"],
   'de':["Allianzflagge", "Schwarze Erde", "Pakete", "Aktivieren"],
   'nl':["Alliantievlag", "Zwarte Aarde", "Pakketten", "Activeren"],
   'fr':["Drapeau de l’alliance", "Terre noire", "Packs", "Activer"],
   'ja':["同盟旗", "黒土", "パック", "有効化"],
   'ko':["연맹 깃발", "검은 땅", "패키지", "활성화"],
   'th':["ธงพันธมิตร", "แดนดินดำ", "แพ็ก", "เปิดใช้งาน"],
   'tr':["İttifak Bayrağı", "Kara Toprak", "Paketler", "Etkinleştir"],
   'pl':["Flaga sojuszu", "Czarna Ziemia", "Pakiety", "Aktywuj"],
   'ms':["Bendera Sekutu", "tanah hitam", "Pek", "Aktifkan"],
   'id':["Bendera Aliansi", "Tanah Hitam", "Paket", "Aktifkan"],
   'ka':["ალიანსის დროშა", "შავი მიწა", "ნაკრებები", "გააქტიურება"]
 };
 function rewardRows(m){
   return [[m.daily+' · '+m.origin,'+1'],[m.gold,'5 × 100 · 6 × 200 · 5 × 500'],[m.stone,'× 10 · × 20']];
 }
 function searchEntries(norm){
   const m=copy(),rows=[],[flag,earth,packs,activate]=searchTerms[locale()];
   const add=(k,title,updateTarget,...aliases)=>rows.push({k,title,extra:aliases.join(' '),option:{updateTarget}});
   const officer=(...args)=>add('officer',...args);
   for(const key of ['starveil','nightstar']){
     officer(m.vera+' · '+m[key],key,m.avatars,activate,'Vera',HubUpdateCopy.messages.en[key],'Avatar','Активация');
   }
   officer(m.choose,'choose',m.avatars,m.vera,'Vera Nightstar Avatar Choice','Аватары Веры Выбор аватара Веры');
   officer(m.fragment,'fragment',m.chest,'Vera Fragment Officer Fragment Chest Осколок Веры');
   const goals=goalRows();
   officer(m.goals,'goal0','Officer goals Цели офицеров');
   const aliases=['Orange Officers Оранжевые офицеры','Total Officer Level Сумма уровней офицеров','Total Stars Сумма звёзд','Total Skill Level Уровни навыков','Total Breakthrough Skill Level Уровни прорыва','Total Attribute Level Уровни дополнительных характеристик','Total Equipment Level Уровни оборудования','Equipment Expertise Мастерство оборудования'];
   goals.forEach(([title,value],i)=>officer((i?m.total+' · ':'')+title,'goal'+i,m.goals,value,aliases[i]));
   for(const key of ['scales','origin','starlight','sumer','night']){
     add('allianceDecor',m[key],key,m.decor,HubUpdateCopy.messages.en[key],HubUpdateCopy.messages.ru[key],
       key==='origin'||key==='starlight'?'Prisms Призмы':'');
   }
   add('allianceDecor',m.daily,'daily',m.rewards,m.origin,'Daily rewards Ежедневные награды 80 210 270');
   add('allianceBuildings',flag+' · '+earth,'flag',m.flagRule,'Alliance Flag Alliance Flags Black Earth Флаг альянса Флаги альянса Чёрная земля');
   const reference={title:m.rewards,source:packs,detail:'',owners:rewardRows(m).map(row=>row.join(' · '))};
   for(const [title,extra] of [[m.rewards,'Rewards Награды'],[packs,'Packs Наборы'],[m.gold,packs+' Gold Pack Набор золота 100 200 500'],[m.stone,packs+' Mutagen Source Stone 10 20']]){
     const amounts=title===m.gold?[100,200,500]:title===m.stone?[10,20]:[];
     rows.push({k:'updateNews',title,extra,exact:amounts.map(n=>norm(title+' '+n)),option:{reference}});
   }
   const exact={
     starveil:[m.starveil,'Vera Starveil (Avatar)'],nightstar:[m.nightstar,'Vera Nightstar (Avatar)'],
     flag:[flag,earth,'Flags','Флаги'],goal7:[m.expertise]
   };
   for(const row of rows)row.exact??=exact[row.option.updateTarget]?.map(norm);
   return rows;
 }
 function reveal(root,key){
   if(key.startsWith('goal'))root.aozOpenGoals();
   else if(['starveil','nightstar','choose','fragment'].includes(key))root.aozSearchOpen(218103856);
   else if(key==='flag')root.querySelector('.aoz-alliance-cards [data-focus="flag"]')?.click();
   const target=root.querySelector(key==='flag'?'.aoz-flag-rule':'[data-search-target="'+key+'"]');
   if(!target)return;
   const details=target.closest('details');
   if(details)details.open=true;
   target.dataset.searchTarget=key;
   target.tabIndex=-1;
   target.focus({preventScroll:true});
   target.scrollIntoView({block:'center'});
 }
 return {copy,mount,avatars,goals,news,searchEntries,reveal};
})();
