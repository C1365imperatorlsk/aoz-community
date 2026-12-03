import {fields as stageTwo} from './stage2.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html = fs.readFileSync('index.html','utf8');
const shell = vm.runInNewContext('({' + html.match(/^en:\{home:'Home',(.+)\}$/m)[0] + '}).en');
const sync = fs.readFileSync('data/city-profile-sync-locales.js','utf8');
const privacy = fs.readFileSync('privacy.html','utf8');
const policy = JSON.parse(privacy.match(/const data=(\{.*?\});/s)[1]).en;
const cityPrivacy = JSON.parse(privacy.match(/const cityPrivacy = (\{.*?\});/s)[1]).en;
const privacyFields = Object.fromEntries(policy.map((v,i)=>['data.'+i,v]));
privacyFields.cityPrivacy = cityPrivacy;
privacyFields['#language[aria-label]'] = privacy.match(/id="language" aria-label="([^"]+)"/)[1];
privacyFields['document.title'] = privacy.match(/<title>([^<]+)<\/title>/)[1];
const cityFile = 'data/city-profile-locales.js';
const citySource = fs.readFileSync(cityFile,'utf8');
const cityFields = {};
for (const name of ['cityProfileWords','cityImportWords','cityVideoWords']) {
 for (const [key,value] of Object.entries(vm.runInNewContext(citySource+'\n'+name+'.en'))) cityFields[name+'.'+key]=value;
}
const sources = {
 [cityFile]: ['',cityFields],
 'privacy.html': ['',privacyFields],
 'index.html': ['hubCopy',shell],
 'data/city-profile-sync-locales.js': ['citySyncWords',vm.runInNewContext(sync+'\ncitySyncWords.en')],
};
sources['index.html']=['',Object.fromEntries(Object.entries(shell).map(([k,v])=>['hubCopy.'+k,v]))];
for(const [path,dictionary] of Object.entries(stageTwo)){
 const entry=sources[path]??=['',{}];
 Object.assign(entry[1],dictionary);
}
const tokens = text => (text.match(/\$\{[^}]+\}|\{\w+\}|%[sd]|\d+/g)||[]).sort();
for (const lang of ['ja','ko','th']) {
 const pack=JSON.parse(fs.readFileSync('localization/packs/'+lang+'/messages.json','utf8'));
 assert.deepEqual(Object.keys(pack).sort(),Object.keys(sources).sort());
 for (const [path,[anchor,en]] of Object.entries(sources)){
  const entries=pack[path];
  assert.deepEqual(Object.keys(entries).sort(),Object.keys(en).map(k=>(anchor ? anchor+'.' : '')+k).sort());
  for(const [key,value] of Object.entries(en)){
   const target=entries[(anchor ? anchor+'.' : '')+key];
   if(key==="effects.50397512.0") assert.equal(target,value); else if(value==="") assert.equal(target,""); else if(value==="HP" && lang==="ja") assert.equal(target,"HP"); else if(value==="GPS") assert.equal(target,"GPS"); else assert.match(target,{ja:/[ぁ-ヿ一-龯]/,ko:/[가-힣]/,th:/[ก-๙]/}[lang]);
   const normalized=key==='hubCopy.linkDate'?value.replace('Nov','11'):value;
   assert.deepEqual(tokens(target.replace('พฤศจิกายน','11')),tokens(normalized),key);
  }
 }
 console.log(lang,Object.values(pack).reduce((n,g)=>n+Object.keys(g).length,0));
}

// Exercise the policy page's own renderer with draft data in memory.
const script = privacy.split('<main>')[1].match(/<script>([\s\S]*?)<\/script>/)[1];
for (const lang of ['ja','ko','th']) {
 const messages=JSON.parse(fs.readFileSync('localization/packs/'+lang+'/messages.json','utf8'))['privacy.html'];
 const content={children:[],replaceChildren(){this.children=[];},append(node){this.children.push(node);}};
 const select={setAttribute(){}};
 const document={documentElement:{},getElementById:id=>id==='language'?select:content,createElement:()=>({})};
 const array=policy.map((_,i)=>messages['data.'+i]);
 const inject='data[draftLang]=draftPolicy; cityPrivacy[draftLang]=draftCity; ';
 const modified=script.replace('const rawLang=',inject+'const rawLang=');
 vm.runInNewContext(modified,{document,location:{search:'?lang='+lang,hash:''},URLSearchParams,draftLang:lang,draftPolicy:array,draftCity:messages.cityPrivacy});
 assert.equal(document.documentElement.lang,lang);
 assert.equal(content.children.find(n=>n.id==='privacy').textContent,array[0]);
 assert.ok(content.children.some(n=>n.textContent===messages.cityPrivacy));
 assert.equal(content.children.find(n=>n.id==='terms').textContent,array[1]);
}

for(const lang of ['ja','ko','th']){
 const pack=JSON.parse(fs.readFileSync('localization/packs/'+lang+'/messages.json','utf8'));
 const extract=(path,group)=>Object.fromEntries(Object.entries(pack[path])
   .filter(([k])=>k.startsWith(group+'.')).map(([k,v])=>[k.slice(group.length+1),v]));
 const boardPath='data/board09-locales.js';
 const dict=extract(boardPath,'messages');
 const registry={supported:[lang],normalize:()=>lang,languageTag:()=>lang};
 const src=fs.readFileSync(boardPath,'utf8').replace('const messages = Object.freeze({','const messages = Object.freeze({[lang]:dict,');
 const api=vm.runInNewContext(src+'\nAOZBoard09Locales',{lang,dict,HubLocales:registry});
 for(const key of api.keys) assert.ok(api.has(lang,key),key);
 assert.equal(api.t(lang,'adminApprove'),dict.approve);
 assert.equal(api.t(lang,'photoCounter',{count:3}),dict.photoCounter.replace('{count}','3'));
 const telegram='backend/aoz-board-telegram/messages.mjs';
 const template=fs.readFileSync(telegram,'utf8').replaceAll('export function','function');
 const build=vm.runInNewContext(template+'\nObject.assign(messages,{[lang]:m}); Object.assign(moderationReasons,{[lang]:r}); Object.assign(pendingMessages,{[lang]:p}); buildMessage',
 {lang,m:Object.values(extract(telegram,'messages')),r:extract(telegram,'moderationReasons'),p:Object.values(extract(telegram,'pendingMessages'))});
 for(const [kind,heading] of Object.entries({approved:'messages.0',rejected:'messages.2',expired:'messages.4',hidden:'messages.6',moderation_pending:'pendingMessages.0'})){
  const msg=build({lang,kind,listing:'12345678-1234-1234-1234-123456789abc',recipient:'1234',reason:'mod_duplicate'});
  assert.ok(msg.text.startsWith(pack[telegram][heading]),kind);
  if(kind==='rejected') assert.ok(msg.text.includes(pack[telegram]['moderationReasons.mod_duplicate']));
 }
}

import {execFileSync} from 'node:child_process';
import {collectionTables} from './collection-adapter.mjs';
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
for(const lang of ['ja','ko','th']){
 const file='localization/packs/'+lang+'/messages.json',pack=json(file);
 const base=JSON.parse(execFileSync('git',['show','78e0a44017639456c5841376ff522b6e33e27b38:'+file],{maxBuffer:4*1024*1024}));
 let count=0;
 for(const [path,entries] of Object.entries(base))for(const [key,value] of Object.entries(entries)){
  assert.equal(pack[path][key],value,path+' '+key);
  count++;
 }
 assert.equal(count,3018);
 const tables=collectionTables(pack,json('collections/artifacts.json'),json('collections/artifact-progression.json'),json('decorations/decorations.json'));
 for(const [table,n] of [[tables.artifact.artifactNames,57],[tables.artifact.setNames,7],[tables.artifact.effectNames,56],[tables.decoration.itemNames,51],[tables.decoration.materialNames,41],[tables.decoration.effectNames,19],[tables.decoration.setBonuses,3]])assert.equal(Object.keys(table).length,n);
 for(const [key,source] of Object.entries(stageTwo['data/message-editor-locales.js']).filter(([k])=>k.startsWith('AOZEditorExtrasWords.templates.'))){
  const text=pack['data/message-editor-locales.js'][key];
  assert.equal(text.split('\n').length,source.split('\n').length,key);
  assert.equal((text.match(/\[[^\]]+\]/g)||[]).length,(source.match(/\[[^\]]+\]/g)||[]).length,key);
 }
}
