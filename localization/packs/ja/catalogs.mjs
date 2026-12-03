import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(p,'utf8');
export const catalogFields={};
function add(path,group,value){
 const out=catalogFields[path]??={};
 function visit(k,v){
  if(typeof v==='string'){out[k]=v;return;}
  if(!v||typeof v!=='object')throw Error('Unexpected catalog value '+k);
  for(const [key,val] of Object.entries(v))visit(k+'.'+key,val);
 }
 visit(group,value);
}
function literal(s,name){
 const match=s.match(new RegExp('\\b'+name+'\\s*=\\s*(?:Object\\.freeze\\()?([\\[{])'));
 if(!match)throw Error('Missing '+name);
 const start=match.index+match[0].length-1;
 let depth=0,quote='';
 for(let i=start;i<s.length;i++){
  const c=s[i];
  if(quote){if(c==='\\')i++;else if(c===quote)quote='';continue;}
  if(c==='"'||c==="'"){quote=c;continue;}
  if(c==='{'||c==='[')depth++;
  if((c==='}'||c===']')&&!--depth)return vm.runInNewContext('('+s.slice(start,i+1)+')');
 }
 throw Error('Unclosed '+name);
}
const index='index.html', html=read(index);
const search=html.split('/* AOZ Tactical 2.0')[1];
add(index,'#tactical.words',literal(search,'words').en);
add(index,'additionalWords',literal(search,'additionalWords').en);
for(const n of ['titanCopy','empressCopy','tvWords'])add(index,n,literal(html,n).en);
const extra=html.match(/Object\.entries\((\{"ru":\{"empressAvailable".*?\})\)\)/)[1];
add(index,'titanCopy',JSON.parse(extra).en);
const talents='data/titan-talents/empress-ui.js';
add(talents,'etCopy',literal(read(talents),'etCopy').en);
const planeBlock=html.split('const data={"xp":')[1];
add(index,'#hubPlane.words',literal(planeBlock,'words').en);
const officers='data/officer-planner.js',plane='data/plane-ui.js',island='data/island-ui.js',bio='biolab-preview.html';
for(const n of ['planeHelp','planeNavigationCopy','planeEffectSpecificLabels','notes','planeNames'])add(plane,n,literal(read(plane),n).en);
for(const n of ['officerWords','officerExtraWords','officerRules1724','officerVerifiedWords','officerPowerWords','officerPowerSkillWords','officerHubWords'])add(officers,n,literal(read(officers),n).en);
add(island,'words',literal(read(island),'words').en);
const biolab=JSON.parse(read(bio).match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
add(bio,'D.ui',biolab.ui.en);
const searchPath='data/tactical-search-index.js';
const catalog=JSON.parse(read(searchPath).split('const aozSearchCatalog=')[1].trim().replace(/;$/,''));
for(const group of ['tech','bio']){
 const rows=catalog[group];
 for(const [i,row] of rows.entries())add(searchPath,'aozSearchCatalog.'+group+'.'+i+'.'+(row.length-1),row.at(-1)[catalog.langs.indexOf('en')]);
}
add(island,'catalogWords',literal(read(island),'catalogWords').en);
add(island,'fragmentArtWords',literal(read(island),'fragmentArtWords').en);
const islandLocales='data/island-locales.js';
add(islandLocales,'islandPortPlanWords',literal(read(islandLocales),'islandPortPlanWords').en);
for(const [i,q] of biolab.quiz.entries()) add(bio,'D.quiz.'+i+'.loc',q.loc.en);
const islandSource=JSON.parse(read('data/island-source.js').split('const islandSource = ')[1].split(';\n')[0]);
const islandLocaleSource=read(islandLocales);
const rowIds=islandLocaleSource.match(/const islandNameRows=`([\s\S]*?)`/)[1].trim().split('\n').map(row=>row.split('|')[0]);
const parents=literal(islandLocaleSource,'fragmentParents');
for(const id of [...rowIds,...Object.keys(parents)])add(islandLocales,'islandExtraNames.'+id,islandSource.names['n'+id]);
for(const name of ['tArtworkCopy','tvEvoCopy'])add(index,name,literal(html,name).en);
const titan=literal(html,'titanDB');
for(const n of ['talentNames','equipmentParts','awakeningNames'])add(index,'titanDB.'+n,titan[n]);
add(talents,'etNames',literal(read(talents),'etNames').en);
for(const n of ['planeWords','planeAttributes','planeActiveDescriptions','planeActiveLabels'])add(plane,n,literal(read(plane),n).en);
const islandNames='data/island-names.js';
add(islandNames,'islandSetNames',literal(read(islandNames),'islandSetNames').en);
add(officers,'officerLocalizedNames',literal(read(officers),'officerLocalizedNames').en);
const equipment='data/officer-equipment-ui.js', equipmentSource=literal(read('data/officer-equipment.js'),'officerEquipmentData');
add(equipment,'officerEquipmentWords',literal(read(equipment),'officerEquipmentWords').en);
for(const [group,rows,offset] of [['officerEquipmentNames',equipmentSource.eq,68681730],['officerEquipmentSkillNames',equipmentSource.skills,101515266]]){
 for(const row of rows)add(equipment,group+'.'+(row.id-offset),row.name);
}
const learnable='data/officer-learnable.js', learnSource=read(learnable);
for(const n of ['officerRulesExtra','officerActiveMechanics','officerMechanicWords','officerFortifyWords'])add(learnable,n,literal(learnSource,n).en);
const learnData=literal(learnSource,'officerLearnableData');
for(const n of ['labels','words'])add(learnable,'officerLearnableData.'+n,learnData[n].en);
add(learnable,'officerLearnableData.names',learnData.names);
add(learnable,'officerAuditData.words',literal(learnSource,'officerAuditData').words.en);
const titanPlanner='data/titan-talents/empress-planner.js';
for(const name of ['etCopy','etNames','epWords','epDescriptions','epExtra','epRedNames','epMoreDescriptions','ttCopy','ttVerifiedCopy','edWords','epBattleText','titanAuditCopy','titanEffectAuditText','edAwakeDesc','teCopy','teCrownCopy','teLegCopy','teTailCopy','teWeaponCopy','teGateCopy','msNames','msWords','msEffectText','msSkinText'])add(titanPlanner,name,literal(read(titanPlanner),name).en);
const editor='data/message-editor.js', editorExtras='data/message-editor-locales.js';
add(editor,'locale',literal(read(editor),'locale').en);
const {templates,...editorLabels}=literal(read(editorExtras),"AOZEditorExtrasWords").en;
add(editorExtras,"AOZEditorExtrasWords",editorLabels);
import {words as artifactWords} from '../../../collections/artifacts-locales.mjs';
import {labels as decorationLabels} from '../../../decorations/locales.mjs';
add('collections/artifacts-locales.mjs','words',artifactWords.en);
add('decorations/locales.mjs','labels',decorationLabels.en);
for(const [i,row] of templates.entries())for(const [j,s] of row.entries())if(s!==null)add(editorExtras,'AOZEditorExtrasWords.templates.'+i+'.'+j,s);
const artDataPath='collections/artifacts.json',artData=JSON.parse(read(artDataPath));
for(const group of ['artifacts','sets'])for(const [i,row] of artData[group].entries())add(artDataPath,group+'.'+i+'.name',row.name);
const progPath='collections/artifact-progression.json';
for(const [id,row] of Object.entries(JSON.parse(read(progPath)).effects))add(progPath,'effects.'+id+'.0',row[0]);
const decorPath='decorations/decorations.json',decor=JSON.parse(read(decorPath));
for(const [i,row] of decor.items.entries())add(decorPath,'items.'+i+'.en',row.en);
for(const [i,row] of decor.sets.entries()){
 add(decorPath,'sets.'+i+'.name',row.name);
 for(const [j,item] of row.items.entries())add(decorPath,'sets.'+i+'.items.'+j+'.en',item.en);
}
add('decorations/ui.mjs','effectEn',literal(read('decorations/ui.mjs'),'effectEn'));
for(const [i,row] of decor.sets.entries())add(decorPath,'sets.'+i+'.bonus.name',row.bonus.name);
for(const [i,item] of decor.items.entries()){
 for(const [j,level] of (item.levels??[]).entries())for(const [k,m] of level.materials.entries())add(decorPath,'items.'+i+'.levels.'+j+'.materials.'+k+'.name',m.name);
}
for(const n of ['durationCopy','androidGuide','acWords','asWords','auWords','contactCopy','loadingCopy','marketCopy','analyticsPrivacyWords','backCopy','legal'])add(index,n,literal(html,n).en);
const {path:appleHelpPath,...iosText}=literal(html,'iosGuide').en;
add(index,'iosGuide',iosText);
for(const m of html.matchAll(/Object\.entries\((\{"ru":\{[^\n]+?\})\)\)Object\.assign\(hubCopy\[k\],v\)/g)){
 const en=JSON.parse(m[1]).en;
 add(index,'hubCopy.overlay.'+Object.keys(en)[0],en);
}
add(index,'#aozWinterToggle.words',literal(html.slice(html.indexOf('const words={"ru":["Атмосфера')),'words').en);
add(index,'#hubPlane.renderSafe.messages',literal(html.slice(html.indexOf("console.warn('HUB plane render'")),'messages').en);
const counts=html.match(/Object\.entries\((\{"ru":\[[^\n]+?\})\)\)\{hubCopy\[k\]\.analyticsDesc/);
add(index,'hubCopy.analyticsOverlay',JSON.parse(counts[1]).en);
add(index,'hubCopy.editorNavOverlay',JSON.parse(html.match(/Object\.entries\((\{"ru":"Редактор",[^\n]+?\})\)\)hubCopy\[k\]\.editorNav/)[1]).en);
for(const [key,ru] of [['#hubBiolab','Биолаборатория'],['#hub-artifacts','Артефакты'],['#hub-decorations','Украшения города']]){
 const start=html.indexOf("const names={ru:'"+ru+"'");
 if(start<0)throw Error(key);
 add(index,key+'.names',literal(html.slice(start),'names').en);
}
add(index,'asRender.langNames',literal(html,'langNames').en);
for(const [p,id] of [['island-preview.html','locale'],[bio,'lang']]){
 const page=read(p);
 add(p,'document.title',page.match(/<title>([^<]+)<\/title>/)[1]);
 add(p,'#'+id+'[aria-label]',page.match(new RegExp('id="'+id+'" aria-label="([^"]+)"'))[1]);
}
const logoPath='download-logo.html',logo=read(logoPath);
add(logoPath,'document.title',logo.match(/<title>([^<]+)<\/title>/)[1]);
for(const [i,m] of [...logo.matchAll(/<p>([^<]+)<\/p>/g)].entries())add(logoPath,'main.p.'+i,m[1]);
add(logoPath,'a[download]',logo.match(/download="aoz-hub.svg">([^<]+)</)[1]);
const plannerSource=read(titanPlanner),powerAppend=plannerSource.match(/Object\.entries\((\{ru:'Боевая мощь'[^\n]+?\})\)\)edWords\[k\]\.push/);
add(titanPlanner,'edWords.'+literal(plannerSource,'edWords').en.length,vm.runInNewContext('('+powerAppend[1]+')').en);
add(index,'#aozSplashStatus.words',literal(html.slice(html.indexOf("const splash=document.getElementById('aozSplash')")),'words').en);
add(index,'nav[aria-label]',html.match(/<nav[^>]* aria-label="([^"]+)"/)[1]);
