import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../../../scripts/localization/package.json',import.meta.url));
const ts=require(process.env.AOZ_TYPESCRIPT || 'typescript');
import {fileURLToPath} from 'node:url';
import {inventory} from '../../../scripts/localization/inventory.cjs';
import {labels} from '../../../decorations/locales.mjs';
import {words} from '../../../collections/artifacts-locales.mjs';

export function sources(){
  const root=fileURLToPath(new URL('../../../',import.meta.url));
  const read=f=>fs.readFileSync(root+f,'utf8');
  const json=f=>JSON.parse(read(f));
  const rows={};
  const add=(f,k,v)=>{if(typeof v==='string' && v.trim())(rows[f]??={})[k]=v;};
  const dict=(f,k,obj)=>Object.entries(obj).forEach(([key,v])=>add(f,k+'.'+key,v));
  const evaluate=(code,expr)=>vm.runInNewContext(code+'\n;('+expr+')',{}, {timeout:2000});
  for(const {file,id,values} of inventory(root).rows){
    if(file==='data/city-import-details.js'||file.endsWith('providers.ts'))continue;
    const anchor=id.slice(file.length+2).replace(/(AOZEditorExtrasWords|iosGuide|tx|titanCopy|empressCopy)(destinations|templates|symbolCategories|captions|focus|head|other|resources|colors|phaseNames|skills)(?=\[)/,'$1.$2');
    add(file,anchor,values.en);
  }
  let f='index.html';
  const html=read(f);
  dict(f,'hubCopy',evaluate(html.slice(html.indexOf('const hubCopy='),html.indexOf('const hubIcons=')),'hubCopy.en'));
  f='data/board09-locales.js';
  const board=read(f);
  dict(f,'messages',evaluate(board.slice(board.indexOf('const messages ='),board.indexOf('const aliases =')),'messages.en'));
  f='data/city-profile-sync-locales.js';
  dict(f,'citySyncWords',evaluate(read(f),'citySyncWords.en'));
  f='data/technology-locales.js';
  const tech=evaluate(read('data/technology-data.js')+'\n'+read(f),'({techNames,techEffectTranslations,techWords})');
  for(const key of ['techNames','techEffectTranslations'])for(const name of Object.keys(tech[key]))add(f,key+'['+JSON.stringify(name)+']',name);
  dict(f,'techWords',tech.techWords.en);
  f='data/island-source.js';
  dict(f,'islandSource.names',evaluate(read(f),'islandSource.names'));
  f='data/building-reference.js';
  dict(f,'buildingEffectNames',evaluate(read(f),'buildingEffectNames'));
  f='data/officer-equipment-ui.js';
  const equipment=evaluate(read('data/officer-equipment.js'),'officerEquipmentData');
  for(const [list,key,base] of [['eq','officerEquipmentNames',68681730],['skills','officerEquipmentSkillNames',101515266]])for(const item of equipment[list])add(f,key+'['+(item.id-base)+']',item.name);
  f='collections/artifacts-locales.mjs';dict(f,'words',words.en);
  f='decorations/locales.mjs';dict(f,'labels',labels.en);
  f='collections/artifacts.json';for(const [group,items] of Object.entries(json(f)))for(const it of items)add(f,group+'[id='+it.id+'].name',it.name);
  f='collections/artifact-progression.json';for(const [id,[name]] of Object.entries(json(f).effects))add(f,'effects['+id+'][0]',name);
  f='decorations/decorations.json';const decorations=json(f);
  for(const it of decorations.items)add(f,'items[id='+it.id+'].en',it.en);
  for(const it of decorations.sets){add(f,'sets[id='+it.id+'].name',it.name);add(f,'sets[id='+it.id+'].bonus.name',it.bonus.name)}
  f='decorations/ui.mjs';dict(f,'effectEn',JSON.parse(read(f).match(/^const effectEn=(\{[^\n]+\});/m)[1]));
  f='data/tactical-search-index.js';
  const catalog=evaluate(read(f),'aozSearchCatalog');
  for(const [group,list] of Object.entries(catalog))if(group!=='langs' && Array.isArray(list))
    for(const [id,names] of list)if(Array.isArray(names))add(f,'aozSearchCatalog.'+group+'[id='+id+']',names[catalog.langs.indexOf('en')]);
  for (const [i,row] of catalog.bio.entries()) add(f,'aozSearchCatalog.bio['+i+'][3]',row[3][catalog.langs.indexOf('en')]);
  f='biolab-preview.html';
  const bio=JSON.parse(read(f).match(/<script[^>]*id="data"[^>]*>([\s\S]*?)<\/script>/)[1]);
  dict(f,'D.ui',bio.ui.en);
  bio.quiz.forEach(({loc},i)=>loc.en?.forEach((v,j)=>add(f,'D.quiz['+i+'].loc['+j+']',v)));
  f='backend/aoz-board-telegram/messages.mjs';
  const telegram=evaluate(read(f).split('const uuid =')[0],'({messages,pendingMessages,moderationReasons})');
  for(const [key,locales] of Object.entries(telegram)) {
    if(Array.isArray(locales.en))locales.en.forEach((v,i)=>add(f,key+'['+i+']',v));
    else dict(f,key,locales.en);
  }
  f='data/island-ui.js';
  const island=read(f);
  dict(f,'IslandUI.words',evaluate(island.slice(island.indexOf('const words='),island.indexOf('Object.assign(words,')),'words.en'));
  f='index.html';
  const nav=html.match(/<nav class="hubnav" aria-label="([^"]+)"/);
  add(f,'nav.hubnav@aria-label',nav[1]);
  // Bilingual dictionaries get their other languages through later assignments.
  const lineDicts=['tx','plannerText','titanCopy','empressCopy','iosGuide','durationCopy'];
  const flatten=(file,anchor,value)=>{
    if(typeof value==='string')add(file,anchor,value);
    else if(value && typeof value==='object')for(const [k,v] of Object.entries(value))
      flatten(file,anchor+(Array.isArray(value)?'['+k+']':'.'+k),v);
  };
  for(const name of lineDicts){
    const line=html.split('\n').find(s=>s.startsWith('const '+name+'='));
    // The bilingual literal may span several lines. Parse it without running page code.
    const start=html.indexOf(line)+('const '+name+'=').length;
    const ast=ts.createSourceFile('literal.js','('+html.slice(start,start+500000),ts.ScriptTarget.Latest,true);
    const expression=ast.statements[0].expression.expression;
    if (!ts.isObjectLiteralExpression(expression))throw Error(name);
    const source=html.slice(start,start+expression.end-1);
    const obj=evaluate('','('+source+')');
    flatten(f,'script3::'+name,obj.en);
  }
  const hub=rows['index.html'];
  const links={shareApp:'script3::(inline)#5.shareApp',shareHint:'script3::(inline)#5.shareHint',shareText:'script3::(inline)#5.shareText',installHelp:'script3::iosGuide.button',installBack:'script3::iosGuide.back',analyticsDesc:'script3::(inline)#7[0]',analyticsLabel:'script3::(inline)#7[1]',editorNav:'script3::(inline)#8'};
  for(const [key,anchor] of Object.entries(links))add('index.html','hubCopy.'+key,hub[anchor]);
  add('index.html','hubCopy.editor',rows['data/message-editor.js']['installMessageEditor.locale[0]']);
  add('index.html','hubCopy.biolab',rows['biolab-preview.html']['D.ui.title']);
  add('index.html','hubCopy.island',rows['data/island-ui.js']['IslandUI.words.title']);
  add('index.html','hubCopy.artifacts',words.en.title);
  add('index.html','hubCopy.decorations',labels.en.title);
  for(const [page,id] of [['biolab-preview.html','lang'],['island-preview.html','locale'],['privacy.html','language'],['technology-preview.html','language']]){
    const match=read(page).match(new RegExp('<select id="'+id+'" aria-label="([^"]+)"'));
    add(page,'#'+id+'@aria-label',match[1]);
  }
  if(!read('decorations/index.html').includes('<nav id="tabs" aria-label="Разделы">'))throw Error('decorations navigation changed');
  add('decorations/index.html','#tabs@aria-label','Sections');
  f='decorations/decorations.json';
  const partNames={'Детали «рок-звезда»':'Rock Star parts','Детали «Владыка катастроф»':'Disaster Emperor parts','Детали «королева холода»':'Winter Queen parts'};
  for(const item of decorations.items)for(const level of item.levels??[])for(const m of level.materials){
    const name=partNames[m.name]??((m.name.startsWith('Фрагменты:')?'Fragments: ':'Item: ')+item.en);
    const anchor='items[*].levels[*].materials[name='+JSON.stringify(m.name)+'].name';
    if(rows[f][anchor] && rows[f][anchor]!==name)throw Error('Ambiguous material '+m.name);
    add(f,anchor,name);
  }
  return rows;
}
