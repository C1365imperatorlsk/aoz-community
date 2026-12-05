import {localizedSet} from './artifact-set-copy.mjs?v=1';

// The set's first column is the threshold for each member, not total stars.
export function setBonusSeries(milestones){
 const tiers=milestones.map(([stars])=>stars),byStat=new Map();
 for(const [i,[,effects]] of milestones.entries()){
  for(const [id,value] of effects){
   if(!byStat.has(id))byStat.set(id,Array(tiers.length).fill(null));
   byStat.get(id)[i]=value;
  }
 }
 return {tiers,stats:[...byStat].map(([id,values])=>({id,values}))};
}

export function renderSetBonuses(id,milestones,{el,lang,nf,starMark='★'}){
 const {tiers,stats}=setBonusSeries(milestones);
 if(!tiers.length)return null;
 const {description,requirement,damageNote,groups}=localizedSet(id,lang);
 const section=el('section',null,'art-set-bonuses');
 section.append(el('p',description,'art-set-description'));
 if(damageNote)section.append(el('p',damageNote,'art-set-requirement'));
 section.append(el('p',requirement,'art-set-requirement'));
 const series=new Map(stats.map(({id,values})=>[id,values]));
 if(!groups.length){
  const list=el('ul',null,'art-set-tier-grid art-set-thresholds');
  tiers.forEach(star=>{
   const cell=el('li',nf.format(star)+' '+starMark,'art-set-tier');
   cell.dataset.stars=String(star);
   list.append(cell);
  });
  section.append(list);
 }
 for(const {label,unit,ids} of groups){
  const values=series.get(ids[0]);
  if(!values||ids.some(id=>tiers.some((_,i)=>series.get(id)?.[i]!==values[i])))throw Error('Invalid shared set progression');
  const card=el('div',null,'art-set-bonus');
  card.dataset.effect=String(ids[0]);
  card.append(el('h4',label,'art-set-bonus-label'));
  const grid=el('dl',null,'art-set-tier-grid');
  const sign=ids[0]===50397384||ids[0]===50397427?'−':'+';
  tiers.forEach((star,i)=>{
   const cell=el('div',null,'art-set-tier');
   cell.dataset.stars=String(star);
   const value=values[i],display=value===null?'—':sign+(unit==='ratio'?nf.format(value/10)+'%':nf.format(value));
   cell.append(el('dt',nf.format(star)+' '+starMark),el('dd',display));
   grid.append(cell);
  });
  card.append(grid);section.append(card);
 }
 return section;
}
