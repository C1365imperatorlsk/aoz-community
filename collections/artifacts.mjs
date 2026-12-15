import {renderSetBonuses} from './artifact-set-bonuses.mjs?v=4';
import {loadGlobal,localize} from './artifact-global.mjs?v=2';
import {renderPlanner} from './artifact-set-planner.mjs?v=2';
import {renderExploration,uiText} from './artifact-exploration.mjs?v=1';
import {plan,formatStage} from './artifacts-core.mjs';
import {words,ruEffects,loadZhHans} from './artifacts-locales.mjs?v=ka-1';
const pack=await Promise.all(['artifacts.json','artifact-progression.json'].map(async p=>{const r=await fetch('./'+p);if(!r.ok)throw Error(p);return r.json()}));
const [{artifacts,sets},progress]=pack, panel=document.querySelector('#art-panel'),nav=document.querySelector('nav'),lookup=new Map(artifacts.map(x=>[x.id,x]));
const query=new URL(location.href).searchParams;
const packLang=location.pathname.match(/artifacts\.(de|nl|fr|ja|ko|th|tr|pl|ms|id)\.html$/)?.[1];
let lang=packLang||HubLocales.normalize(query.get('lang')||navigator.language)||'en';
const zhHans=lang==='zh-hans';
let locale;
if(zhHans)locale=await loadZhHans(artifacts,sets,progress.effects);
else if(['de','nl','fr','ja','ko','th','tr','pl','ms','id'].includes(lang)){
 const response=await fetch('./pack.'+lang+'.json');
 if(!response.ok)throw Error('Artifact locale');
 locale=await response.json();
}
if(!locale&&!words[lang])lang='en';
const t=locale?.ui??words[lang],nf=new Intl.NumberFormat(lang,{maximumFractionDigits:1});
const upgradeLabel={
 ru:'Прокачка',en:'Upgrade',es:'Mejorar',vi:'Nâng sao',ar:'ترقية',zh:'提升星級','zh-hans':'提升星级',hr:'Nadogradi',
 it:'Migliora',pt:'Melhorar',ka:'გაძლიერება',de:'Ausbauen',fr:'Améliorer',id:'Tingkatkan',ja:'星ランク強化',
 ko:'별 등급 강화',ms:'Naik taraf',nl:'Verbeteren',pl:'Ulepsz',th:'เพิ่มดาว',tr:'Yükselt'
};
const edition=['v1','v3','china'].includes(query.get('game')?.toLowerCase())?'china':'global';
let extra,copy;
const ui=uiText(lang);
let exploration={open:false,done:'',stock:'0'};
if(edition==='global'){
 try{extra=await loadGlobal()}catch{}
}
if(extra){
 copy=localize(extra,lang);
 for(const item of copy.items){artifacts.push(item);lookup.set(item.id,item)}
 sets.push(copy.set);
 Object.assign(progress.rows,extra.rows);
 progress.sets[copy.set.id]=extra.tiers;
}
const editionBar=el('div',null,'art-edition');
for(const [game,label] of [['global','Global'],['china','China V1/V3']]){
 const button=el('button',label);button.type='button';button.dataset.game=game;
 button.setAttribute('aria-pressed',String(edition===game));
 button.onclick=()=>{
  if(game===edition)return;
  if(window.parent!==window){
   try{if(window.parent.aozSelectArtifactEdition?.(game))return}catch{}
  }
  const url=new URL(location.href);url.searchParams.set('game',game);location.replace(url);
 };
 editionBar.append(button);
}
document.querySelector('header').append(editionBar);
if(edition==='global'&&!extra){
 const retry={
  ru:'Не удалось загрузить новые артефакты. Повторить',en:'New artifacts could not be loaded. Retry',
  es:'No se pudieron cargar los nuevos artefactos. Reintentar',vi:'Không tải được cổ vật mới. Thử lại',
  ar:'تعذّر تحميل القطع الأثرية الجديدة. أعد المحاولة',zh:'無法載入新神器。重試','zh-hans':'无法加载新神器。重试',
  hr:'Novi artefakti nisu učitani. Pokušaj ponovno',it:'Impossibile caricare i nuovi artefatti. Riprova',
  pt:'Não foi possível carregar os novos artefatos. Tentar novamente',de:'Neue Artefakte nicht geladen. Erneut versuchen',
  nl:'Nieuwe artefacten konden niet worden geladen. Opnieuw proberen',fr:'Chargement des nouveaux artefacts impossible. Réessayer',
  ja:'新しい神器を読み込めませんでした。再試行',ko:'새 유물을 불러올 수 없습니다. 다시 시도',
  th:'โหลดสิ่งประดิษฐ์ใหม่ไม่ได้ ลองอีกครั้ง',tr:'Yeni eserler yüklenemedi. Tekrar dene',
  pl:'Nie udało się wczytać nowych artefaktów. Ponów próbę',ms:'Artifak baharu gagal dimuatkan. Cuba lagi',
  id:'Artefak baru gagal dimuat. Coba lagi',ka:'ახალი არტეფაქტები ვერ ჩაიტვირთა. სცადეთ ხელახლა'
 };
 const button=el('button',retry[lang],'art-retry');
 button.type='button';button.onclick=()=>location.reload();editionBar.after(button);
}
document.documentElement.lang=typeof HubLocales==='undefined'?lang:HubLocales.languageTag(lang);document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.title=t.title+' · AOZ Hub';document.querySelector('h1').textContent=t.title;document.querySelector('header p').textContent=t.sub;
const tabNames={5:t.legendary,4:t.epic,3:t.rare}, title=a=>a.label??locale?.artifactNames[a.id]??locale?.setNames[a.id]??((lang==='ru'&&a.ru)||a.name);
const stageLabel=(rows,i)=>zhHans?formatStage(rows,i).replace('★',' 星'):formatStage(rows,i);
const normalizeSearch=s=>s.normalize('NFKC').toLocaleLowerCase(lang).replaceAll('ё','е');
let view='all', search='', filter='', selected=570425388, from=-1,to=1,hold='';
let stars=copy?.set.items.map(()=>0),openSets=[];
const directId=Number(query.get('artifact')),directSet=Number(query.get('set'));
if(lookup.has(directId)){selected=directId;view='upgrade'}
else if(sets.some(s=>s.id===directSet)){view='sets';openSets=[directSet]}
try {
 const snapshot=window.parent.aozLocaleStateFor?.('artifacts');
 if(snapshot&&['all','sets','upgrade'].includes(snapshot.view)&&lookup.has(snapshot.selected)){
  ({view,search,filter,selected,from,to,hold}=snapshot);
  if(copy&&snapshot.stars?.length===stars.length)stars=[...snapshot.stars];
  openSets=snapshot.openSets??[];
  if(copy&&snapshot.exploration)exploration={...snapshot.exploration};
  if(!copy&&filter==='recent')filter='';
 }
} catch {}
window.aozLocaleSnapshot=()=>({view,search,filter,selected,from,to,hold,edition,stars,exploration,
 openSets:[...panel.querySelectorAll('.artset[open]')].map(x=>Number(x.dataset.set))});

function el(t,v,c){const n=document.createElement(t);if(v!==null&&v!==undefined)n.textContent=v;if(c)n.className=c;return n}
function resetPlan(id){selected=id;from=-1;to=1;hold=''}
function originalName(item,box){
 if(!item.label||item.label===item.name)return;
 const name=el('bdi',item.name,'art-original');name.lang='en';box.append(name);
}
function setLink(){
 const link=el('button',null,'art-set-link');link.type='button';
 const name=el('span');
 const range=nf.format(copy.set.stars[0])+' ★ → '+nf.format(copy.set.stars.at(-1))+' ★';
 const meta=el('small',t.sets+' · ');meta.append(el('bdi',range));
 name.append(meta,el('strong',copy.set.label));
 originalName(copy.set,name);
 const arrow=el('span',lang==='ar'?'‹':'›');arrow.ariaHidden='true';
 link.append(name,arrow);
 link.onclick=()=>{
  openSets=[copy.set.id];view='sets';render();
  const summary=panel.querySelector('.artset[open] summary');
  summary.focus({preventScroll:true});summary.scrollIntoView({block:'start'});
 };
 return link;
}
function artwork(item,mode){
 const className={picker:'art-picker-thumb',set:'set-icon',card:''}[mode];
 if(!item.image)return el('span',ui.unavailable,'art-unavailable');
 const img=el('img',null,className);
 img.alt='';img.src='./art/'+item.image;
 if(!extra?.rows[item.id])img.loading='lazy';
 else img.classList.add('art-icon');
 if(mode==='card'&&item.imageStyle==='scene')img.className='artifact-scene';
 return img;
}
function card(a,clickable=true){
 const box=el(clickable?'button':'div',null,'artifact-card');box.dataset.item=a.id;if(clickable){box.type='button';box.onclick=()=>{resetPlan(a.id);view='upgrade';render();panel.querySelector('.art-picker-trigger')?.focus()}}
 box.append(artwork(a,'card'));
 if(extra?.rows[a.id])box.dataset.rarity=a.quality;
 box.append(el('strong',title(a)));originalName(a,box);
 box.append(el('small',t.stars+' '+nf.format(a.maxStars)+(zhHans?' 星':' ★')));return box;
}
function effectRows(raw){
 const dl=el('dl',null,'art-effects');
 for(const [id,value] of raw){
  const [name,unit]=progress.effects[id]??['—','unknown'];
  if(unit==='unknown'){dl.append(el('dt',locale?.effectNames[id]??name),el('dd',t.blocked));continue}
  const display=unit==='ratio'?nf.format(value/10)+'%':nf.format(value);
  const label=extra?.rows[selected]?extra.effectNames[id][lang]:locale?.effectNames[id]??((lang==='ru'&&ruEffects[id])||name);
  dl.append(el('dt',label),el('dd','+'+display));
 }
 return dl;
}
function options(list,val,fn,caption){
 const label=el('label',caption),sel=el('select');
 for(const [id,txt] of list){const o=el('option',txt);o.value=id;sel.append(o)}
 sel.value=val;sel.onchange=()=>fn(Number(sel.value));label.append(sel);return label;
}
// Inline chooser avoids the native Android picker. Keep it in document flow
// so it remains reachable inside the Telegram catalog iframe at any scroll offset.
function artifactPicker(a){
 const scope=el('div',null,'art-picker'),caption=el('div',t.choose,'art-picker-caption');
 const trigger=el('button',null,'art-picker-trigger'),body=el('div',null,'art-picker-body');
 const searchBox=el('input'),results=el('div',null,'art-picker-results'),count=el('p',null,'art-picker-count');
 const order=new Intl.Collator(lang,{sensitivity:'base',numeric:true});
 function option(button,item,tail){
  const text=row(item);
  if(item.image)button.append(artwork(item,'picker'));
  else{
   button.classList.add('art-picker-text');
   text.append(el('small',ui.unavailable,'art-missing'));
  }
  button.append(text,tail);
 }
 function row(item){
  const info=el('span',null,'art-picker-info');
  info.append(el('strong',title(item)));originalName(item,info);
  info.append(el('small',tabNames[item.quality]+' · '+t.stars+' '+nf.format(item.maxStars)+(zhHans?' 星':' ★'),'art-picker-meta'));
  return info;
 }
 scope.dataset.artPicker='true';
 caption.id='art-picker-label';body.id='art-picker-results';body.hidden=true;
 trigger.type='button';trigger.setAttribute('aria-expanded','false');
 trigger.setAttribute('aria-controls',body.id);trigger.setAttribute('aria-label',t.choose+': '+title(a));
 const caret=el('span','⌄','art-picker-caret');caret.ariaHidden='true';
 option(trigger,a,caret);
 searchBox.type='search';searchBox.autocomplete='off';searchBox.enterKeyHint='search';searchBox.placeholder=t.search;searchBox.setAttribute('aria-label',t.search);
 count.setAttribute('role','status');
 results.setAttribute('role','group');results.setAttribute('aria-labelledby',caption.id);
 body.append(searchBox,count,results);scope.append(caption,trigger,body);
 const sort=(x,y)=>Number(y.id===a.id)-Number(x.id===a.id)||y.quality-x.quality||order.compare(title(x),title(y));
 function paint(){
  const tokens=normalizeSearch(searchBox.value).trim().split(/\s+/).filter(Boolean);
  const filtered=artifacts.filter(item=>tokens.every(q=>normalizeSearch(item.name+' '+title(item)).includes(q))).sort(sort);
  count.textContent=filtered.length?nf.format(filtered.length)+' / '+nf.format(artifacts.length):t.noResults;
  const controls=filtered.map(item=>{
   const btn=el('button',null,'art-picker-option');btn.type='button';btn.dataset.artifact=String(item.id);
   if(item.id===a.id)btn.setAttribute('aria-current','true');
   const mark=el('span',item.id===a.id?'✓':'','art-picker-mark');mark.ariaHidden='true';
   option(btn,item,mark);
   btn.onclick=()=>{if(item.id===a.id){close();return}resetPlan(item.id);render();panel.querySelector('.art-picker-trigger')?.focus({preventScroll:true})};
   return btn;
  });
  results.replaceChildren(...controls);results.scrollTop=0;
 }
 function close(){
  body.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.focus({preventScroll:true});
 }
 trigger.onclick=()=>{if(!body.hidden){close();return}searchBox.value='';paint();body.hidden=false;trigger.setAttribute('aria-expanded','true')};
 searchBox.addEventListener('input',paint);
 searchBox.addEventListener('keydown',ev=>{if((ev.key==='ArrowDown'||ev.key==='Enter')&&results.firstElementChild){ev.preventDefault();results.firstElementChild.focus()}});
 scope.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&!body.hidden){ev.preventDefault();ev.stopPropagation();close()}});
 return scope;
}
function render(){
 panel.replaceChildren();
 for(const b of nav.querySelectorAll('button')){b.textContent=b.dataset.mode==='upgrade'?upgradeLabel[lang]:t[b.dataset.mode];b.setAttribute('aria-pressed',String(b.dataset.mode===view));}
 if(view==='sets'){
  const stack=el('div',null,'stack');panel.append(stack);
  for(const s of sets){
   const box=el('details',null,'artset'),grid=el('div',null,'artifact-grid');
   for(const id of s.items)grid.append(card(lookup.get(id)));
   box.append(el('summary',title(s)+' · '+s.items.length));
   box.dataset.set=s.id;
   box.open=openSets.includes(s.id);
   box.ontoggle=()=>{openSets=[...panel.querySelectorAll('.artset[open]')].map(x=>Number(x.dataset.set))};
   const custom=s.id===copy?.set.id,starMark=zhHans?'星':'★';
   const bonuses=renderSetBonuses(s.id,progress.sets[s.id]??[],{el,lang,nf,starMark,customGroups:custom?copy.groups:null});
   if(custom)box.append(renderPlanner(s,bonuses,{el,nf,t,copy,title,lookup,stars,starMark,artwork,ui,tiers:extra.tiers}));
   if(bonuses)box.append(bonuses);
   box.append(grid);
   stack.append(box)
  }
  return;
 }
 if(view==='upgrade'){
  const a=lookup.get(selected),rows=progress.rows[a.id],form=el('div',null,'art-plan'),pair=el('div',null,'art-plan-pair'),result=el('div',null,'detail art-result');
  const stages=rows.map((_,i)=>[i,stageLabel(rows,i)]),holdLabel=el('label',t.held),holdInput=el('input');
  holdInput.type='number';holdInput.min=0;holdInput.step=1;holdInput.inputMode='numeric';holdInput.value=hold;holdInput.dataset.input='inventory';holdLabel.append(holdInput);
  form.append(artifactPicker(a),pair);
  pair.append(options([[-1,t.unowned],...stages],from,i=>{from=i;to=Math.max(i,to);render()},t.from),options(stages.filter(([i])=>i>=from),to,i=>{to=i;render()},t.target));
  function paint(){
   result.replaceChildren();const decoded=hold===''?0:Number(hold);
   if(!Number.isSafeInteger(decoded)||decoded<0){holdInput.setAttribute('aria-invalid','true');return}
   holdInput.removeAttribute('aria-invalid');const p=plan(rows,from,to,decoded),dl=el('dl');
   for(const [label,value] of [[t.total,p.total],[t.missing,p.left],...(p.unlock?[[t.opened,p.unlock]]:[]),[t.power,p.gain]])dl.append(el('dt',label),el('dd',nf.format(value)));
   result.append(dl,el('h3',t.buffs,'stats'),effectRows(rows[to][4]));
   if(p.steps.length){const details=el('details'),list=el('ol');
    p.steps.forEach((s,i)=>list.append(el('li',stageLabel(rows,from+1+i)+' · '+nf.format(s[2]))));
    details.append(el('summary',t.progress),list);result.append(details)
   }
  }
  holdInput.oninput=()=>{hold=holdInput.value;paint()};form.append(holdLabel,result);panel.append(form);paint();return;
 }
 const tools=el('div',null,'tools'),input=el('input'),sel=el('select'),groups=el('div',null,'stack');input.type='search';input.value=search;input.placeholder=t.search;input.setAttribute('aria-label',t.search);sel.setAttribute('aria-label',t.every);
 const versions=copy?[['recent','1.3.884 · '+nf.format(copy.items.length)]]:[];
 if(copy)panel.append(renderExploration({ui,nf,el,state:exploration}));
 for(const [k,v] of [['',t.every],...versions,...Object.entries(tabNames).reverse()]){const o=el('option',v);o.value=k;sel.append(o)}sel.value=filter;
 function paint(){
  const q=(zhHans?normalizeSearch(search):search.toLocaleLowerCase(lang)).trim();groups.replaceChildren();
  if(copy&&(!filter||filter==='5')&&(!q||normalizeSearch(copy.set.name+' '+copy.set.label).includes(normalizeSearch(q)))){
   groups.append(setLink());
  }
  for(const quality of [5,4,3]){
   if(filter&&filter!=='recent'&&quality!==+filter)continue;
   const list=artifacts.filter(a=>a.quality===quality&&(filter!=='recent'||extra?.rows[a.id])&&(!q||(zhHans?normalizeSearch(a.name+' '+title(a)):(a.name+' '+title(a)).toLocaleLowerCase(lang)).includes(q)));
   if(!list.length)continue;
   const section=el('section',null,'artifact-section'),grid=el('div',null,'artifact-grid');section.dataset.quality=quality;
   section.append(el('h2',tabNames[quality]+' · '+list.length),grid);for(const a of list)grid.append(card(a));groups.append(section)
  }
  if(!groups.childElementCount)groups.append(el('p',t.noResults,'note'))
 }
 input.oninput=()=>{search=input.value;paint()};sel.onchange=()=>{filter=sel.value;paint()};tools.append(input,sel);panel.append(tools,groups);paint();
}
for(const b of nav.querySelectorAll('button'))b.onclick=()=>{view=b.dataset.mode;render()};
render();
if(directSet)panel.querySelector('.artset[open]')?.scrollIntoView({block:'start'});
