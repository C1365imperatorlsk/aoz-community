/* Rebuild from the catalogs shipped by Hub: node scripts/build-combat-stat-index.cjs */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const json = file => JSON.parse(read(file));
const embedded = (file, id) => JSON.parse(read(file).match(
  new RegExp('<script\\b[^>]*id="' + id + '"[^>]*>([\\s\\S]*?)</script>'))[1]);
const context = vm.createContext({ lang: () => 'en' });

for (const file of [
  'hub-locales', 'city-import-details', 'city-import-ka', 'tactical-search-index', 'plane-development', 'plane-ui',
  'officer-planner', 'officer-equipment', 'officer-equipment-ui', 'officer-learnable', 'officer-extra-stats', 'expansion/updates/copy',
  'island-source', 'island-names', 'island-locales', 'island-core',
  'technology-data', 'technology-locales', 'technology-core', 'commander-data'
]) vm.runInContext(read('data/' + file + '.js'), context, { filename: file });

const game = vm.runInContext(`({
  HubUpdateCopy, HubLocales, CityImportDetails, CityImportGeorgianCopy, aozSearchCatalog, planeDevelopmentData, planeNames, planeIds,
  planeAttributes, planeAttributeIds, officerSource, officerAuditData, officerExtraStats,
  officerEquipmentData, officerEquipmentNames, officerEquipmentSkillNames, officerEquipmentWords,
  officerLearnableData, officerLearnableEffects1724,
  officerLocalizedNames, officerAuditLabel, islandSource, islandAdditionalNames, islandRussianNames, islandExtraNames,
  islandSetNames, IslandCore, TechnologyCore, technologyData, technologyEffectNames, techEffectAliases, techEffectName, techWords,
  AOZCommanderData
})`, context);

const locales = game.HubLocales.supported;
const hubTranslations = embedded('index.html', 'localPreviewCopy');
for(const [id, pack] of Object.entries(hubTranslations))game.HubUpdateCopy.extend(id,pack.tables);
const artifacts = json('collections/artifacts.json');
const artifactProgress = json('collections/artifact-progression.json');
const {localizedSet} = require('../collections/artifact-set-copy.mjs');
const artifactPacks = Object.fromEntries(Object.keys(hubTranslations).map(lang =>
  [lang, json('collections/pack.' + lang + '.json')]));
const artifactHans = json('localization/drafts/zh-Hans/artifacts.json');
const decorations = json('decorations/decorations.json');
const decorationPacks = Object.fromEntries(Object.keys(hubTranslations).map(lang =>
  [lang, json('decorations/pack.' + lang + '.json')]));
const decorationHans = JSON.parse(read('decorations/zh-hans.mjs').match(/const draft\s*=\s*(\{[\s\S]*?\n\});/)[1]).itemNames;
const bio = embedded('biolab-preview.html', 'data');
const bioLocales = { ...bio.ui, 'zh-hans': JSON.parse(read('biolab-preview.html').match(/D\.ui\['zh-hans'\]=(\{.*?\});/)[1]) };
for (const lang of Object.keys(hubTranslations)) bioLocales[lang] = embedded('biolab-preview.' + lang + '.html', 'data').ui[lang];
const island = game.islandSource;

const byLanguage = get => Object.fromEntries(locales.flatMap(lang => {
  const label = get(lang);
  return typeof label === 'string' && label.trim() ? [[lang, label]] : [];
}));
const uiTable = (key, table, lang) => hubTranslations[lang]?.tables?.[key] || table[lang];
const pairs = list => Array.from({length: (list?.length || 0) / 2}, (_, i) => list.slice(i * 2, i * 2 + 2));
const details = new Map(game.CityImportDetails.stats.map(stat => [stat.id, stat]));

const stats = {};
const verifiedIds = new Set();
function labels(id, names) {
  const list = stats[id].labels;
  for (const [lang, label] of Object.entries(names)) {
    const words = list[lang] ??= [];
    if (!words.includes(label)) words.push(label);
  }
}
function define(id, unit, reportId, scope) {
  verifiedIds.add(id);
  stats[id] = {unit, labels: {}, sources: []};
  if (scope) stats[id].scope = scope;
  if (reportId) {
    labels(id, details.get(reportId).labels);
    const displayName = game.CityImportGeorgianCopy.stats[reportId];
    if (displayName) labels(id, {ka: displayName});
  }
}
function percentIds(ids) {
  for (const id of ids) if (!verifiedIds.has(id)) define(id, 'percent');
}

for (const [i, range] of ['melee', 'mid', 'long'].entries()) {
  for (const [id, stat] of [[50397213 + 2*i, 'attack'], [50397214 + 2*i, 'hp'], [50397275 + i, 'defense']]) {
    define(id, 'percent', 'troop.' + range + '.' + stat);
  }
  define(50397422 + i, 'percent', 'troop.' + range + '.attackAgainst');
  define(50397426 + i, 'percent', 'troop.' + range + '.enemyAttackReduction');
  define(50397436 + i, 'percent', 'troop.' + range + '.enemyDefenseReduction');
}
for (const [id, report] of [
  [50397335, 'damage.long.receivedReduction'], [50397336, 'damage.mid.receivedReduction'],
  [50397337, 'damage.melee.receivedReduction'], [50397460, 'damage.titan.receivedReduction'],
  [50397510, 'damage.aircraft.receivedReduction'], [50397459, 'damage.titan.increase'],
  [50397353, 'biochemical.attack'], [50397354, 'biochemical.hp'], [50397355, 'biochemical.defense'],
  [50397425, 'biochemical.attackAgainst'], [50397429, 'biochemical.enemyAttackReduction'],
  [50397439, 'biochemical.enemyDefenseReduction'], [50397221, 'march.speed'],
  [50397205, 'training.speed'], [50397207, 'hospital.healingSpeed'],
  [50397351, 'biochemical.trainingSpeed']
]) define(id, 'percent', report);
for (const [id, report] of [
  [50397381, 'crossServer.biochemical.attack'], [50397382, 'crossServer.biochemical.defense'],
  [50397383, 'crossServer.biochemical.hp']
]) define(id, 'percent', report, 'crossServer');

percentIds([50397245,50397246,50397247,50397254,50397255,50397262,50397267,50397269,50397279,
  50397283,50397285,50397286,50397325,50397327,50397332,50397333,
  50397350,50397362,50397384,50397430,50397450,50397493,50397513]);
for (const id of [50462733,50462735,50462755,50462802,50462805,50462806,50462807,50462851,
  50462864,50462865,50462867,50462868,50462870,50462873,50462874,50462916,50462917,50462918,
  50462919,50462920,50462930,50462937,50462940]) define(id, 'absolute');
define(50462871, 'absolute', 'march.crossServerCapacity', 'crossServer');
define(50397512, 'percent', null, 'timed');
labels(50397512, byLanguage(lang=>localizedSet(101711878,lang).groups.find(group=>group.ids.includes(50397512))?.label));
stats[50397512].meaning=byLanguage(lang=>localizedSet(101711878,lang).description);

const meleeReduction = {
  ru: 'Снижение урона для войска ближнего боя от бойцов ближнего, дальнего и среднего боя',
  en: 'Melee Troops Damage Taken Reduction from Melee, Mid-Range, and Long-Range Troops',
  es: 'Reducción del daño recibido por las tropas cuerpo a cuerpo de tropas cuerpo a cuerpo, de alcance medio y de largo alcance',
  vi: 'Giảm sát thương mà quân cận chiến nhận từ quân cận chiến, tầm trung và tầm xa',
  ar: 'خفض الضرر الذي تتلقاه القوات قريبة المدى من القوات قريبة ومتوسطة وبعيدة المدى',
  zh: '近程部隊受到近程、中程及遠程部隊的傷害降低',
  'zh-hans': '近程部队受到近程、中程及远程部队的伤害降低',
  hr: 'Smanjenje štete koju bliske postrojbe primaju od bliskih postrojbi i postrojbi srednjeg i dugog dometa',
  it: 'Riduzione dei danni subiti dalle truppe corpo a corpo da parte di truppe corpo a corpo, a medio e lungo raggio',
  pt: 'Redução de dano recebido por tropas de curto alcance de tropas de curto, médio e longo alcance',
  de: 'Schadensreduktion für Nahkampftruppen gegen Nahkampf-, Mittel- und Fernkampftruppen',
  nl: 'Minder ontvangen schade voor mêleetroepen door mêlee-, midden- en langeafstandstroepen',
  fr: 'Réduction des dégâts subis par les troupes de mêlée face aux troupes de mêlée, à moyenne et à longue portée',
  ja: '近距離部隊が近距離・中距離・長距離部隊から受けるダメージ減少',
  ko: '근거리 부대가 근거리·중거리·원거리 부대에게 받는 피해 감소',
  th: 'ลดความเสียหายที่กองทัพระยะใกล้ได้รับจากกองทัพระยะใกล้ ระยะกลาง และระยะไกล',
  tr: 'Yakın menzilli birliklerin yakın, orta ve uzun menzilli birliklerden aldığı hasarda azalma',
  pl: 'Zmniejszenie obrażeń otrzymywanych przez wojska walczące wręcz od wojsk bliskiego, średniego i dalekiego zasięgu',
  ms: 'Pengurangan kerosakan yang diterima tentera jarak dekat daripada tentera jarak dekat, sederhana dan jauh',
  id: 'Pengurangan damage yang diterima pasukan jarak dekat dari pasukan jarak dekat, menengah, dan jauh'
};
labels(50397384, meleeReduction);
labels(50397384, {ka: 'ახლო მანძილის ჯარის მიერ ახლო, საშუალო და შორი მანძილის ჯარისგან მიღებული ზიანის შემცირება'});
labels(50397384, {ru: 'Снижение урона для войска ближнего боя от бойцов ближнего, среднего и дальнего боя'});
labels(50397384, {en: 'Reduces damage taken by melee troops from melee, mid-range and long-range troops'});
// These names have a distinct object/direction in the game. Avoid aliases that
// drop "enemy", "against", or the receiving troop type.
const shortRussian = {
  50397245: ['Урон по войскам дальнего боя', 'Повышение урона по войскам дальнего боя'],
  50397246: ['Урон по войскам среднего боя', 'Повышение урона по войскам среднего боя'],
  50397247: ['Урон по войскам ближнего боя', 'Повышение урона по войскам ближнего боя'],
  50397254: ['Атака войск', 'Атака всех войск'],
  50397255: ['Здоровье войск', 'Здоровье всех войск'],
  50397279: ['Защита войск', 'Защита всех войск'],
  50397335: ['Снижение урона от войск дальнего боя'],
  50397336: ['Снижение урона от войск среднего боя'],
  50397337: ['Снижение урона от войск ближнего боя'],
  50397430: ['Снижение атаки войск врага'],
  50397438: ['Снижение защиты вражеских войск дальнего боя', 'Понижение защиты дальнего боя противника'],
  50397513: ['Снижение защиты войск врага']
};
for (const [id, aliases] of Object.entries(shortRussian)) for (const ru of aliases) labels(id, {ru});
for (const [i, [range,caseForm]] of [['ближнего','ближнем'],['среднего','среднем'],['дальнего','дальнем']].entries()) {
  for (const [offset,property] of [[50397426,'атаки'],[50397436,'защиты']]) {
    labels(offset+i,{ru:'Снижение '+property+' войск '+range+' боя противника'});
    labels(offset+i,{ru:'Снижение '+property+' противника в '+caseForm+' бою'});
    labels(offset+i,{ru:'Уменьшение '+property+' врага в '+caseForm+' бою'});
  }
}
labels(50397384,{ru:'Снижение урона, получаемого войсками ближнего боя от войск ближнего, среднего и дальнего боя'});
labels(50397438, {en: 'Reduces defense of enemy long-range troops'});
labels(50397254, {en: 'Troop attack', ka: 'ჯარის შეტევა'});
labels(50397255, {en: 'Troop HP', ka: 'ჯარის სიცოცხლის ქულები'});
labels(50397279, {en: 'Troop defense', ka: 'ჯარის დაცვა'});

// Target routes and titles are stored once. Each effect links to a target and
// records its first unlock and the verified values at the first and last steps.
const targets = [];
const titles = [];
const titleKeys = new Map();
const targetKeys = new Map();
function target(k, option, names, titleKind, owner) {
  const key = JSON.stringify([k, option]);
  if (!targetKeys.has(key)) {
    let title;
    if (names) {
      const titleKey = JSON.stringify(names);
      if (!titleKeys.has(titleKey)) {
        titleKeys.set(titleKey,titles.length);
        titles.push(names);
      }
      title = titleKeys.get(titleKey);
    }
    targetKeys.set(key, targets.length);
    targets.push({k, option, ...(title !== undefined && {title}), ...(titleKind && {titleKind}), ...(owner && {owner})});
  }
  return targetKeys.get(key);
}
const convert = (id, value) => stats[id].unit === 'percent' ? value / 10 : value;
function collect(targetIndex, steps, scope = 'passive') {
  const firstLast = new Map();
  for (const [gate, effects] of steps) for (const [id, value] of effects) {
    if (!verifiedIds.has(+id) || !Number.isFinite(value) || value <= 0) continue;
    const amount = convert(id, value);
    if (!firstLast.has(id)) firstLast.set(id, [gate, amount, amount]);
    else firstLast.get(id)[2] = amount;
  }
  for (const [id, [gate, first, last]] of firstLast) {
    stats[id].sources.push({target:targetIndex, gate, scope:stats[id].scope || scope, first,
      ...(last !== first && {last})});
  }
}
function eligibleSteps(steps) {
  return steps.some(([,effects]) => effects.some(([id,value]) => verifiedIds.has(+id) && value > 0));
}
function add(k, option, titles, steps, scope, titleKind) {
  if (eligibleSteps(steps)) collect(target(k, option, titles, titleKind), steps, scope);
}
const adapter = (id, mode) => mode === undefined ? {adapter:true,id} : {adapter:true,id,mode};

const {meta,series} = game.planeDevelopmentData;
const planeName = (id, lang) => uiTable('planeNames', game.planeNames, lang)?.[game.planeIds.indexOf(id)];
const planeTitles = id => byLanguage(lang => planeName(id, lang));
for (const [kind, mode] of [['sk',2],['es',4]]) {
  for (const row of meta[kind]) {
    const [id,parent,unlock,,,,attrs] = row;
    const gate = kind === 'es' ? ['component',unlock,parent] : ['evolution',parent,unlock];
    const steps = (attrs[0] ? series[attrs[0][1]] : []).map((_,i) => [
      gate, attrs.map(([gid,index]) => [gid,series[index][i]])
    ]);
    add('plane', adapter(id,mode), planeTitles(id), steps);
  }
}
for (const [id,,,,,bonuses] of meta.skin) {
  add('plane', adapter(id,5), planeTitles(id), bonuses.map(([stars,gid,value]) => [['stars',stars],[[gid,value]]]));
}

// These Titan equipment bonuses share the exact troop/target semantics of
// these IDs. Mode-dependent talent parameters remain in the effect catalog.
const titanUi = read('data/titan-talents/empress-planner.js');
vm.runInContext(titanUi, context, {filename:'empress-planner.js'});
const titan = vm.runInContext('({edEquipStat,msEffectRows,edWords,msNames,teEquipNames:teComponentName})', context);
const hub = read('index.html');
const titanCopy = JSON.parse(hub.match(/^const titanCopy=(\{.*?\});/m)[1]);
const titanOwners = JSON.parse(hub.match(/^const empressCopy=(\{.*?\});/m)[1]);
// Reuse the actual localized Titan UI for the four targeted attributes only.
const localizedTitanCopy = {...titanCopy};
localizedTitanCopy.ka = JSON.parse(hub.match(/^titanCopy\.ka=(\{[^\n]*\});/m)[1]);
titanOwners.ka = JSON.parse(hub.match(/^empressCopy\.ka=(\{[^\n]*\});/m)[1]);
for (const lang of ['zh','hr','it']) {
  localizedTitanCopy[lang] = JSON.parse(hub.match(new RegExp('^titanCopy\\.'+lang+'=(\\{.*?\\});','m'))[1]);
}
localizedTitanCopy['zh-hans'] = JSON.parse(hub.match(/titanCopy\['zh-hans'\]=(\{.*?\});/m)[1]);
const titanStatWords = lang => hubTranslations[lang]?.tables.titanCopy ||
  {...localizedTitanCopy[lang], ...titanOwners[lang]};
const planeStages = JSON.parse(hub.match(/,words=(\{"ru":\["Уровень самол.та".*?\}),root=/)[1]);
planeStages.ka = JSON.parse(hub.match(/^words\.ka=(\[[^\n]*\]);/m)[1]);
const equipmentNames = (who,i) => byLanguage(lang => {
  context.aozPreviewTables = hubTranslations[lang]?.tables;
  context.lang = () => lang;
  const w = hubTranslations[lang]?.tables.titanCopy || titanCopy[lang] || titanCopy.en;
  const ed = uiTable('edWords',titan.edWords,lang) || titan.edWords.en;
  const relevant = [0,1,4,5].includes(i);
  const ownWords = relevant ? titanStatWords(lang) : w;
  const owner = relevant ? ownWords[who?'female':'male'] :
    titanOwners[lang]?.[who?'female':'male'] || w[who?'female':'male'];
  const part = who ? ed[34+Math.floor(i/4)] : (uiTable('msNames',titan.msNames,lang) || titan.msNames.en)[23+Math.floor(i/4)];
  const piece = relevant && !who ? (i%4===0 ? ownWords.attack : ownWords.hp+' / '+ownWords.def) :
    titan.teEquipNames(!who,i,lang,{...w,attack:w.atk || w.attack || ed[16]});
  return [owner,part,piece].filter(Boolean).join(' · ');
});
for (const who of [0,1]) {
  const standard = [[2,[50397254]],[3,[50397279,50397255]]];
  const mappings = who ? [...standard,[0,[50462868]],[1,[50462867]],[4,[50462868]],[5,[50462867]]]
                       : [...standard,[0,[50462865]],[1,[50462864]],[4,[50462865]],[5,[50462864]],[6,[50397427]],[7,[50397428]],[10,[50397246]]];
  for (const [i,ids] of mappings) {
    const value = n => {
      if (who) return titan.edEquipStat(i,n)[0][1];
      return titan.msEffectRows('equipment',i,n,0,{},'en')[0][1];
    };
    add('titan', {titanBonus:[who,i,'equipment']}, equipmentNames(who,i),
      [1,30].map(n => [['level',n],ids.map(id => [id,stats[id].unit === 'percent' ? Math.round(value(n)*10) : value(n)])]),
      'titan');
  }
}
context.aozPreviewTables = undefined;
context.lang = () => 'en';

const roster = game.officerSource.roster;
const officerNames = (kind, i) => byLanguage(lang => {
  return uiTable('officerLocalizedNames', game.officerLocalizedNames, lang)?.[kind]?.[i];
});
for (const row of roster) {
  const owner = row[0], skill = row[6];
  const audit = game.officerAuditData.basic.find(r => r[0] === skill);
  if (!audit) continue;
  const ids = audit[1].filter(id => verifiedIds.has(id));
  if (!ids.length) continue;
  const destination = target('officer', adapter(owner,'basic'),
    officerNames(2,game.officerSource.basic.findIndex(r => r[0] === skill)), undefined, row[1]);
  for (const id of ids) stats[id].sources.push({target:destination, gate:['basic'], scope:stats[id].scope||'officer'});
}
const gear = game.officerEquipmentData;
const gearName = (item,lang) => uiTable('officerEquipmentNames', game.officerEquipmentNames, lang)?.[
  item.id - 68681730] || (lang === 'en' ? item.name : '');
for (const item of gear.eq) {
  add('officer', adapter(item.id,7), byLanguage(lang=>gearName(item,lang)),
    item.levels.map(row => [['level',row[0]],row[6]]), 'officer');
  for (const skill of gear.skills) {
    const firstLevel = item.levels.find(row => row[5].includes(skill.id));
    if (!firstLevel) continue;
    const titles = byLanguage(lang => {
      const name = uiTable('officerEquipmentSkillNames',game.officerEquipmentSkillNames,lang)?.[skill.id-101515266];
      return name && gearName(item,lang) ? name+' · '+gearName(item,lang) : '';
    });
    const maxSkill = item.levels.at(-1)[4];
    const steps = skill.levels.filter(row=>row[0]<=maxSkill).map(row=>[['gear',firstLevel[0]],pairs(row[4])]);
    add('officer', adapter([item.id,skill.id],8), titles, steps, 'officer');
  }
}
for (const [i,[id]] of game.officerSource.skins.entries()) {
  const audited = game.officerAuditData.skins.find(row=>row[0]===id);
  if (!audited) continue;
  add('officer', adapter(id,5), officerNames(1,i), audited[1].map(([level,values])=>
    [level===0?['activation']:['level',level],values]), 'officer');
}
const learnable = game.officerLearnableData;
for (const [i, [skill,group,available]] of learnable.rows.entries()) {
  const id = game.officerLearnableEffects1724[i];
  if (!verifiedIds.has(id)) continue;
  for (const owner of roster) {
    const allowed = learnable.map.find(r => r[0] === owner[0])?.[1] || [];
    if (!(allowed.length ? allowed.includes(skill) : owner[3] === group && available > 0)) continue;
    const titles = byLanguage(lang => uiTable('officerLearnableData.labels', learnable.labels, lang)?.[i]);
    const destination = target('officer', adapter([owner[0],skill],10), titles, undefined, owner[1]);
    stats[id].sources.push({target:destination, gate:['learn'], scope:stats[id].scope||'officer'});
  }
}
const extraGroups = Map.groupBy(game.officerExtraStats, row => row[1]);
for (const [group, variants] of extraGroups) {
  const id = variants[0][2];
  const eligible = learnable.map.filter(row => row[2].includes(group));
  if (!verifiedIds.has(id) || !eligible.length || variants.some(row => row[2] !== id)) continue;
    const variant = variants[0];
  for (const [officerId] of eligible) {
    const name = roster.find(r => r[0] === officerId)?.[1];
    if (!name) continue;
    const destination = target('officer', adapter([group,variant[0],officerId],9), undefined, 'extra', name);
    stats[id].sources.push({target:destination, gate:['slots',5], scope:stats[id].scope||'officer',
      first:convert(id,variant[6][0]), last:convert(id,variant[6].at(-1))});
  }
}

const islandLabel = (id, lang) => game.islandAdditionalNames[id]?.[lang] || hubTranslations[lang]?.tables.islandNames['n'+id] ||
  (lang === 'ru' ? game.islandRussianNames[id] : lang === 'en' ?
    island.names['n'+id]?.replace(/\\'/g,"'") : game.islandExtraNames[lang]?.[id]);
for (const item of island.deco) {
  const steps = item.rows.map((row, i) => {
    const value = item.type === 'land' ? game.IslandCore.landAt(item,i) : game.IslandCore.rawAt(item.rows,i);
    return [['level',row.lv + 1], Object.entries(value.base).concat(Object.entries(value.extra), Object.entries(value.special))];
  });
  add('island', adapter(item.id), byLanguage(l => islandLabel(item.id,l)), steps);
  if (item.setRows.length) {
    const names = byLanguage(lang => game.islandSetNames[lang]?.[item.set-1]);
    add('island', adapter(item.set,'set'), names,
      item.setRows.map((row,i) => [['setLevel',i+1],pairs(row.e)]));
  }
}
for (const [id, rows] of Object.entries(island.dock)) {
  const steps = rows.map((row,i) => {
    const {normal,extra} = game.IslandCore.dockAt(rows,i);
    return [['level',row.lv+1],Object.entries(normal).concat(Object.entries(extra))];
  });
  add('island', adapter(+id), byLanguage(l => islandLabel(id,l)), steps);
}

for (const [type, list, prefix] of [['item',artifacts.artifacts,'artifactNames'],['set',artifacts.sets,'setNames']]) {
  for (const item of list) {
    const titles = byLanguage(lang => artifactPacks[lang]?.[prefix][item.id] ||
      (lang === 'zh-hans' ? artifactHans[prefix]?.[item.id] :
        lang === 'ru' ? item.ru : lang === 'en' ? item.name : ''));
    const rows = (type === 'set' ? artifactProgress.sets : artifactProgress.rows)[item.id];
    const steps = rows.map(row => [type === 'set' ? ['setStars',row[0]] :
      ['artifact',row[0],row[1],row[1] ? rows.filter(r=>r[0]===row[0]).length : 0], row.at(-1).filter(([id]) =>
        artifactProgress.effects[id]?.[1] === (stats[id]?.unit === 'percent' ? 'ratio' : 'count'))]);
    add('artifacts', adapter(item.id,{type}), titles, steps);
  }
}

// City decorations currently store names rather than game IDs. Only these
// links have the same unit and direction as their ID-bearing counterparts.
const decorationIds = {
  'Атака войск':50397254, 'Защита войск':50397279, 'Здоровье войск':50397255,
  'Урон по войскам ближнего боя':50397247, 'Урон по войскам среднего боя':50397246,
  'Урон по войскам дальнего боя':50397245, 'Атака против войск ближнего боя':50397422,
  'Атака против войск среднего боя':50397423, 'Атака против войск дальнего боя':50397424,
  'Снижение атаки войск врага':50397430, 'Снижение защиты войск врага':50397513,
  'Снижение урона от войск среднего боя':50397336, 'Снижение урона от войск дальнего боя':50397335,
  'Снижение атаки войск врага в среднем бою':50397427, 'Снижение атаки войск врага в дальнем бою':50397428,
  'Бонусный лимит походных единиц':50462870, 'Лимит войск в кросс-серверном бою':50462871,
  'Лимит отправляемых биозомби':50462851
};
for (const item of decorations.items) {
  const names = byLanguage(lang => item.names?.[lang] || decorationPacks[lang]?.itemNames[item.id] ||
    (lang === 'zh-hans' ? decorationHans[item.id] : lang === 'ru' ? item.name : lang === 'en' ? item.en : ''));
  const steps = item.levels.map(row => [['level',row.level], [...row.effects,...row.unlocked].flatMap(effect => {
    const id = effect.id ?? decorationIds[effect.name];
    return id && effect.unit === (stats[id].unit === 'percent' ? '%' : '') ?
      [[id,stats[id].unit === 'percent' ? Math.round(effect.value*10) : effect.value]] : [];
  })]);
  add('decorations', adapter(item.id,{type:'city',en:item.en}), names, steps);
}

function searchNames(s, slot, index, surface) {
  return byLanguage(lang => hubTranslations[lang]?.surfaces[surface]?.[index] ||
    s[slot][game.aozSearchCatalog.langs.indexOf(lang)]);
}
const bioById = new Map(game.aozSearchCatalog.bio.map((row,i) => [row[2],searchNames(row,3,i,'bio')]));
for (const branch of bio.branches) {
  const titles = bioById.get(branch.id);
  add('biolab', adapter([branch.pet,'potential',branch.id]), titles,
    branch.rows.map((r,i) => [['trust',i+1,r[2]],pairs(r[4])]),'biolab');
}
for (const [i,node] of bio.genes.entries()) {
  add('biolab', adapter([null,'genes',null],{node:i+1}), undefined,
    [[['node',i+1],pairs(node.es)]], 'passive', 'gene');
}

const technologyNames = new Map(game.aozSearchCatalog.tech.map((row,i) => [row[0],searchNames(row,1,row[0],'tech')]));
for (const tech of game.technologyData) {
  const steps = tech.rows.map((r,i) => {
    const {id,value} = game.TechnologyCore.calc(tech,i,i+1).after;
    const requirements = pairs(r.pre_t).map(([key,level]) => [key,level+1]);
    const buildings = pairs(r.pre_b).map(([key,level]) => [key,level+1]);
    const gate = r.mdl ? ['allianceLevel',i+1,r.mdl] : ['research',i+1,requirements,buildings];
    return [gate, [[id,value]]];
  });
  add('tech', adapter(tech.id), technologyNames.get(tech.id), steps, tech.group==='alliance'?'alliance':'passive');
}

const badgeNames = {
  ru:['Храбрость','Верность','Прожорливость','Ярость','Страж','Штурм','Справедливость','Стойкость','Комендант'],
  zh:['勇氣','忠誠','貪食','狂熱','守護','突襲','正義','堅毅','指揮官'],
  'zh-hans':['勇气','忠诚','贪食','狂热','守护','突袭','正义','坚毅','指挥官']
};
for (const [i,badge] of game.AOZCommanderData.badges.entries()) {
  add('commander', adapter(badge.id), byLanguage(lang => badgeNames[lang]?.[i] || (lang === 'en' ? badge.name : '')),
    badge.levels.map(r => [['level',r.to],Object.entries(r.stats)]));
}

// Use translations anchored to the same ID, never infer an ID from a similar
// name in an unrelated section. Source-less labels are kept for known reports.
const bioKeys = JSON.parse(read('biolab-preview.html').match(/const effects=(\{.*?\});/)[1]
  .replace(/(\d+):/g,'"$1":').replaceAll("'",'"'));
const localizedArtifactEffects = Object.fromEntries(Object.entries(artifactPacks).map(([k,v]) => [k,v.effectNames]));
localizedArtifactEffects['zh-hans'] = artifactHans.effectNames;
const ruArtifactEffects = vm.runInContext('(' + read('collections/artifacts-locales.mjs').match(/ruEffects\s*=\s*(\{[^\n]+\});/)[1] + ')', context);
for (const id of verifiedIds) {
  if (id===50397512) continue;
  const planeIndex = game.planeAttributeIds.indexOf(id);
  // The shorter aircraft label omits the attacking troop types.
  const plane = lang => id === 50397384 ? undefined : uiTable('planeAttributes',game.planeAttributes,lang)?.[planeIndex];
  labels(id, byLanguage(lang => plane(lang) || islandLabel(id,lang) ||
    localizedArtifactEffects[lang]?.[id] || (lang === 'ru' ? ruArtifactEffects[id] : lang === 'en' ? artifactProgress.effects[id]?.[0] : '') ||
    bioLocales[lang]?.[bioKeys[id]]));
  labels(id, byLanguage(lang => islandLabel(id,lang)));
  labels(id, byLanguage(lang => localizedArtifactEffects[lang]?.[id] ||
    (lang === 'en' ? artifactProgress.effects[id]?.[0] : lang === 'ru' ? ruArtifactEffects[id] : '')));
  labels(id, byLanguage(lang => bioLocales[lang]?.[bioKeys[id]]));
  const technologyEffect = game.technologyEffectNames[id];
  if (technologyEffect) labels(id, byLanguage(lang => {
    const pack = hubTranslations[lang]?.technology;
    return pack?.techEffectTranslations[technologyEffect] ||
      pack?.techNames[game.techEffectAliases[technologyEffect] || technologyEffect] ||
      game.techEffectName(id,lang);
  }));
  labels(id, byLanguage(lang => {
    context.aozPreviewTables = hubTranslations[lang]?.tables;
    const name = game.officerAuditLabel(id,lang);
    return name && !name.includes('#'+id) ? name : '';
  }));
}
for (const [name,id] of Object.entries(decorationIds)) {
  labels(id,{ru:name});
  labels(id,byLanguage(l=>decorationPacks[l]?.effectNames[name]));
}

for (const [id, report] of [[50462851,'biochemical.marchCapacity']]) {
  for (const [lang,label] of Object.entries(details.get(report).labels)) {
    stats[id].labels[lang] = [label,...(stats[id].labels[lang]||[]).filter(word=>word!==label)];
  }
}
// Localized Hub search aliases, not assertions about the exact in-game report text.
const missingTitanLanguages = ['ru','es','vi','ar','zh','hr','it','pt'];
for (const lang of missingTitanLanguages) {
  const w = titanStatWords(lang);
  const ed = uiTable('edWords',titan.edWords,lang);
  if (!w?.male || !w.hp || !w.attack || !ed?.[16] || !ed?.[17]) throw Error('Missing Titan UI terms: '+lang);
  labels(50462864,{[lang]:w.male+' · '+w.hp});
  labels(50462865,{[lang]:w.male+' · '+w.attack});
  labels(50462867,{[lang]:ed[17]});
  labels(50462868,{[lang]:ed[16]});
}
function primaryLabel(id,lang,label) {
  if (!label?.trim()) throw Error('Missing label '+id+' / '+lang);
  stats[id].labels[lang] = [label,...(stats[id].labels[lang]||[]).filter(v=>v!==label)];
}
primaryLabel(50462864,'ru','Здоровье Источника духа');
primaryLabel(50462865,'ru','Атака Источника духа');
// Retain existing aliases; additional exact strings from the checked game versions.
for (const [id,ms] of [[50462864,'Nyawa Dewa meningkat'],[50462865,'Serangan Dewa meningkat'],
  [50462867,'Nyawa Ratu meningkat'],[50462868,'Serangan Ratu meningkat']]) labels(id,{ms});
primaryLabel(50397350,'en','Biochemical Hospital Wounded Ratio');
primaryLabel(50397350,'ms','Kadar Kecederaan Hospital Biokimia');
// Qualify ambiguous wound-ratio names with the existing localized character name.
// Never force a generic report label to resolve to a different stat.
for (const lang of locales) {
  if (lang==='en'||lang==='ms') continue;
  const u = bioLocales[lang];
  if (!u?.lucy || !u.wounded) throw Error('Missing treatment UI terms: '+lang);
  const label = u.lucy+' · '+u.wounded;
  if (lang==='ru') labels(50397350,{ru:label});
  else primaryLabel(50397350,lang,label);
}
// Treatment levels store cumulative values in tenths of a percentage point.
// Only index the requested ID, not every unrelated effect on the same row.
const lucyHealth = bio.pets[201326762].health;
const treatmentNames = byLanguage(lang => {
  const u = bioLocales[lang];
  if (!u?.lucy || !u.health) throw Error('Missing treatment title: '+lang);
  return u.lucy+' · '+u.health;
});
add('biolab', adapter([201326762,'health',null]), treatmentNames,
  lucyHealth.map(([stage,,effects]) => [['level',stage],pairs(effects).filter(([id])=>id===50397350)]));

const lookup = {plane:Object.fromEntries(meta.eq.map(([id])=>[id,planeTitles(id)])),
  technology:Object.fromEntries(technologyNames),
  technologyLabels:Object.fromEntries(['academy','garage','building','allianceThreshold'].map(key => [key,
    byLanguage(lang => hubTranslations[lang]?.technology.words[key] || game.techWords[lang]?.[key])])),
  officerGearLevel:byLanguage(lang=>uiTable('officerEquipmentWords',game.officerEquipmentWords,lang)?.[18]),
  planeStage:byLanguage(lang => hubTranslations[lang]?.tables.warplaneBase[6] || planeStages[lang]?.[6])};
const data = {stats,targets,titles,lookup};
const output = '/* Generated by scripts/build-combat-stat-index.cjs. */\nconst AOZCombatStats = '+
  JSON.stringify(data)+';\nif (typeof module !== "undefined") module.exports = AOZCombatStats;\n';
const file = 'data/combat-stat-index.js';
if (require.main === module) {
  if (process.argv.includes('--check')) {
    if (output !== read(file)) throw Error(file + ' is out of date');
  } else {
    fs.writeFileSync(path.join(root,file),output);
  }
}
module.exports = output;
