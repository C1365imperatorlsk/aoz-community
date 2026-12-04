'use strict';
const StockOCR=(()=>{
 const labels={food:'Провизия',oil:'Нефть',steel:'Железо',minerals:'РЗЭ',fuel:'Мобильность',xp:'Опыт персонажа',universal:'Универсальное ускорение',construction:'Ускорение строительства',healing:'Ускорение лечения',recruitment:'Ускорение вербовки',research:'Ускорение исследований'};
 const groups={
  balance:[['food','провизия'],['oil','нефть'],['steel','железо'],['minerals','рзэ','p33','p3э','pзэ'],['fuel','мобильность'],['xp','опыт персонажа']],
  speed:[['universal','универсальное ускорение'],['construction','ускорение строительства'],['healing','ускорение лечения'],['recruitment','ускорение очереди вербовки бойцов'],['research','ускорение очереди исследования технологий']]
 };
 const norm=x=>x.normalize('NFKC').toLowerCase().replace(/[ё]/g,'е').trim().replace(/\s+/g,' ');
 function identify(title,first,second){
  if(!/^детали ресурсов и ускорени[йи]$/.test(norm(title)))return null;
  if(norm(first)==='сумма предметов' && norm(second)==='всего ресурсов')return 'balance';
  if(norm(first)==='общее время ускорения')return 'speed';
  return null;
 }
 function rowKey(type,name){
  const text=norm(name).replace(/(?:\s+[!1:3|]+|[:!|])$/,'').trim();
  return groups[type]?.find(([, ...aliases])=>aliases.includes(text))?.[0];
 }
 const numberText = raw => String(raw).normalize('NFKC').replace(/[٠-٩۰-۹๐-๙]/g,c=>String(c.charCodeAt(0)&15)).replace(/٫/g,'.').replace(/\p{Cf}/gu,'').trim();
 const factors={K:1e3,M:1e6,G:1e9,B:1e9,'万':1e4,'萬':1e4,'億':1e8,'亿':1e8,'만':1e4,'억':1e8};
 function balance(raw){
  const match=/^(\d{1,15})(?:([.,])(\d{1,3}))?\s*([KMGB万萬億亿만억])?$/i.exec(numberText(raw));
  if(!match || (!match[4] && match[3]))return null;
  const multiplier=factors[match[4]?.toUpperCase()]??1;
  const value=(Number(match[1])+(match[3]?Number('0.'+match[3]):0))*multiplier;
  const n=Math.round(value);
  return Number.isSafeInteger(n) && n<=999999999999999?{n,approx:Boolean(match[4]),text:String(raw).trim()}:null;
 }
 function duration(raw){
  const match=/^(\d{1,7})\s*(?:d|д|j|t|h|día|dias|giorni|ngày|วัน|يوم|天|日|일|gün|hari)\s*(\d{2}):(\d{2}):(\d{2})$/iu.exec(numberText(raw));
  if(!match)return null;
  const [,d,h,m,s]=match.map(Number);
  if(h>=24||m>=60||s>=60)return null;
  return {n:d*86400+h*3600+m*60+s,approx:false,text:String(raw).trim()};
 }
 function merge(screens){
  const candidates=new Map(),blocked=new Set();
  for(const screen of screens)for(const {key,v} of screen){
   if(blocked.has(key))continue;
   if(candidates.has(key) && (candidates.get(key).n!==v.n||candidates.get(key).approx!==v.approx)){blocked.add(key);candidates.delete(key);}
   else candidates.set(key,v);
  }
  return {readings:Object.fromEntries(candidates),conflicts:[...blocked]};
 }
 function apply(previous,readings){
  let next={...previous};
  for(const [key,v] of Object.entries(readings)){
   if(!Object.hasOwn(labels,key) || !Number.isSafeInteger(v?.n) || v.n<0 || typeof v.approx!=='boolean')continue;
   if(next[key]?.approx===false && v.approx)continue;
   next[key]={n:v.n,approx:v.approx,text:v.text};
  }
  return next;
 }
 return {labels,identify,rowKey,balance,duration,merge,apply};
})();
if(typeof module!=='undefined')module.exports=StockOCR;
