(() => { 'use strict';
const D=globalThis.AOZCommanderData,L=globalThis.AOZCommanderCopy,$=id=>document.getElementById(id);
const language=HubLocales.identify(new URLSearchParams(location.search).get('lang'))||'en';
const locale=HubLocales.all.find(l=>l.id===language);
const words=L[language]||L.en,t=i=>words[i];
document.documentElement.lang=locale?.tag||'en';document.documentElement.dir=locale?.direction||'ltr';document.title=t(0)+' · AOZ Hub';
document.querySelectorAll('[data-l]').forEach(e=>e.textContent=t(+e.dataset.l));
const fmt=new Intl.NumberFormat(locale?.tag||'en').format;
const effectsRU={'Melee Attack':'Атака ближнего боя','Melee HP':'Здоровье ближнего боя','Melee Defense':'Защита ближнего боя','Mid-Range Attack':'Атака среднего боя','Mid-Range HP':'Здоровье среднего боя','Mid-Range Defense':'Защита среднего боя','Long-Range Attack':'Атака дальнего боя','Long-Range HP':'Здоровье дальнего боя','Long-Range Defense':'Защита дальнего боя','Biochemical Zombies Attack Boost':'Атака биозомби','Biochemical Zombies Defense Boost':'Защита биозомби','Biochemical Zombies HP Boost':'Здоровье биозомби','Biochemical Zombies Recruit Speed Boost':'Скорость вербовки биозомби','Monster Attack Speed':'Скорость марша против монстров','Mobility Recovery':'Восстановление мобильности','Building Speed Bonus':'Скорость строительства','Resource Output Boost':'Производство ресурсов','Technology Research':'Скорость исследований','Gather Speed Boost':'Скорость сбора','Biochemical Zombie Army Limit Boost':'Лимит армии биозомби','Biochemical Materials Collection Boost':'Дневной лимит биоматериалов','Wounded Units Bonus Limit':'Вместимость госпиталя','Healing Speed':'Скорость лечения','Fleet Speed':'Скорость марша','Fleet Troops Units Bonus Limit':'Вместимость похода','Recruitment Speed Up':'Скорость вербовки','Load Boost':'Грузоподъёмность'};
const ruBadges=['Храбрость','Верность','Прожорливость','Ярость','Страж','Штурм','Справедливость','Стойкость','Комендант'];
const zhBadges=['勇氣','忠誠','貪食','狂熱','守護','突襲','正義','堅毅','指揮官'];
const badgeName=(d,i)=>language==='ru'?ruBadges[i]:language==='zh'?zhBadges[i]:language==='zh-hans'?['勇气','忠诚','贪食','狂热','守护','突袭','正义','坚毅','指挥官'][i]:d.name;
const unitless=new Set([50462851,50462848,50462873,50462870]);
function node(tag,text=''){const x=document.createElement(tag);x.textContent=text;return x}
function row(parent,label,value){const el=node('div');el.className='stat';el.append(node('span',label),node('b',value));parent.append(el)}
for(const b of document.querySelectorAll('nav button'))b.onclick=()=>{for(const q of document.querySelectorAll('nav button')){q.setAttribute('aria-selected',String(q===b));$(q.dataset.view).hidden=q!==b}};
let index=0;const stock=D.badges.map(()=>[0,50,0]);
for(const id of ['from','to'])for(let l=0;l<=50;l++)$(id).add(new Option(l?fmt(l):t(8),String(l)));
D.badges.forEach((d,j)=>{const b=node('button'),img=node('img');img.src=D.icons[d.id];img.alt='';b.append(img,node('span',badgeName(d,j)));b.onclick=()=>{index=j;render()};$('choices').append(b)});
function render(){
 const d=D.badges[index],s=stock[index],a=s[0],b=s[1];
 [...$('choices').children].forEach((x,j)=>x.setAttribute('aria-pressed',String(index===j)));
 $('bTitle').textContent=badgeName(d,index);$('bEn').textContent=badgeName(d,index)!==d.name?d.name:'';
 $('bIcon').src=D.icons[d.id];$('from').value=a;$('to').value=b;
 for(const op of $('to').options)op.disabled=+op.value<a;
 const path=d.levels.slice(a,b),cost=path.reduce((n,r)=>n+r.require,0);
 $('cost').textContent=fmt(cost);$('missing').textContent=t(9)+': '+fmt(Math.max(0,cost-s[2]));
 $('effects').replaceChildren();$('steps').replaceChildren();$('costDetails').hidden=!path.length;
 const before=d.levels[a-1]?.stats||{},after=d.levels[b-1]?.stats||d.levels[0].stats;
 for(const k of Object.keys(after)){const f=v=>fmt(unitless.has(+k)?v:v/10)+(unitless.has(+k)?'':'%'),en=D.badgeStatsEN[k];row($('effects'),(language==='ru'&&effectsRU[en])||en,f(before[k]??0)+' → '+f(b?after[k]:0))}
 row($('effects'),t(11),fmt(d.levels[a-1]?.power??0)+' → '+fmt(d.levels[b-1]?.power??0));
 for(const r of path)row($('steps'),(r.to===1?t(8):fmt(r.to-1))+' → '+fmt(r.to),fmt(r.require));
}
$('from').onchange=e=>{stock[index][0]=+e.target.value;stock[index][1]=Math.max(...stock[index].slice(0,2));render()};
$('to').onchange=e=>{stock[index][1]=+e.target.value;render()};
$('stock').oninput=e=>{stock[index][2]=Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,Math.trunc(+e.target.value)||0));const [a,b,owned]=stock[index];$('missing').textContent=t(9)+': '+fmt(Math.max(0,D.badges[index].levels.slice(a,b).reduce((n,r)=>n+r.require,0)-owned))};render();
window.aozOpenBadge=id=>{
 const selected=D.badges.findIndex(badge=>badge.id===id);
 if(selected<0)return false;
 document.querySelector('nav button[data-view="badges"]').click();
 index=selected;render();$('bTitle').scrollIntoView({block:'start'});return true;
};
const skillRU={"Building Speed": "Скорость строительства", "Load Boost": "Грузоподъёмность", "Harvest": "Урожай", "Food Production": "Производство продовольствия", "Oil Output": "Добыча нефти", "Food Gather": "Сбор продовольствия", "Oil Gather": "Сбор нефти", "Research Time": "Скорость исследований", "Depot Capacity": "Вместимость склада", "Mobility Recovery": "Восстановление мобильности", "Monster Attack Speed": "Скорость марша против монстров", "Steel Production": "Производство стали", "Mineral Output": "Добыча минералов", "Steel Gather": "Сбор стали", "Mineral Gather": "Сбор минералов", "Gather Speed Up": "Ускорение сбора", "Battle Flag": "Боевой флаг", "Mid-Range Attack": "Атака среднего боя", "Long-Range Attack": "Атака дальнего боя", "Melee Attack": "Атака ближнего боя", "Recall All": "Отзыв всех войск", "Mid-Range HP": "Здоровье среднего боя", "Long-Range HP": "Здоровье дальнего боя", "Melee HP": "Здоровье ближнего боя", "Fleet Speed": "Скорость марша", "Mid-Range Defense": "Защита среднего боя", "Long-Range Defense": "Защита дальнего боя", "Melee Defense": "Защита ближнего боя", "Wounded Capacity": "Вместимость госпиталя", "Fast Expansion": "Быстрое расширение", "Battle SOS": "Боевая помощь (SOS)", "Slaughter": "Бойня"};
const skillName=s=>{
 if(language==='ru'){const match=s.name.match(/ (?:I|II)$/),suffix=match?.[0]||'',stem=s.name.slice(0,s.name.length-suffix.length);return (skillRU[stem]||stem)+suffix}
 return language==='zh-hans'?s.zh:language==='ms'&&s.ms?s.ms:s.name;
};
const svgNS='http://www.w3.org/2000/svg',svg=(tag,a)=>{const n=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(a))n.setAttribute(k,v);return n};
const byId=new Map(D.skills.map(s=>[s.id,s]));let branch='war',observer;
function tree(){
 observer?.disconnect();const root=$('tree'),wire=svg('svg',{'aria-hidden':'true'}),buttons=new Map(),items=D.skills.filter(s=>s.branch===branch);
 root.replaceChildren(wire);
 function select(s){
  for(const [id,b] of buttons)b.setAttribute('aria-pressed',String(id===s.id));
  const detail=$('skillDetails');detail.replaceChildren(node('h3',skillName(s)));
  row(detail,t(13),fmt(s.max));
  const rules=Object.entries(s.requires);
  if(rules.length){detail.append(node('small',t(14)));for(const [id,lv] of rules)row(detail,skillName(byId.get(+id)),t(27)+' '+fmt(lv))}
  else detail.append(node('small',t(15)));
 }
 for(const s of items){
  const b=node('button'),col=s.position%100,r=Math.floor(s.position/100);
  if(s.icon){const img=node('img');img.alt='';img.src=s.icon;b.append(img)}else{const e=node('span','✦');e.setAttribute('aria-hidden','true');e.className='sigil';b.append(e)}
  b.append(node('span',skillName(s)),node('b',fmt(s.max)));
  b.style.gridRow=String(r);b.style.gridColumn=String(col);b.onclick=()=>{select(s);$('skillDetails').scrollIntoView({block:'nearest'})};root.append(b);buttons.set(s.id,b);
 }
 function lines(){
  wire.replaceChildren();
  for(const s of items)for(const req of Object.keys(s.requires)){
   const p=buttons.get(+req),q=buttons.get(s.id);if(p&&q)wire.append(svg('line',{x1:p.offsetLeft+p.clientWidth/2,y1:p.offsetTop+p.clientHeight/2,x2:q.offsetLeft+q.clientWidth/2,y2:q.offsetTop+q.clientHeight/2,stroke:'#669bca','stroke-width':1.8}));
  }
 }
 if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(lines);observer.observe(root)}else lines();
 select(items[0]);
}
for(const b of document.querySelectorAll('[data-branch]'))b.onclick=()=>{branch=b.dataset.branch;for(const e of document.querySelectorAll('[data-branch]'))e.setAttribute('aria-pressed',String(b===e));tree()};tree();
const levels=D.commanderLevels,from=$('commanderFrom'),to=$('commanderTo');
for(const r of levels){from.add(new Option(fmt(r.level),String(r.level)));to.add(new Option(fmt(r.level),String(r.level)))}to.value='75';
const xpSteps=globalThis.AOZCommanderXP, xpUnit=language==='ka'?'გამოცდ.':'XP';
function updateXP(){
 const a=+from.value,b=+to.value,total=xpSteps.slice(a-1,b-1).reduce((sum,n)=>sum+n,0);
 $('xpTotal').textContent=fmt(total)+' '+xpUnit;
 $('xpProgress').hidden=a>=b;
 const raw=$('xpNow').value.trim();$('xpAfter').hidden=raw===''||a>=b;
 if(!raw||a>=b)return;
 const normal=raw.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16));
 const valid=/^\d+$/.test(normal)||/^\d{1,3}(?:[\s,._٬]\d{3})+$/.test(normal);
 const xp=valid?Number(normal.replace(/[\s,._٬]/g,'')):NaN;
 $('xpRemaining').textContent=Number.isSafeInteger(xp)&&xp<=xpSteps[a-1]?fmt(total-xp)+' '+xpUnit:t(26);
}
function updateLevel(){
 const a=+from.value,b=Math.max(a,+to.value);to.value=String(b);for(const op of to.options)op.disabled=+op.value<a;
 const target=levels[b-1],next=levels[a];$('commanderEarn').textContent='+'+fmt(target.total-levels[a-1].total);
 $('commanderStats').replaceChildren();row($('commanderStats'),t(18),next?t(27)+' '+fmt(next.level)+' · +'+fmt(next.points):t(19));row($('commanderStats'),t(20),fmt(target.total));
 $('commanderStepRows').replaceChildren();for(const level of levels.slice(a,b))row($('commanderStepRows'),t(27)+' '+fmt(level.level),'+'+fmt(level.points)+' · '+fmt(xpSteps[level.level-2])+' '+xpUnit);
 $('commanderSteps').hidden=a===b;$('commanderXP').hidden=a===b;updateXP();
}
from.onchange=()=>{$('xpNow').value='';updateLevel()};to.onchange=updateLevel;
$('xpNow').oninput=updateXP;updateLevel();
})();
