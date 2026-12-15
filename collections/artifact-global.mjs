import {qualifiedTiers} from './artifacts-core.mjs';

let pending;
export function loadGlobal(){
 if(!pending)pending=fetch(new URL('./artifacts.global.json?v=2',import.meta.url))
  .then(r=>{if(!r.ok)throw Error('Global artifacts');return r.json()})
  .catch(error=>{pending=null;throw error});
 return pending;
}

export function localize(data,lang){
 const words=data.translations[lang];
 const items=data.artifacts.map((item,i)=>({...item,name:data.translations.en[i],label:words[i]}));
 const i=items.length;
 const set={...data.set,name:data.translations.en[i],label:words[i]};
 const [defense,attack,next,complete]=words.slice(i+1);
 const groups=[
  {label:defense,unit:'ratio',ids:[50397513],negative:true},
  {label:attack,unit:'ratio',ids:[50397423,50397424]}
 ];
 return {items,set,groups,next,complete};
}

export function searchEntries(data,lang){
 const {items,set}=localize(data,lang);
 return [...items,set].map((row,i)=>{
  const type=row===set?'set':'item';
  const effects=(type==='set'?data.tiers:data.rows[row.id]).at(-1).at(-1);
  const labels=effects.flatMap(([id])=>[data.effectNames[id][lang],data.effectNames[id].en]);
  return {k:'artifacts',skill:row.id,passive:true,title:row.label,
   extra:[row.name,data.translations.ru[i],...labels].join(' '),
   option:{adapter:true,id:row.id,mode:{type}}};
 });
}

// Extend a separate index. Shared stats must remain unchanged when switching editions.
export function globalStats(base,data){
 const stats={...base.stats},targets=base.targets.slice(),titles=base.titles.slice();
 for(const [i,item] of [...data.artifacts,data.set].entries()){
  const isSet=item===data.set,rows=isSet?data.tiers:data.rows[item.id];
  const target=targets.length;
  const title=titles.push(Object.fromEntries(Object.entries(data.translations).map(([l,w])=>[l,w[i]])))-1;
  targets.push({k:'artifacts',title,option:{adapter:true,id:item.id,mode:{type:isSet?'set':'item'}}});
  const sources=new Map();
  for(const row of rows){
   for(const [id,raw] of row.at(-1)){
    const stat=stats[id];
    if(!stat||raw<=0)continue;
    const value=stat.unit==='percent'?raw/10:raw;
    if(sources.has(id)){sources.get(id).last=value;continue}
    const gate=isSet?['setStars',row[0]]:['artifact',row[0],row[1],row[1]?rows.filter(r=>r[0]===row[0]).length:0];
    const source={target,gate,scope:stat.scope||'passive',first:value};
    sources.set(id,source);
    stats[id]={...stat,sources:[...stat.sources,source]};
   }
  }
 }
 return {...base,stats,targets,titles};
}

export function nextBonus(set,stars){
 if(stars.length!==set.items.length||stars.some(n=>!Number.isInteger(n)||n<0||n>set.stars.at(-1)))throw RangeError('stars');
 const reached=qualifiedTiers(set.stars,stars);
 const next=set.stars[reached.length]??null;
 return {reached,next,missing:stars.map(n=>next===null?0:Math.max(0,next-n))};
}
