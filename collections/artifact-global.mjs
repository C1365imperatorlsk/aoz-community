import {qualifiedTiers} from './artifacts-core.mjs';

let pending;
export function loadGlobal(){
 if(!pending)pending=fetch(new URL('./artifacts.global.json?v=3070.1',import.meta.url))
  .then(r=>{if(!r.ok)throw Error('Global artifacts');return r.json()})
  .catch(error=>{pending=null;throw error});
 return pending;
}

// Preserve the original set and its label order for already cached clients.
export function allSets(data){
 return [{...data.set,tiers:data.tiers},...data.additionalSets];
}

function label(data,row,i,lang){
 return row.labels?.[lang]??data.translations[lang][i];
}

// Only members of the winter set and the set itself have unconfirmed availability.
const winterLabels={
 ru:['Доступность в игре не подтверждена','Перевод Хаба'],
 en:['In-game availability unconfirmed',''],
 es:['Disponibilidad en el juego sin confirmar','Traducción del Hub'],
 vi:['Chưa xác nhận có trong trò chơi','Bản dịch của Hub'],
 ar:['لم يتأكد توفره في اللعبة بعد','ترجمة Hub'],
 zh:['尚未確認能否在遊戲中取得','Hub 譯名'],
 'zh-hans':['尚未确认能否在游戏中获取','Hub 译名'],
 hr:['Dostupnost u igri nije potvrđena','Prijevod Huba'],
 it:['Disponibilità nel gioco non confermata','Traduzione dell’Hub'],
 pt:['Disponibilidade no jogo não confirmada','Tradução do Hub'],
 de:['Verfügbarkeit im Spiel unbestätigt','Hub-Übersetzung'],
 nl:['Beschikbaarheid in het spel niet bevestigd','Vertaling van de Hub'],
 fr:['Disponibilité en jeu non confirmée','Traduction du Hub'],
 ja:['ゲーム内での入手可否は未確認です','Hub による訳名'],
 ko:['게임 내 획득 가능 여부 미확인','Hub 번역'],
 th:['ยังไม่ยืนยันว่าหาได้ในเกม','แปลโดย Hub'],
 tr:['Oyunda mevcut olduğu doğrulanmadı','Hub çevirisi'],
 pl:['Dostępność w grze niepotwierdzona','Tłumaczenie Hub'],
 ms:['Ketersediaan dalam permainan belum disahkan','Terjemahan Hub'],
 id:['Ketersediaan di dalam game belum dikonfirmasi','Terjemahan Hub'],
 ka:['თამაშში ხელმისაწვდომობა დადასტურებული არ არის','ჰაბის თარგმანი']
};

export function winterNotice(data,id,lang){
 const set=data.additionalSets.find(s=>s.id===101711882);
 if(!set||(set.id!==id&&!set.items.includes(id)))return null;
 const [availability,translation]=winterLabels[lang];
 return {availability,translation};
}

export function localize(data,lang){
 const named=(row,i)=>({...row,name:label(data,row,i,'en'),label:label(data,row,i,lang)});
 const items=data.artifacts.map(named);
 const [defense,attack,next,complete]=data.translations[lang].slice(items.length+1);
 const sets=allSets(data).map((set,i)=>{
  const groups=set.effect?[{label:data.effectNames[set.effect][lang],unit:'absolute',ids:[set.effect]}]:[
   {label:defense,unit:'ratio',ids:[50397513],negative:true},
   {label:attack,unit:'ratio',ids:[50397423,50397424]}
  ];
  return {...named(set,items.length+i),groups};
 });
 return {items,sets,next,complete};
}

export function searchEntries(data,lang){
 const {items,sets}=localize(data,lang);
 return [...items,...sets].map((row,i)=>{
  const type=row.tiers?'set':'item';
  const effects=(row.tiers??data.rows[row.id]).at(-1).at(-1);
  const labels=effects.flatMap(([id])=>[data.effectNames[id][lang],data.effectNames[id].en]);
  return {k:'artifacts',skill:row.id,passive:true,title:row.label,
   extra:[row.name,label(data,row,i,'ru'),...labels].join(' '),
   option:{adapter:true,id:row.id,mode:{type}}};
 });
}

// Extend a separate index. Shared stats must remain unchanged when switching editions.
export function globalStats(base,data){
 const stats={...base.stats},targets=base.targets.slice(),titles=base.titles.slice();
 for(const [i,item] of [...data.artifacts,...allSets(data)].entries()){
  const isSet=!!item.tiers,rows=item.tiers??data.rows[item.id];
  const target=targets.length;
  const title=titles.push(Object.fromEntries(Object.keys(data.translations).map(l=>[l,label(data,item,i,l)])))-1;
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
 const valid=n=>n===null?set.stars[0]===0:Number.isInteger(n)&&n>=0&&n<=set.stars.at(-1);
 if(stars.length!==set.items.length||!stars.every(valid))throw RangeError('stars');
 const reached=qualifiedTiers(set.stars,stars);
 const next=set.stars[reached.length]??null;
 return {reached,next,missing:stars.map(n=>next===null?0:Math.max(0,next-n))};
}
