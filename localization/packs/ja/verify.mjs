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
   if(key==="techNames.GPS") assert.equal(target,"GPS"); else assert.match(target,{ja:/[ぁ-ヿ一-龯]/,ko:/[가-힣]/,th:/[ก-๙]/}[lang]);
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
