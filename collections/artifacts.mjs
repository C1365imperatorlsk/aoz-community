import {renderSetBonuses} from './artifact-set-bonuses.mjs?v=3';
import {plan,formatStage} from './artifacts-core.mjs';
import {words,ruEffects,loadZhHans} from './artifacts-locales.mjs?v=ka-1';
const pack=await Promise.all(['artifacts.json','artifact-progression.json'].map(async p=>{const r=await fetch('./'+p);if(!r.ok)throw Error(p);return r.json()}));
const [{artifacts,sets},progress]=pack, panel=document.querySelector('#art-panel'),nav=document.querySelector('nav'),lookup=new Map(artifacts.map(x=>[x.id,x]));
const requestedLang=new URL(location.href).searchParams.get('lang')||navigator.language;
let lang=typeof HubLocales==='undefined'?(new URL(location.href).searchParams.get('lang')||navigator.language.split('-')[0]):HubLocales.normalize(requestedLang);
let zhHans;
if(typeof HubLocales!=='undefined'&&lang==='zh-hans'){
 try{zhHans=await loadZhHans(artifacts,sets,progress.effects)}catch{lang='en'}
}
if(!zhHans&&!words[lang])lang='en';
const t=zhHans?.ui??words[lang],nf=new Intl.NumberFormat(lang,{maximumFractionDigits:1});
document.documentElement.lang=typeof HubLocales==='undefined'?lang:HubLocales.languageTag(lang);document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.title=t.title+' · AOZ Hub';document.querySelector('h1').textContent=t.title;document.querySelector('header p').textContent=t.sub;
const tabNames={5:t.legendary,4:t.epic,3:t.rare}, title=a=>zhHans?.artifactNames[a.id]??zhHans?.setNames[a.id]??((lang==='ru'&&a.ru)||a.name);
const stageLabel=(rows,i)=>zhHans?formatStage(rows,i).replace('★',' 星'):formatStage(rows,i);
const normalizeSearch=s=>s.normalize('NFKC').toLocaleLowerCase(lang).replaceAll('ё','е');
let view='all', search='', filter='', selected=570425388, from=-1,to=1,hold='';
try {
 const snapshot=window.parent.aozLocaleStateFor?.('artifacts');
 if(snapshot&&['all','sets','upgrade'].includes(snapshot.view)&&lookup.has(snapshot.selected)){
  ({view,search,filter,selected,from,to,hold}=snapshot);
 }
} catch {}
window.aozLocaleSnapshot=()=>({view,search,filter,selected,from,to,hold});

function el(t,v,c){const n=document.createElement(t);if(v!==null&&v!==undefined)n.textContent=v;if(c)n.className=c;return n}
function resetPlan(id){selected=id;from=-1;to=1;hold=''}
function card(a,clickable=true){
 const box=el(clickable?'button':'div',null,'artifact-card');if(clickable){box.type='button';box.onclick=()=>{resetPlan(a.id);view='upgrade';render();panel.querySelector('.art-picker-trigger')?.focus()}}
 if(a.image){const img=el('img');img.alt='';img.src='./art/'+a.image;img.loading='lazy';if(a.imageStyle==='scene')img.className='artifact-scene';box.append(img)}else{const icon=el('span','◇','tile');icon.ariaHidden='true';box.append(icon)}
 box.append(el('strong',title(a)),el('small',t.stars+' '+nf.format(a.maxStars)+(zhHans?' 星':' ★')));return box;
}
function effectRows(raw){
 const dl=el('dl',null,'art-effects');
 for(const [id,value] of raw){
  const [name,unit]=progress.effects[id]??['—','unknown'];
  if(unit==='unknown'){dl.append(el('dt',zhHans?.effectNames[id]??name),el('dd',t.blocked));continue}
  const display=unit==='ratio'?nf.format(value/10)+'%':nf.format(value);
  dl.append(el('dt',zhHans?.effectNames[id]??((lang==='ru'&&ruEffects[id])||name)),el('dd','+'+display));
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
 function thumb(item){
  if(!item.image){const placeholder=el('span','◇','art-picker-thumb art-picker-placeholder');placeholder.ariaHidden='true';return placeholder}
  const img=el('img',null,'art-picker-thumb');img.src='./art/'+item.image;img.alt='';img.loading='lazy';return img;
 }
 function row(item){
  const info=el('span',null,'art-picker-info');
  info.append(el('strong',title(item)),el('small',tabNames[item.quality]+' · '+t.stars+' '+nf.format(item.maxStars)+(zhHans?' 星':' ★'),'art-picker-meta'));
  return info;
 }
 scope.dataset.artPicker='true';
 caption.id='art-picker-label';body.id='art-picker-results';body.hidden=true;
 trigger.type='button';trigger.setAttribute('aria-expanded','false');
 trigger.setAttribute('aria-controls',body.id);trigger.setAttribute('aria-label',t.choose+': '+title(a));
 const caret=el('span','⌄','art-picker-caret');caret.ariaHidden='true';
 trigger.append(thumb(a),row(a),caret);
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
   btn.append(thumb(item),row(item),mark);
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
 for(const b of nav.querySelectorAll('button')){b.textContent=t[b.dataset.mode];b.setAttribute('aria-pressed',String(b.dataset.mode===view));}
 if(view==='sets'){
  const stack=el('div',null,'stack');panel.append(stack);
  for(const s of sets){
   const box=el('details',null,'artset'),grid=el('div',null,'artifact-grid');
   for(const id of s.items)grid.append(card(lookup.get(id)));
   box.append(el('summary',title(s)+' · '+s.items.length));
   const bonuses=renderSetBonuses(s.id,progress.sets[s.id]??[],{el,lang,nf,starMark:zhHans?'星':'★'});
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
 for(const [k,v] of [['',t.every],...Object.entries(tabNames).reverse()]){const o=el('option',v);o.value=k;sel.append(o)}sel.value=filter;
 function paint(){
  const q=(zhHans?normalizeSearch(search):search.toLocaleLowerCase(lang)).trim();groups.replaceChildren();
  for(const quality of [5,4,3]){
   if(filter&&quality!==+filter)continue;
   const list=artifacts.filter(a=>a.quality===quality&&(!q||(zhHans?normalizeSearch(a.name+' '+title(a)):(a.name+' '+title(a)).toLocaleLowerCase(lang)).includes(q)));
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
