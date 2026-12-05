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

export function renderSetBonuses(milestones,{el,effectRows,words,starMark='★'}){
 const {tiers,stats}=setBonusSeries(milestones);
 if(!stats.length)return null;
 const section=el('section',null,'art-set-bonuses');
 for(const {id,values} of stats){
  const texts=values.map(value=>{
   if(value===null)return null;
   const pair=effectRows([[id,value]]);
   return [pair.firstElementChild.textContent,pair.lastElementChild.textContent];
  });
  const card=el('div',null,'art-set-bonus');
  card.dataset.effect=String(id);
  card.append(el('h4',texts.find(Boolean)[0],'art-set-bonus-label'));
  const known=texts.some(pair=>pair&&pair[1]!==words.blocked);
  if(!known){card.append(el('p',words.blocked,'art-set-unknown'));section.append(card);continue}
  const grid=el('dl',null,'art-set-tier-grid');
  tiers.forEach((star,i)=>{
   const cell=el('div',null,'art-set-tier');
   cell.dataset.stars=String(star);
   cell.append(el('dt',star+' '+starMark),el('dd',texts[i]?.[1]??'—'));
   grid.append(cell);
  });
  card.append(grid);section.append(card);
 }
 return section;
}
