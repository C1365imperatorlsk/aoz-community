import {renderSetBonuses} from './artifact-set-bonuses.mjs?v=4';
import {loadGlobal,localize,winterNotice} from './artifact-global.mjs?v=3070.1';
import {renderPlanner} from './artifact-set-planner.mjs?v=3070.2';
import {renderExploration,uiText} from './artifact-exploration.mjs?v=1';
import {plan,formatStage} from './artifacts-core.mjs';
import {words,ruEffects,loadZhHans} from './artifacts-locales.mjs?v=ka-1';
import {mobileText,itemEffects} from './artifact-labels.mjs?v=3070.2';
import {icon,mountBar,offset,scrollToY,reveal,exit,normalize,matches,rank} from './artifact-mobile.mjs?v=3070.2';
const panel=document.querySelector('#art-panel'),nav=document.querySelector('nav');
let bar=document.querySelector('.art-bar');
// A WebView may retain the previous document while refetching just its module.
if(!bar){
 const sheet=document.createElement('link');
 sheet.rel='stylesheet';sheet.href='./artifact-mobile.css?v=3070.2';
 document.head.append(sheet);
 const header=document.querySelector('.art-header > header');
 header.replaceChildren(header.querySelector('h1'));
 bar=document.createElement('div');bar.className='art-bar';
 panel.before(bar);bar.append(header,nav);
}
const query=new URL(location.href).searchParams;
const packLang=location.pathname.match(/artifacts\.(de|nl|fr|ja|ko|th|tr|pl|ms|id)\.html$/)?.[1];
let lang=packLang||HubLocales.normalize(query.get('lang')||navigator.language)||'en';
const mobile=mobileText(lang);
document.documentElement.dir=lang==='ar'?'rtl':'ltr';
async function json(path){
 const response=await fetch('./'+path);
 if(!response.ok)throw Error(path);
 return response.json();
}
async function init(){
const [{artifacts,sets},progress]=await Promise.all(['artifacts.json?v=catalog-2','artifact-progression.json'].map(json));
const lookup=new Map(artifacts.map(x=>[x.id,x]));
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
const ui=uiText(lang);
let exploration={open:false,done:'',stock:'0'};
const extra=await loadGlobal().catch(()=>null);
const copy=extra?localize(extra,lang):null;
if(extra){
 for(const item of copy.items){artifacts.push(item);lookup.set(item.id,item)}
 sets.push(...copy.sets);
 Object.assign(progress.rows,extra.rows);
 for(const set of copy.sets)progress.sets[set.id]=set.tiers;
}else{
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
 button.type='button';button.onclick=()=>location.reload();bar.after(button);
}
document.documentElement.lang=typeof HubLocales==='undefined'?lang:HubLocales.languageTag(lang);document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.title=t.title+' · AOZ Hub';document.querySelector('h1').textContent=t.title;
const tabNames={5:t.legendary,4:t.epic,3:t.rare}, title=a=>a.label??locale?.artifactNames[a.id]??locale?.setNames[a.id]??((lang==='ru'&&a.ru)||a.name);
const stageLabel=(rows,i)=>zhHans?formatStage(rows,i).replace('★',' 星'):formatStage(rows,i);
const normalizeSearch=s=>normalize(s,lang);
function effectName(id,itemId){
 if(extra?.rows[itemId]&&extra.effectNames[id]?.[lang])return extra.effectNames[id][lang];
 return locale?.effectNames[id]??(lang==='ru'&&ruEffects[id]||itemEffects[id]?.[lang]||progress.effects[id]?.[0]||'');
}
const index=new Map(artifacts.map(a=>{
 const ids=new Set(progress.rows[a.id].flatMap(row=>row[4].map(([id])=>id)));
 return [a.id,normalizeSearch([a.name,title(a),...[...ids].map(id=>effectName(id,a.id))].join(' '))];
}));
let view='all', search='', filter='', selected=570425388, from=-1,to=1,hold='';
const stars={},plans=new Map(),positions={};
let iconsFirst=true,origin='all',lastCard=0;
const header=bar.querySelector('header');
const back=el('button',null,'art-back'),scout=el('button',null,'art-scout');
back.type=scout.type='button';back.ariaLabel=mobile.back;back.append(icon('left'));
header.prepend(back);
if(extra){
 scout.setAttribute('aria-label',ui.title);scout.append(icon('scout'),mobile.scout);
 header.append(scout);
}
const tools=el('div',null,'tools');
bar.append(tools);
const status=el('span',null,'art-status');status.setAttribute('role','status');panel.after(status);

for(const set of copy?.sets??[])stars[set.id]=set.items.map(()=>set.stars[0]===0?null:0);
let openSets=[];
const directId=Number(query.get('artifact')),directSet=Number(query.get('set'));
if(lookup.has(directId)){selected=directId;view='upgrade'}
else if(sets.some(s=>s.id===directSet)){view='sets';openSets=[directSet]}
try {
 const snapshot=window.parent.aozLocaleStateFor?.('artifacts');
 if(snapshot&&['all','sets','upgrade',...(extra?['scout']:[])].includes(snapshot.view)&&lookup.has(snapshot.selected)){
  ({view,search,filter,selected,from,to,hold}=snapshot);
  for(const set of copy?.sets??[]){
   const saved=Array.isArray(snapshot.stars)&&set.id===101711880?snapshot.stars:snapshot.stars?.[set.id];
   if(Array.isArray(saved)&&saved.length===set.items.length)stars[set.id]=saved.slice();
  }
  openSets=snapshot.openSets??[];
  iconsFirst=snapshot.iconsFirst!==false;
  if(snapshot.origin==='sets')origin='sets';
  for(const [id,plan] of snapshot.plans||[])if(lookup.has(id))plans.set(id,plan);
  Object.assign(positions,snapshot.positions);
  if(copy&&snapshot.exploration)exploration={...snapshot.exploration};
  if(!Object.hasOwn(tabNames,filter))filter='';
 }
} catch {}
window.aozLocaleSnapshot=()=>({view,search,filter,selected,from,to,hold,stars,exploration,
 iconsFirst,origin,plans:[...plans],positions:{...positions,[view]:offset()},
 openSets:view==='sets'?currentSets():openSets});

function el(t,v,c){const n=document.createElement(t);if(v!==null&&v!==undefined)n.textContent=v;if(c)n.className=c;return n}
function selectItem(id){
 if(selected===id)return;
 plans.set(selected,{from,to,hold});
 selected=id;
 ({from,to,hold}=plans.get(id)??{from:-1,to:1,hold:''});
}
function currentSets(){
 return [...panel.querySelectorAll('.artset[open]')].map(x=>Number(x.dataset.set));
}
function menu(){
 return document.querySelector('.art-filter[aria-expanded=true],.art-picker-trigger[aria-expanded=true]');
}
function show(next,id){
 if(view==='sets')openSets=currentSets();
 positions[view]=offset();
 if(next==='upgrade'){
  if(view==='sets'||view==='all')origin=view;
  if(id)selectItem(id);
 }
 if(next==='sets'&&id)openSets=[id];
 view=next;
 render();
 const target=view==='sets'&&id?panel.querySelector('.artset[open] summary'):null;
 if(target){target.focus({preventScroll:true});reveal(target)}
 else{
  const y=view==='all'||view==='sets'?positions[view]||0:0;
  const active=panel.querySelector('[data-item="'+lastCard+'"]')||nav.querySelector('[aria-pressed=true]');
  active?.focus({preventScroll:true});
  // Resize the frame first so a long catalogue can scroll past the old detail height.
  scrollToY(y);
 }
}
function goBack(){
 const popup=menu();
 if(popup){popup.click();return}
 if(view==='upgrade'){show(origin);return}
 if(view==='sets'&&currentSets().length){
  panel.querySelectorAll('.artset[open]').forEach(x=>x.open=false);openSets=[];scrollToY(0);return;
 }
 if(view!=='all'){show('all');return}
 if(search||filter){search=filter='';render();scrollToY(0);return}
 exit();
}
back.onclick=goBack;
scout.onclick=()=>show(view==='scout'?'all':'scout');
window.aozArtifactCanBack=()=>view!=='all'||!!(menu()||search||filter);
window.aozArtifactBack=goBack;
window.aozArtifactOpen=(id,type)=>{
 if(type==='item'&&lookup.has(id))show('upgrade',id);
 else if(type==='set'&&sets.some(s=>s.id===id))show('sets',id);
 else return false;
 return true;
};
function itemNotes(item,box,showOriginal=true){
 const note=extra&&winterNotice(extra,item.id,lang);
 const translated=item.label&&item.label!==item.name;
 if(!note)return;
 const info=el('span',null,'art-note');
 if(note.translation)info.append(el('span',note.translation,'art-translation'));
 if(showOriginal&&translated){
  const name=el('bdi',item.name,'art-original');name.lang='en';info.append(name);
 }
 info.append(el('span',note.availability,'art-availability'));
 box.append(info);
}
function setLink(set){
 const link=el('button',null,'art-set-link');link.type='button';
 const name=el('span');
 const range=nf.format(set.stars[0])+' ★ → '+nf.format(set.stars.at(-1))+' ★';
 const meta=el('small',t.sets+' · ');meta.append(el('bdi',range));
 name.append(meta,el('strong',title(set)));
 itemNotes(set,name);
 const arrow=el('span',lang==='ar'?'‹':'›');arrow.ariaHidden='true';
 link.append(name,arrow);
 link.onclick=()=>show('sets',set.id);
 return link;
}
function artwork(item,mode){
 const className={picker:'art-picker-thumb',set:'set-icon',card:''}[mode];
 if(!item.image)return el('span',ui.unavailable,'art-unavailable');
 const img=el('img',null,className);
 img.alt='';img.width=img.height=96;img.src='./art/'+item.image+(item.imageStyle==='icon'?'?v=2':'');
 if(mode==='card'||mode==='picker')img.loading='lazy';
 img.classList.add(item.imageStyle==='scene'?'artifact-scene':'art-icon');
 return img;
}
function card(a){
 const box=el('button',null,'artifact-card');box.type='button';box.dataset.item=a.id;box.dataset.rarity=a.quality;
 box.onclick=()=>{lastCard=a.id;show('upgrade',a.id)};
 const visual=el('span',null,a.image?'art-visual':'art-blank'),caption=el('span',null,'art-caption');
 visual.append(artwork(a,'card'));
 caption.append(el('strong',title(a)));itemNotes(a,caption);
 const level=el('small',t.stars+' '+nf.format(a.maxStars));
 level.append(zhHans?' 星':icon('star'),icon('right'));
 caption.append(level);box.append(visual,caption);return box;
}
function effectRows(raw){
 const dl=el('dl',null,'art-effects');
 for(const [id,value] of raw){
  const [name,unit]=progress.effects[id]??['—','unknown'];
  if(unit==='unknown'){dl.append(el('dt',locale?.effectNames[id]??name),el('dd',t.blocked));continue}
  const display=unit==='ratio'?nf.format(value/10)+'%':nf.format(value);
  const label=effectName(id,selected);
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
  info.append(el('strong',title(item)));itemNotes(item,info);
  info.append(el('small',tabNames[item.quality]+' · '+t.stars+' '+nf.format(item.maxStars)+(zhHans?' 星':' ★'),'art-picker-meta'));
  return info;
 }
 scope.dataset.artPicker='true';
 caption.id='art-picker-label';body.id='art-picker-results';body.hidden=true;
 trigger.type='button';trigger.setAttribute('aria-expanded','false');
 trigger.setAttribute('aria-controls',body.id);
 const note=extra&&winterNotice(extra,a.id,lang);
 trigger.setAttribute('aria-label',[t.choose+': '+title(a),note?.translation,note?.availability].filter(Boolean).join('. '));
 const caret=el('span','⌄','art-picker-caret');caret.ariaHidden='true';
 option(trigger,a,caret);
 searchBox.type='search';searchBox.autocomplete='off';searchBox.enterKeyHint='search';searchBox.placeholder=t.search;searchBox.setAttribute('aria-label',t.search);
 count.setAttribute('role','status');
 results.setAttribute('role','group');results.setAttribute('aria-labelledby',caption.id);
 body.append(searchBox,count,results);scope.append(caption,trigger,body);
 const sort=(x,y)=>Number(y.id===a.id)-Number(x.id===a.id)||y.quality-x.quality||order.compare(title(x),title(y));
 function paint(){
  const tokens=normalizeSearch(searchBox.value);
  const filtered=artifacts.filter(item=>matches(index.get(item.id),tokens)).sort(sort);
  count.textContent=filtered.length?nf.format(filtered.length)+' / '+nf.format(artifacts.length):t.noResults;
  const controls=filtered.map(item=>{
   const btn=el('button',null,'art-picker-option');btn.type='button';btn.dataset.artifact=String(item.id);
   if(item.id===a.id)btn.setAttribute('aria-current','true');
   const mark=el('span',item.id===a.id?'✓':'','art-picker-mark');mark.ariaHidden='true';
   option(btn,item,mark);
   btn.onclick=()=>{if(item.id===a.id){close();return}selectItem(item.id);render();panel.querySelector('.art-picker-trigger')?.focus({preventScroll:true})};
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
 panel.replaceChildren();tools.replaceChildren();tools.hidden=view!=='all';status.textContent='';
 scout.setAttribute('aria-pressed',String(view==='scout'));
 for(const b of nav.querySelectorAll('button')){b.textContent=b.dataset.mode==='upgrade'?upgradeLabel[lang]:t[b.dataset.mode];b.setAttribute('aria-pressed',String(b.dataset.mode===view));}
 for(const [mode,n] of [['all',artifacts.length],['sets',sets.length]])nav.querySelector('[data-mode='+mode+']').append(el('span',nf.format(n)));
 if(view==='scout'){
  exploration.open=true;
  const box=renderExploration({ui,nf,el,state:exploration});
  const summary=box.querySelector('summary');
  summary.onclick=e=>{e.preventDefault();goBack()};
  const reset=box.querySelector('button'),run=reset.onclick;
  const cancel=el('button',mobile.cancel);cancel.hidden=true;
  reset.after(cancel);
  cancel.onclick=()=>{reset.textContent=ui.reset;cancel.hidden=true};
  reset.onclick=()=>{
   if(cancel.hidden){reset.textContent=mobile.reset;cancel.hidden=false}
   else{run();cancel.click()}
  };
  panel.append(box);return;
 }
 if(view==='sets'){
  const stack=el('div',null,'stack');panel.append(stack);
  if(copy)stack.append(el('h2',mobile.planners,'art-planners'));
  stack.append(el('h2',mobile.tables,'art-tables'));
  for(const s of sets){
   const box=el('details',null,'artset'),grid=el('div',null,'artifact-grid');
   for(const id of s.items)grid.append(card(lookup.get(id)));
   const summary=el('summary'),label=el('span',title(s));
   if(extra&&winterNotice(extra,s.id,lang))itemNotes(s,label);
   const meta=el('small',nf.format(s.items.length)+' '+mobile.items+' · ');
   meta.append(el('bdi',nf.format(s.stars[0])+'–'+nf.format(s.stars.at(-1))+(zhHans?' 星':' ★')));
   label.append(meta);summary.append(label,icon('right'));
   box.append(summary);
   box.dataset.set=s.id;
   box.open=openSets.includes(s.id);
   box.ontoggle=()=>{
    if(!box.isConnected)return;
    openSets=currentSets();
    if(box.open&&s.groups&&box.matches(':focus-within'))reveal(summary);
   };
   if(s.groups)box.classList.add('with-plan');
   const custom=!!s.groups,starMark=zhHans?'星':'★';
   const bonuses=renderSetBonuses(s.id,progress.sets[s.id]??[],{el,lang,nf,starMark,customGroups:s.groups});
   if(custom)box.append(renderPlanner(s,bonuses,{el,nf,t,copy,title,lookup,stars:stars[s.id],starMark,artwork,ui,itemNotes,mobile}));
   if(bonuses)box.append(bonuses);
   box.append(grid);
   stack.append(box)
  }
  return;
 }
 if(view==='upgrade'){
  const a=lookup.get(selected),rows=progress.rows[a.id],form=el('div',null,'art-plan'),pair=el('div',null,'art-plan-pair'),result=el('div',null,'detail art-result');
  const stages=rows.map((_,i)=>[i,stageLabel(rows,i)]),holdLabel=el('label',t.held),holdInput=el('input');
  result.setAttribute('role','status');holdLabel.className='art-stock';
  const message=el('span',null,'art-error');message.id='art-invalid';message.setAttribute('role','alert');
  holdInput.name='stock';holdInput.autocomplete='off';holdInput.setAttribute('aria-describedby',message.id);
  holdInput.type='number';holdInput.min=0;holdInput.step=1;holdInput.inputMode='numeric';holdInput.value=hold;holdInput.dataset.input='inventory';holdLabel.append(holdInput);
  form.append(artifactPicker(a),pair);
  pair.append(options([[-1,t.unowned],...stages],from,i=>{from=i;to=Math.max(i,to);render()},t.from),options(stages.filter(([i])=>i>=from),to,i=>{to=i;render()},t.target));
  function paint(){
   result.replaceChildren();const decoded=hold===''?0:Number(hold);
   if(holdInput.validity.badInput||!Number.isSafeInteger(decoded)||decoded<0){
    holdInput.setAttribute('aria-invalid','true');message.textContent=mobile.invalid;return;
   }
   message.textContent='';
   holdInput.removeAttribute('aria-invalid');const p=plan(rows,from,to,decoded),dl=el('dl');
   for(const [label,value] of [[t.total,p.total],[t.missing,p.left],...(p.unlock?[[t.opened,p.unlock]]:[]),[t.power,p.gain]])dl.append(el('dt',label),el('dd',nf.format(value)));
   dl.className='art-costs';
   result.append(dl,el('h3',t.buffs,'stats'),effectRows(rows[to][4]));
   if(p.steps.length){const details=el('details'),list=el('ol');
    p.steps.forEach((s,i)=>list.append(el('li',stageLabel(rows,from+1+i)+' · '+nf.format(s[2]))));
    details.append(el('summary',t.progress),list);result.append(details)
   }
  }
  holdInput.oninput=()=>{hold=holdInput.value;paint()};form.append(holdLabel,message,result);panel.append(form);paint();return;
 }
 const input=el('input'),sel=el('select'),groups=el('div',null,'stack'),filters=el('div',null,'art-options');
 const field=el('div',null,'art-search'),clear=el('button'),toggle=el('button',null,'art-filter');
 const order=[mobile.icons,mobile.normal].map(label=>el('button',label,'art-sort'));
 filters.id='rarity-options';filters.hidden=true;
 input.type='search';input.autocomplete='off';input.name='artifact';input.spellcheck=false;
 input.value=search;input.placeholder=mobile.hint;input.setAttribute('aria-label',t.search);input.enterKeyHint='search';
 input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
 clear.ariaLabel=mobile.clear;clear.append(icon('close'));clear.type='button';
 clear.onclick=()=>{input.value='';input.oninput();input.focus({preventScroll:true})};
 toggle.ariaLabel=mobile.filter;toggle.append(icon('filter'));toggle.setAttribute('aria-controls',filters.id);
 toggle.setAttribute('aria-expanded','false');
 toggle.onclick=()=>{filters.hidden=!filters.hidden;toggle.setAttribute('aria-expanded',String(!filters.hidden))};
 field.append(icon('search'),input,clear);
 sel.setAttribute('aria-label',t.every);sel.name='rarity';
 order.forEach((button,i)=>button.onclick=()=>{iconsFirst=i===0;toggle.click();paint();scrollToY(0)});
 filters.append(sel,...order);tools.append(field,toggle,filters);
 for(const [k,v] of [['',t.every],...Object.entries(tabNames).reverse()]){const o=el('option',v);o.value=k;sel.append(o)}sel.value=filter;
 function paint(){
  const q=normalizeSearch(search);groups.replaceChildren();clear.hidden=!search;
  toggle.setAttribute('aria-pressed',String(!!filter||!iconsFirst));
  order.forEach((button,i)=>button.setAttribute('aria-pressed',String(iconsFirst===(i===0))));
  const links=[],counts=[];

  for(const set of q?sets:copy?.sets??[]){
   if(filter&&!set.items.some(id=>lookup.get(id).quality===Number(filter)))continue;
   if(!q||matches(normalizeSearch(set.name+' '+title(set)),q))links.push(setLink(set));
  }
  if(q)groups.append(...links);
  for(const quality of [5,4,3]){
   if(filter&&quality!==+filter)continue;
   const list=artifacts.filter(a=>a.quality===quality&&matches(index.get(a.id),q));
   if(!list.length)continue;
   if(iconsFirst)list.sort((a,b)=>rank(a)-rank(b));
   counts.push(list.length);
   const section=el('section',null,'artifact-section'),grid=el('div',null,'artifact-grid');section.dataset.quality=quality;
   const heading=el('h2');heading.append(icon('gem'),tabNames[quality],el('small',nf.format(list.length)));
   section.append(heading,grid);for(const a of list)grid.append(card(a));groups.append(section)
  }
  if(!q)groups.append(...links);
  status.textContent=t.title+' '+nf.format(counts.reduce((n,k)=>n+k,0))+', '+t.sets+' '+nf.format(links.length);
  if(!groups.childElementCount){
   const empty=el('div',null,'art-empty'),reset=el('button',mobile.clear);
   reset.onclick=()=>{filter=sel.value='';clear.click()};
   empty.append(el('p',t.noResults),reset);groups.append(empty);
  }
 }
 input.oninput=()=>{search=input.value;paint();scrollToY(0)};
 sel.onchange=()=>{filter=sel.value;if(!filters.hidden)toggle.click();paint();scrollToY(0)};
 panel.append(groups);paint();
}
for(const b of nav.querySelectorAll('button'))b.onclick=()=>show(b.dataset.mode);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&menu())menu().click()});
render();mountBar(bar);panel.removeAttribute('aria-busy');
if(directSet){
 const target=panel.querySelector('.artset[open] summary');if(target)reveal(target);
}else if(positions[view])requestAnimationFrame(()=>scrollToY(positions[view]));
}
init().catch(()=>{
 const retry=document.createElement('button');
 retry.className='art-retry';retry.textContent=mobile.retry;retry.onclick=()=>location.reload();
 bar.hidden=true;panel.removeAttribute('aria-busy');panel.replaceChildren(retry);
});
