export function plan(rows,from,to,owned=0){
 if(![from,to,owned].every(Number.isSafeInteger)||from<-1||to<0||from>to||to>=rows.length||owned<0)throw new RangeError('stage');
 const steps=rows.slice(from+1,to+1),total=steps.reduce((sum,r)=>sum+r[2],0);
 return {steps,total,left:Math.max(0,total-owned),unlock:from<0?rows[0][2]:0,gain:rows[to][3]-(from<0?0:rows[from][3])};
}
export function formatStage(rows,i){
 const [stars,step]=rows[i];if(!step)return stars+'★';
 let parts=step+1;while(rows[i+1]?.[0]===stars){parts++;i++}
 return stars+'★ · '+step+'/'+parts;
}
// Set eligibility based on a per-member threshold, not on the sum of stars.
export function qualifiedTiers(tiers,members){
 if(!members.length||members.some(x=>!Number.isSafeInteger(x)||x<0))return [];
 return tiers.filter(t=>members.every(x=>x>=t));
}
