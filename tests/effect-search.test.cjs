const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const source=require('../data/island-source.js');
assert.ok(fs.existsSync(require('node:path').join(__dirname,'../data/effect-search.js')),'effect search module exists');
const e=require('../data/effect-search.js');
const entry={k:'island',option:{id:402653235}}, other={k:'island',option:{id:402653236}};
const q=['фиолетовый щит с сотами','щит королевы','щит титана и самолёта','escudo de Titanes y avión es como morado con agujeros','energy shield for aircraft and titans','energie schild titan','能量護盾','能量护盾','درع الطاقة للتيتان','방어막','protection de la cité','shield'];
for(const s of q.filter(x=>x!=='protection de la cité'))assert(e.score(s,entry)>0,s);
for(const s of ['щит города','щит альянса','psionic shield','кровавое пиршество','щит от разведки','снайпер','protection de la cité','historia de peces'])assert.equal(e.score(s,entry),0,s);
assert.equal(e.score('щит',other),0);
assert(e.describe(entry,'ru','фиолетовый щит с сотами').includes('Внешний вид не подтверждён'));
assert(!e.describe(entry,'ru','энергетический щит').includes('Внешний вид не подтверждён'));
const item=source.deco.find(x=>x.id===402653235);assert.equal(item.rows.length,15);assert.deepEqual(item.rows.map(r=>r.e[0]),Array(15).fill(50397468));
const langs=vm.runInNewContext(fs.readFileSync(require.resolve('../data/hub-locales.js'),'utf8')+'\nHubLocales.supported');
for(const l of langs)assert(e.describe(entry,l,'щит').length>12);
console.log('Effect aliases, false positive guards, 20 locales and verified island target passed');
const added=e.additional('ru',{titan:i=>String(i),officer:(id,sk)=>String(sk)});
const ff=added.find(x=>x.effectId==='force-field');
assert.equal(ff.option.mode,8);
assert(e.score('щит титана и самолёта',ff)>100);
assert(e.describe(ff,'ru','щит с сотами').includes('15'));
assert(e.describe(ff,'ru','щит с сотами').includes('Внешний вид не подтверждён'));
const ramp=added.find(x=>x.effectId==='rampart');
assert(e.score('бастион',ramp)>100);
assert.equal(e.score('щит королевы',ramp),0);
assert.equal(e.score('щит королевы',added.find(x=>x.effectId==='bloodfeast')),0);
assert(e.score('псионический щит',{k:'biolab',option:{id:[201326792,'skill',null]}})>110);
assert(e.score('ракета самолёта',{k:'plane',option:{id:101449731}})>110);

const sections=e.additional('ru',{
 sources:true,roster:[[218103828,100859982],[218103834,0],[218103841,100859986]],
 gear:[[68681730,101515273],[68681731,101515268]],
 officer:(_,s)=>'Skill '+s,equipment:s=>'Equipment '+s,titan:(i,w)=>'Talent '+w+':'+i
});
const forceField=sections.find(x=>x.effectId==='force-field');
const gold=sections.find(x=>x.skill===100859982);
const meta=e.decorate([{k:'plane',option:{id:101646343,mode:4}},{k:'plane',option:{id:101449731,mode:2}},
 {k:'plane',option:{id:101449741,mode:2}},{k:'biolab',option:{id:[201326762,'skill',null]}}]);
for(const l of langs){
 const terms=e.queries(l);
 const q=terms.map(x=>x.toLowerCase().normalize('NFKD').replace(/ё/g,'е').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim());
 assert.equal(q.length,20,l);
 const clone=sections.find(row=>String(row.option.titanTalent)==='1,12');
 assert(e.score(q[19],clone)>130,l+' Empress clone');
 assert.equal(e.score(q[19],meta[0]),0,l+' no revival for clone');
 assert(e.score(q[18],entry)>100,l+" purple shield");
 assert(e.describe(entry,l,q[18]).includes(" · "),l+" visual qualification");
 assert(e.score(q[0],meta[0])>100,l+' catalogue');
 assert(e.score(q[1],forceField)>0,l+' shield');
 assert(e.score(q[2],meta[1])>0,l+' missile');
 assert(e.score(q[5],meta[0])>0,l+' revival');
 assert(e.score(q[17],gold)>130,l+' visual');
 assert.equal(e.score(q[1],meta[2]),0,l+' no shield from damage-only effect');
}
assert.equal(e.score('фиолетовый щит с сотами',sections.find(x=>String(x.option.titanTalent)==='0,6')),0);
assert.equal(e.score('щит города',forceField),0);
assert.equal(e.score('щит',meta[3]),0);
assert(sections.some(x=>x.k==='artifacts'&&e.score('ракета',x)>0));
console.log('All 20 languages: catalogue, shield, missile, revival and Gold Bomb aliases passed');

const descriptive=e.additional('ru',{sources:true,roster:[[218103812,100859984],[218103850,100860007]],officer:(_,n)=>String(n)});
const caseMeta=e.decorate([{k:'plane',title:'Mechanical Golem',option:{id:101449732,mode:2}},{k:'plane',title:'EMP Disruptor',option:{id:101449736,mode:2}}]);
for(const l of langs){
 const [bugs,queen,pistol]=e.visualQueries(l);
 assert(e.score(bugs,caseMeta[0])>140,l+' summon');
 assert.equal(e.score(pistol,caseMeta[1]),0,l+' disrupter is not misfire');
 assert(e.score(queen,descriptive.find(x=>x.effectId==='winter-queen'))>140,l+' queen');
 assert.equal(descriptive.filter(x=>e.score(pistol,x)>130).length,2,l+' two causes');
 assert(e.appearanceNotice(pistol,l,descriptive).length>8,l+' warning');
}
assert.equal(e.appearanceNotice('осечка','ru',descriptive),'');
assert(e.appearanceNotice('escudo morado','es',[entry]).includes('Posibles fuentes'));
console.log('20 visual-query locales: golem, Winter Queen, misfire, and caveat');

const audited=e.additional('ru',{sources:true,roster:[[218103812,100859984],[218103850,100860007],[218103841,100859986]],officer:(n,id)=>String(id),
 gear:[[68681756,101515279],[68681741,101515273]],equipment:n=>String(n),awakening:(i,w)=>w+':'+i});
const aircraft=e.decorate([101449736,101449731,101449738].map(id=>({k:'plane',option:{adapter:true,id,mode:2}})));
const pick=id=>[...audited,...aircraft].find(row=>row.skill===id);
assert.equal(audited.filter(x=>x.k==='combatRef'&&!x.modeScope).length,19);
assert.equal(audited.filter(x=>x.option.titanAwakening).length,6);
assert(e.score('ракета бьет самый многочисленный отряд',pick(100859986))>130);
assert.equal(e.score('ракета бьет самый многочисленный отряд',pick(101449731)),0);
assert(e.score('блокирует применение навыков',pick(101449736))>130);
assert.equal(e.score('блокирует применение навыков',pick(100859984)),0);
assert(e.score('ракета по случайным целям',pick(101449731))>130);
assert(e.score('увеличивает вместимость раненых',pick(101515279))>130);
assert(e.score('цепная молния по задней линии',pick(100728843))>130);
assert.equal(e.score('цепная молния по задней линии',pick(101449738)),0);
console.log('Compound descriptions and separation of effects from shared animation terms passed');

const owners=require('../data/effect-source-stats.js');
const modeRows=require('../data/effect-source-modes.js');
assert.equal(owners.filter(r=>r[0]==='artifacts'&&r[2]==='item').length,52);
assert.equal(owners.filter(r=>r[0]==='decorations').length,45);
assert.equal(owners.filter(r=>r[0]==='artifacts'&&r[2]==='set').length,4);
assert.equal(modeRows.length,158);
assert.equal(new Set(modeRows.map(x=>x[0])).size,11);
const byMode=e.additional('ru',{sources:true,titanEquipment:(i,w)=>w+':'+i,titanSkin:(i,w)=>w+':'+i});
assert.equal(byMode.filter(r=>r.option?.titanBonus?.[2]==='equipment').length,24);
assert.equal(byMode.filter(r=>r.option?.titanBonus?.[2]==='skins').length,7);
assert.equal(byMode.filter(r=>r.modeScope).length,158);
const aid=byMode.find(r=>r.title==='Монета возрождения'), temp=byMode.find(r=>r.title==='Временное возрождение');
assert(e.score('возрождение в треугольной войне',aid)>100);
assert.equal(e.score('возрождение в треугольной войне',temp),0);
assert.equal(e.score('возрождение в дуэли доминирования',aid),0);
assert(e.score('возрождение в дуэли доминирования',temp)>100);
assert.match(aid.option.reference.detail,/Один раз за бой/);
assert.match(temp.option.reference.detail,/на одну атаку/);
for(const l of langs){
 const rows=e.additional(l,{sources:true});
 assert.equal(rows.filter(x=>x.modeScope&&x.option.reference.source).length,158,l);
 assert.equal(new Set(rows.filter(x=>x.modeScope).map(x=>x.source)).size,11,l);
}
console.log('Mode-only separation and owner-backed full stat categories verified');

const combat=require('../data/combat-stat-search.js');
const data=require('../data/combat-stat-index.js');
const index=combat.build(data);
const report=(text,lang='ru')=>combat.result(index,combat.resolve(index,text),lang);
assert.equal(fs.readFileSync(require.resolve('../data/combat-stat-index.js'),'utf8'),
 require('../scripts/build-combat-stat-index.cjs'),'Combat index matches game catalogs');

const melee='Снижение урона для войска ближнего боя от бойцов ближнего, дальнего и среднего боя';
const enemyDefense='Понижение защиты врага в дальнем бою';
const reduction=report(melee+' 3,0%');
assert.deepEqual(reduction.rows.map(row=>row.option.id),[84148237,101711875]);
assert.match(reduction.rows[0].description,/Пулемёт · Уровень 20/);
assert.match(reduction.rows[1].description,/У всех артефактов набора 4★/);
assert.match(reduction.note,/нескольких бонусов/);
assert.deepEqual(report(melee+' 0,8%').rows,reduction.rows,'A value equal to an upgrade does not select a source');
assert.deepEqual(report(melee+' 1,8%').rows,reduction.rows);
assert.equal(combat.resolve(index,'Снижение урона, получаемого войсками ближнего боя от войск ближнего, среднего и дальнего боя 3.0%').id,'50397384');

const defense=report(enemyDefense+' 5,2%');
assert.match(defense.rows.find(r=>r.option.id===402653270).description,/Уровень 1 · 1/);
assert.match(defense.rows.find(r=>r.option.id===402653278).description,/Уровень 11 · 3,5/);
assert.equal(defense.rows.filter(r=>r.k==='biolab').length,4);
const extraDefense=defense.rows.filter(r=>r.option.mode===9);
assert.equal(extraDefense.length,11);
assert.equal(extraDefense.filter(r=>r.option.id.at(-1)===218103856).length,1);
for(const [input,id] of [
 ['Понижение атаки врага в дальнем бою 5,2%',50397428],
 ['Уменьшение защиты врага в дальнем бою 5,2%',50397438],
 ['Урон по войскам дальнего боя 5,2%',50397245],
 ['Снижение урона от войск дальнего боя 5,2%',50397335],
 ['Защита в дальнем бою 5,2%',50397277],
 ['Понижение защиты врага в среднем бою 5,2%',50397437],
 ['Атака против дальнего боя 5,2%',50397424],
 ['Reduces defense of enemy long-range troops 5.2%',50397438],
 ['Enemy Long-range Defence Reduction：５．２％',50397438],
 ['٥٫٢٪ خفض دفاع العدو بعيدة المدى',50397438],
 ['Aumento del límite de envío de zombis bioquímicos ٢٬٥٠٠',50462851]
]){
 assert.equal(combat.resolve(index,input)?.id,String(id),input);
}
assert.equal(combat.resolve(index,'Понижение защиты врага в дальнем бою 52').state,'unitMismatch');
assert.equal(combat.resolve(index,'Защита дальнего противника 5,2%').state,'missing');
assert.equal(combat.resolve(index,'Неизвестный бонус к атаке 97').state,'missing');
assert.equal(combat.resolve(index,'Enemy long-range defense reduction 5.2%','triangle').state,'missing');
assert.equal(combat.resolve(index,'щит королевы'),null);
assert.equal(combat.resolve(index,'мэрия'),null);

const candidate=report('Бонус к атаке войск 97');
assert.match(candidate.title,/Возможное совпадение.*Дополнительная атака/);
assert.match(candidate.note,/не подтверждена/);
assert.deepEqual(candidate.rows,[]);
assert.deepEqual(report('Бонус к атаке войск 97%').rows,[]);
const absolute=report('Дополнительная атака × численность войск 97');
assert.match(absolute.note,/Абсолютная величина/);
assert(absolute.rows.length>1);
assert(absolute.rows.every(row=>!row.description.includes('%')));
assert.deepEqual(report('Дополнительная атака × численность войск 97%').rows,[]);

for(const locale of langs){
 assert.equal(Object.values(combat.words[locale]).length,25);
 for(const id of [50397384,50397438]){
  const names=data.stats[id].labels;
  const name=(names[locale] || (locale==='ka' ? names.en : []))[0];
  assert.equal(combat.resolve(index,name+' 5,2%')?.id,String(id),locale+' '+name);
  const output=report(name+' 5,2%',locale);
  assert.equal(output.title,name);
  assert(output.rows.every(row=>row.title&&row.description&&!row.description.includes('undefined')));
 }
}
const sourceSections=new Set();
for(const [id,stat] of Object.entries(data.stats)){
 for(const source of stat.sources){
  assert(stat.labels.en?.length,id+' verified label');
  assert(source.gate.length&&source.scope);
  assert(source.last===undefined||Number.isFinite(source.first));
  const target=data.targets[source.target];
  assert(target?.option?.adapter||target?.option?.titanBonus,id+' concrete target');
  sourceSections.add(target.k);
 }
}
assert.deepEqual([...sourceSections].sort(),['artifacts','biolab','commander','decorations','island','officer','plane','tech','titan']);
assert(data.stats[50462871].sources.every(s=>s.scope==='crossServer'));
const timed=report('Атака титанов и самолёта 3%');
assert.match(timed.note,/первые 20 секунд боя/);
assert.deepEqual(timed.rows.map(row=>row.option.id),[101711878]);
assert(!report('Атака войск 3%').rows.some(row=>row.option.id===101711878));
console.log('Report identities, units, source gates, 9 sections and the 20 locale dictionaries passed');
