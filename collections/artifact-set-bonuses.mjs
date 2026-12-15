import {localizedSet,setRequirement} from './artifact-set-copy.mjs?v=3';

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

export function renderSetBonuses(id,milestones,{el,lang,nf,starMark='★',customGroups}){
 const {tiers,stats}=setBonusSeries(milestones);
 if(!tiers.length)return null;
 const {description,requirement,groups}=customGroups?{groups:customGroups,requirement:setRequirement(lang)}:localizedSet(id,lang);
 const section=el('section',null,'art-set-bonuses');
 if(description)section.append(el('p',description,'art-set-description'));
 section.append(el('p',requirement,'art-set-requirement'));
 const series=new Map(stats.map(({id,values})=>[id,values]));
 for(const {label,unit,ids,negative} of groups){
  const values=series.get(ids[0]);
  if(!values||ids.some(id=>tiers.some((_,i)=>series.get(id)?.[i]!==values[i])))throw Error('Invalid shared set progression');
  const card=el('div',null,'art-set-bonus');
  card.dataset.effect=String(ids[0]);
  card.append(el('h4',label,'art-set-bonus-label'));
  const grid=el('dl',null,'art-set-tier-grid');
  const sign=negative||ids[0]===50397384||ids[0]===50397427?'−':'+';
  tiers.forEach((star,i)=>{
   const cell=el('div',null,'art-set-tier');
   cell.dataset.stars=String(star);
   const value=values[i],display=value===null?'—':unit==='multiplier'?'×'+nf.format(value):sign+(unit==='ratio'?nf.format(value/10)+'%':nf.format(value));
   cell.append(el('dt',nf.format(star)+' '+starMark),el('dd',display));
   grid.append(cell);
  });
  card.append(grid);section.append(card);
 }
 return section;
}
