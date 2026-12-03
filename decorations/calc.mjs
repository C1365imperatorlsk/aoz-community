export function calculate(item,from,to,stock=0){
 if(!item||![from,to,stock].every(Number.isSafeInteger)||from<0||to<from||to>item.levels.length||stock<0)throw RangeError('invalid range');
 const steps=item.levels.slice(from,to),qty=new Map;
 for(const row of steps)for(const m of row.materials){if(!Number.isSafeInteger(m.qty)||m.qty<0)throw RangeError('invalid cost');qty.set(m.name,(qty.get(m.name)||0)+m.qty)}
 if(qty.size>1&&stock!==0)throw RangeError('stock not identified');
 return {steps,cost:[...qty].map(([name,total])=>({name,total,left:Math.max(0,total-stock)}))};
}
