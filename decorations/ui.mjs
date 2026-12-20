import {labels} from './locales.mjs?v=ka-1';
import {decorationsZhHans,decorationLanguage} from './zh-hans.mjs';
import {calculate} from './calc.mjs';
const data=await fetch('./decorations.json?v=3070').then(r=>{if(!r.ok)throw Error(r.status);return r.json()});
const queryLang=new URLSearchParams(location.search).get('lang');
const registry=typeof HubLocales==='undefined'?null:HubLocales;
const lang=decorationLanguage(queryLang,navigator.language,labels,registry);
const localized=lang==='zh-hans'?decorationsZhHans:null;
const localeTag=registry?.languageTag(lang)||lang;
const T=labels[lang];document.documentElement.lang=localeTag;document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.title=T.title+' · AOZ Hub';document.querySelector('h1').textContent=T.title;document.querySelector('header p').textContent=T.sub;
const $=s=>document.querySelector(s), nf=new Intl.NumberFormat(localeTag,{maximumFractionDigits:2}), fmt=n=>nf.format(n), scope=$('#scope'),tabs=$('#tabs');
const levelNumber=(label,level)=>localized?fmt(level)+label:label+' '+fmt(level);
const names={accessory:data.accessoryNames[lang],city:T.city,guardian:T.guardian,march:T.march,avatarFrame:T.frame,chatBubble:T.bubble,avatar:T.avatar,domain:T.domain,nameplate:T.plate,cityComponentFixed:T.comp,cityComponentUpgrade:T.compUp};
const name=x=>x.names?.[lang]||localized?.itemNames[x.id]||(lang==='ru'?x.name||x.en:x.en||x.name);
const type=x=>x.type.startsWith('cityComponent')?T.comp:['avatarFrame','chatBubble','avatar','nameplate','accessory'].includes(x.type)?T.appearance:names[x.type];
const items=new Map(data.items.map(x=>[x.id,x]));const types=[T.all,T.city,T.guardian,T.march,T.appearance,T.comp,T.domain];
let active='learn', selected=69074949;
let localeState;
try {localeState=window.parent.aozLocaleStateFor?.('decorations');} catch {}
if(localeState&&['learn','catalog','sets'].includes(localeState.active)&&items.has(localeState.selected)){
 ({active,selected}=localeState);
}
window.aozLocaleSnapshot=()=>({active,selected,values:['from','to','stock'].map(id=>$('#'+id)?.value)});

const E=(tag,t,c)=>{const el=document.createElement(tag);if(t!=null)el.textContent=t;if(c)el.className=c;return el};
const B=(t,fn)=>{const b=E('button',t);b.type='button';b.onclick=fn;return b};
const norm=t=>t.toLocaleLowerCase(localeTag).replaceAll('ё','е').trim();
const matches=(x,q)=>norm([name(x),x.name,x.en,names[x.type]].filter(Boolean).join(' ')).includes(norm(q));
const list=()=>[...items.values()].sort((a,b)=>name(a).localeCompare(name(b),localeTag));
function open(id){if(!items.has(id))return;selected=id;active='learn';render()}
function row(item,choose,selection=false){
 const b=B(null,choose);b.className='row';b.dataset.item=item.id;
 const icon=E(item.image?'img':'span',item.image?null:'◇','tile');
 if(item.image){icon.src='./art/'+item.image;icon.alt='';icon.loading='lazy'}
 const title=E('span');title.append(E('strong',name(item)),E('small',item.levels?names[item.type]+' · '+(item.levels.length>1?levelNumber(T.level,item.levels.length):T.activation):T.item));
 const marker=E('span',selection?'✓':'›','tail');marker.ariaHidden='true';b.append(icon,title,marker);
 if(selection)b.setAttribute('aria-current','true');
 if(!items.has(item.id))b.disabled=true;
 return b;
}
function lesson(){
 const item=items.get(selected),panel=E('div',null,'panel');const picker=E('section',null,'picker');
 const choose=row(item,()=>show(body.hidden),true);choose.setAttribute('aria-expanded','false');choose.setAttribute('aria-controls','picker-body');choose.setAttribute('aria-label',T.choose+': '+name(item));
 const body=E('div',null,'picker-body');body.id='picker-body';body.hidden=true;
 const search=E('input');search.type='search';search.placeholder=T.search;search.setAttribute('aria-label',T.search);
 const found=E('div',null,'list inner');body.append(search,found);picker.append(choose,body);
 function show(open){body.hidden=!open;choose.setAttribute('aria-expanded',String(open));if(open){search.value='';paintRows()}else choose.focus()}
 function paintRows(){found.replaceChildren(...list().filter(x=>matches(x,search.value)).map(x=>row(x,()=>x.id===item.id?show(false):open(x.id),x.id===item.id)));if(!found.childElementCount)found.append(E('p',T.empty,'muted'))}
 search.oninput=paintRows;picker.onkeydown=e=>{if(e.key==='Escape'&&!body.hidden){e.preventDefault();show(false)}};
 panel.append(picker);
 const parent=items.get(item.parent);if(parent)panel.append(E('p',T.compOf+': '+name(parent),'muted'));
 if(item.id===69140494)panel.append(E('p',T.locked,'notice muted'));
 if(item.phases){const group=E('div',null,'phase-strip');for(const [i,src] of item.phases.entries()){const img=E('img');img.src='./art/'+src;img.alt=T.forms+' '+(i+1);group.append(img)}panel.append(group);}
 if(item.id===69074949)panel.append(E('p',T.aura,'notice muted'));
 const max=item.levels.length,fields=E('div',null,'levels');
 const mk=(caption,id,value,max)=>{const l=E('label',caption,'field'),i=E('input');i.id=id;i.type='number';i.inputMode='numeric';i.min=0;i.step=1;i.max=max??'';i.value=value;l.append(i);return [l,i]};
 const [l1,f]=mk(T.from,'from',0,max),[l2,t]=mk(T.to,'to',1,max),[l3,s]=mk(T.stock,'stock',0);l3.classList.add('wide');fields.append(l1,l2,l3);panel.append(fields);
 const result=E('div',null,'result');result.setAttribute('aria-live','polite');panel.append(result);
 const steps=(label,r)=>r.append(E('h3',label));
 function paint(){
  const vals=[f,t,s].map(x=>x.value===''?NaN:Number(x.value));result.replaceChildren();
  let plan;try{plan=calculate(item,vals[0],vals[1],vals[2])}catch{result.append(E('p',T.error+' (0–'+max+')'));return}
  steps(vals[0]===0?T.titleCost:T.titleUpgrade,result);
  if(plan.cost.length)for(const c of plan.cost){
   result.append(E('p',item.names?(item.fragment?T.fragments:T.item):localized?.materialNames[c.name]||(lang==='ru'?c.name:(item.parent?T.pieces:item.type==='city'||item.type==='guardian'?T.fragments:T.item))));const dl=E('dl',null,'money');dl.append(E('dt',T.total),E('dd',fmt(c.total)),E('dt',T.left),E('dd',fmt(c.left)));result.append(dl);
  }else result.append(E('p',T.noCost));
  const target=item.levels[vals[1]-1];if(target&&(target.effects.length||target.unlocked.length)){
   steps(T.bonuses+' '+fmt(target.level),result);
   const d=E('dl',null,'money');for(const o of [...target.effects,...target.unlocked])d.append(E('dt',(data.effectLabels[o.id]?.[lang]||localized?.effectNames[o.name]||(lang==='ru'?o.name:effectEn[o.name]||T.bonuses))+(o.since?' · '+T.since+' '+o.since:'')),E('dd',fmt(o.value)+o.unit));result.append(d);
  }
  if(plan.steps.length){const d=E('details'),ol=E('ol');d.append(E('summary',T.steps));for(const r of plan.steps)ol.append(E('li',levelNumber(T.step,r.level)+' · '+(r.materials.map(m=>fmt(m.qty)).join(' + ')||T.free)));d.append(ol);result.append(d)}
 }
 if(localeState?.values){[f,t,s].forEach((field,i)=>{if(typeof localeState.values[i]==='string')field.value=localeState.values[i]});localeState=null;}
 fields.oninput=paint;paint();
 const children=list().filter(a=>a.parent===item.id);
 if(children.length){panel.append(E('h2',T.compGroup,'separate'));const group=E('div',null,'list');for(const obj of children)group.append(row(obj,()=>open(obj.id)));panel.append(group)}
 scope.append(panel);
}
function catalog(){
 const p=E('section',null,'panel'),field=E('input');field.type='search';field.placeholder=T.search;field.setAttribute('aria-label',T.search);
 const filters=E('div',null,'chips'),r=E('div',null,'list');
 let category=T.all;
 function paint(){for(const b of filters.children)b.setAttribute('aria-pressed',String(b.textContent===category));r.replaceChildren(...list().filter(a=>(category===T.all||type(a)===category)&&matches(a,field.value)).map(x=>row(x,()=>open(x.id))));if(!r.childElementCount)r.append(E('p',T.empty,'muted'))}
 for(const k of types)filters.append(B(k,()=>{category=k;paint()}));
 field.oninput=paint;p.append(field,filters,E('p',T.catalogHint,'muted'),r);scope.append(p);paint();
}
const effectEn={"Атака войск": "Troop attack", "Здоровье войск": "Troop HP", "Защита войск": "Troop defense", "Снижение защиты войск врага": "Enemy troop defense reduction", "Снижение атаки войск врага": "Enemy troop attack reduction", "Снижение атаки войск врага в среднем бою": "Enemy mid-range attack reduction", "Снижение атаки войск врага в дальнем бою": "Enemy long-range attack reduction", "Атака против войск ближнего боя": "Attack vs. melee troops", "Атака против войск среднего боя": "Attack vs. mid-range troops", "Атака против войск дальнего боя": "Attack vs. long-range troops", "Урон по войскам дальнего боя": "Damage to long-range troops", "Урон по войскам среднего боя": "Damage to mid-range troops", "Урон по войскам ближнего боя": "Damage to melee troops", "Снижение урона от войск дальнего боя": "Damage reduction vs. long-range troops", "Снижение урона от войск среднего боя": "Damage reduction vs. mid-range troops", "Снижение урона, получаемого войсками ближнего боя": "Melee troops damage taken reduction", "Бонусный лимит походных единиц": "Bonus march capacity", "Лимит войск в кросс-серверном бою": "Cross-server battle troop capacity", "Лимит отправляемых биозомби": "Biochemical zombie deployment capacity"};
function sets(){
 for(const set of data.sets){
  const box=E('section',null,'panel');box.append(E('h2',(localized?.setNames[set.id]||(lang==='ru'?set.ru:set.name))),E('p',(localized?.setBonuses[set.id]||(lang==='ru'?set.bonus.ru:set.bonus.name))+' +'+fmt(set.bonus.value),'chip'));
  const l=E('div',null,'list');for(const item of set.items)l.append(row(items.get(item.id)||item,()=>open(item.id)));box.append(l);scope.append(box);
 }
}
function render(){
 for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.tab===active));
 scope.replaceChildren();({learn:lesson,catalog,sets}[active])();
}
tabs.setAttribute('aria-label',T.title);for(const b of tabs.children)b.textContent=T[b.dataset.tab];
for(const b of tabs.children)b.onclick=()=>{active=b.dataset.tab;render()};
render();
