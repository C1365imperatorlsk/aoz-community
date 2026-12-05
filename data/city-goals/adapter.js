(function(root,make){
  const api=make();if(typeof module==='object'&&module.exports)module.exports=api;else root.AOZCityGoalsAdapter=api;
})(globalThis,function(){
 'use strict';
 const costKeys=['food','oil','steel','minerals','uranium'];
 function make({table,meta,cityPlan,knownTimes,units,recruitCore}){
   const lookup=new Map(units.map(x=>[x.id,x]));
   const select=(kind,key)=>meta[key]?.max&&kind<=meta[key].max;
   function quote(item,{levels,snapshot}){
     const u=item.kind==='recruit'?lookup.get(item.unit):null;
     if(item.kind==='recruit'&&!u)return {unavailable:true,incomplete:true};
     const target=u?u.buildingLevel:item.target,k=u?u.buildingKey:item.building;
     if(!Number.isInteger(levels.main)||levels.main<1||!Object.hasOwn(meta,k)||!select(target,k))return {unavailable:true,incomplete:true};
     if(k==='workshop'&&target<13)return {unavailable:true,incomplete:true};
     const plan=cityPlan(table,levels.main,target,levels,k);
     const assumed=Object.keys(plan.targets).filter(id=>snapshot.unknownLevels?.includes(id));
     const steps=plan.steps.map(st=>({key:st.k,level:st.l,unpriced:!st.cost||st.review,
       cost:st.cost&&!st.review?{...Object.fromEntries(st.cost.map((v,i)=>[costKeys[i],v])),badges:st.badges}:null}));
     const times=accepted=>{
       const out=[];
       if(accepted.length){
         const bonus=snapshot.buildSpeed;
         let seconds=0, known=0;
         for(const st of accepted){const n=knownTimes[st.key]?.[st.level];if(Number.isSafeInteger(n)&&n>=0){known++;seconds+=n;}}
         const hasBonus=typeof bonus==='number'&&Number.isFinite(bonus)&&bonus>-100;
         out.push({kind:'construction',seconds:known&&hasBonus?Math.ceil(seconds/(1+bonus/100)):null,estimated:true,partial:known<accepted.length||!hasBonus});
       }
       if(u){
         const isBio=u.type==='biochemicalZombie';
         const effective=item.speed??(isBio?snapshot.bioSpeed:snapshot.recruitSpeed)??null;
         const r=recruitCore.quote(u,{quantity:item.quantity,displayedCapacity:item.capacity??null,speedPercent:effective,observedTotalSeconds:item.observed??null});
         if(!isBio)out.push({kind:'recruitment',seconds:r.durationSeconds,estimated:r.durationMode!=='observed',partial:r.durationSeconds===null});
       }
       return out;
     };
     const cost=u?recruitCore.quote(u,{quantity:item.quantity}).cost:null;
     return {steps,times,cost,assumptions:assumed,incomplete:!!(plan.missing.length||plan.cycles.length||plan.review.length),
       requirements:u?.prerequisites??[],verification:!!u?.prerequisites?.length};
   }
   return Object.freeze({quote});
 }
 return Object.freeze({make});
});
