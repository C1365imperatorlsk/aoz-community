'use strict';
// Runs the real embedded biolab JavaScript and Hub iframe adapter with a
// minimal DOM model. No browser engine, network, or production storage.
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const indexData=require('../data/combat-stat-index.js');
const search=require('../data/combat-stat-search.js');
const index=search.build(indexData);
const hub=fs.readFileSync(path.join(root,'index.html'),'utf8');
const parent=hub.match(/view\.aozSearchOpen=(\(id,mode,isCurrent\)=>\{[\s\S]*?\n\});\nview\.append\(frame\);\$\('hubTools'\)\.after\(view\);hubScreens\.biolab/)[1];
const langs=['ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id'];
const baseLangs=new Set(langs.slice(0,9).concat('zh-hans'));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function makeFixture(lang){
 const html=fs.readFileSync(path.join(root,baseLangs.has(lang)?'biolab-preview.html':`biolab-preview.${lang}.html`),'utf8');
 const raw=html.match(/<script\b[^>]*id="data"[^>]*>([\s\S]*?)<\/script>/)[1];
 const code=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].at(-1)[1];
 const nodes=new Map(),dynamic=new Set(),attrs={};
 function node(id){if(!nodes.has(id))nodes.set(id,{id,value:'',style:{},options:[{},{}],add(){},setAttribute(){}});return nodes.get(id)}
 // Strict lookup for generated controls: missing UI markup will fail binding.
 const staticIds=[...html.slice(0,html.indexOf('<script id="data"')).matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 for(const id of staticIds)node(id);
 node('data').textContent=raw;node('hero').value='201326792';
 const panel=node('panel');let markup='';
 Object.defineProperty(panel,'innerHTML',{get:()=>markup,set:s=>{
  for(const id of dynamic)nodes.delete(id);dynamic.clear();markup=s;
  for(const m of s.matchAll(/<\w+\b[^>]*\bid="([^"]+)"[^>]*>/g)){dynamic.add(m[1]);node(m[1])}
  for(const m of s.matchAll(/<select\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)){
   const selected=[...m[2].matchAll(/<option\b[^>]*value="([^"]+)"[^>]*>/g)];
   node(m[1]).value=(selected.find(x=>/\bselected\b/.test(x[0]))||selected[0])?.[1]||'';
  }
 }});
 const saved={v:1,tab:'health',pet:'201326792',state:{heal201326762:{stage:5,xp:123,item:100,stock:{}},heal201326792:{stage:2,xp:0,item:100,stock:{}}}};
 const storage=new Map([['aoz-biolab-plan-v1',JSON.stringify(saved)]]);
 const doc={getElementById:id=>nodes.get(id)||null,querySelectorAll:()=>[],querySelector:sel=>node(sel),documentElement:attrs,body:{style:{}}};
 const win={};const ctx=vm.createContext({document:doc,window:win,location:{search:'?embedded=1&lang='+lang},navigator:{language:lang},URLSearchParams,Option:function(){},HubLocales:{normalize:x=>x},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
 vm.runInContext(code,ctx,{filename:'biolab-'+lang+'.js'});
 assert.equal(attrs.lang,lang);assert.equal(attrs.dir,lang==='ar'?'rtl':'ltr');
 return {win,nodes,panel,attrs,ctx,storage,doc,ui:vm.runInContext('D.ui[L.value]',ctx),current:()=>JSON.parse(storage.get('aoz-biolab-plan-v1'))};
}
function connect(f,ready=true){
 let fits=0,load=null,loads=0;
 const frame={contentWindow:ready?f.win:null,contentDocument:f.doc,addEventListener(name,fn,options){assert.equal(name,'load');assert.equal(options.once,true);assert.equal(load,null);load=fn;loads++}};
 const view={};const context={view,frame,fitBiolab:()=>fits++,requestAnimationFrame:fn=>fn(),console};
 vm.runInNewContext('view.aozSearchOpen='+parent,context);
 return {view,frame,load(){const fn=load;load=null;assert.ok(fn);return fn()},fits:()=>fits,loads:()=>loads};
}
function woundRows(f){
 const rows=[...f.panel.innerHTML.matchAll(/<div class="line"><span>([\s\S]*?)<\/span><strong>([\s\S]*?)<\/strong><\/div>/g)];
 return rows.filter(x=>x[1]===esc(f.ui.wounded)).map(x=>x[2]);
}
for(const lang of langs)test(`${lang}: search -> Hub iframe adapter -> Lucy treatment -> all 17 stages`,()=>{
 const f=makeFixture(lang),link=connect(f);
 const old=f.current();assert.equal(old.pet,'201326792');assert.equal(old.state.heal201326762.stage,5);
 const q=indexData.stats[50397350].labels[lang][0]+' 5%';const m=search.resolve(index,q);assert.equal(m.id,'50397350');
 const r=search.result(index,m,lang).rows[0];assert.equal(r.k,'biolab');
 assert.equal(link.view.aozSearchOpen(r.option.id,r.option.mode,()=>true),true);
 assert.equal(link.fits(),1);assert.equal(link.loads(),0);assert.equal(f.current().pet,'201326762');assert.equal(f.current().tab,'health');
 assert.equal(f.current().state.heal201326762.stage,5);assert.equal(f.current().state.heal201326762.xp,123);
 assert.equal(f.nodes.get('healStage').value,'5');
 for(let stage=0;stage<=16;stage++){
  const select=f.nodes.get('healStage');select.value=String(stage);select.onchange();
  const v=stage<3?null:stage<5?5:stage<14?8:11;
  const fmt=new Intl.NumberFormat(lang==='zh'?'zh-TW':lang);
  assert.deepEqual(woundRows(f),v===null?[]:[fmt.format(v)+'%'],`${lang}, stage ${stage}`);
  assert.equal(f.current().state.heal201326762.stage,stage);
 }
 assert.equal(f.win.aozSearchOpen(201326792,'health',null),true);
 for(let stage=0;stage<=16;stage++){
  const select=f.nodes.get('healStage');select.value=String(stage);select.onchange();assert.deepEqual(woundRows(f),[]);
 }
 assert.equal(f.current().state.heal201326762.stage,16);
});
test('Lazy iframe waits for load and preserves the existing selected stage',()=>{
 const f=makeFixture('ru'),a=connect(f,false);
 assert.ok(a.view.aozSearchOpen([201326762,'health',null],undefined,()=>true));assert.equal(a.loads(),1);assert.equal(f.current().pet,'201326792');
 a.frame.contentWindow=f.win;a.load();assert.equal(a.fits(),1);assert.equal(f.current().pet,'201326762');assert.equal(f.current().state.heal201326762.stage,5);
});
test('Stale lazy iframe request cannot switch character or tab',()=>{
 const f=makeFixture('ru'),a=connect(f,false);let active=true;
 a.view.aozSearchOpen([201326762,'health',null],undefined,()=>active);active=false;a.frame.contentWindow=f.win;a.load();assert.equal(a.fits(),0);assert.equal(f.current().pet,'201326792');
});

// The actual Hub dispatcher and Titan card-opening function are exercised together.
// tSetup's real DOM drawing is not part of this fixture; the selected owner and
// component are checked on a minimal card model.
const hubOpen=hub.match(/^const open=(\(k,option\)=>\{.*?\});$/m)[1];
const titanSource=fs.readFileSync(path.join(root,'data/titan-talents/empress-planner.js'),'utf8');
const titanOpen=titanSource.match(/^function teOpen\(root,mode,i\)\{.*\}$/m)[0];
const titanIds=[[50462864,0,[1,5]],[50462865,0,[0,4]],[50462867,1,[1,5]],[50462868,1,[0,4]]];
for(const lang of langs)test(`${lang}: Hub dispatch selects all eight exact Titan equipment cards`,()=>{
 for(const [id,who,parts] of titanIds){
  const m=search.resolve(index,indexData.stats[id].labels[lang][0]+' 420000');
  const rows=search.result(index,m,lang).rows.filter(r=>r.k==='titan');assert.equal(rows.length,2);
  for(const [i,r] of rows.entries()){
   const part=parts[i],calls=[];const whoControl={value:String(1-who)},modeControl={value:'talents'};
   const card={open:false,scrollIntoView:o=>calls.push(['scroll',o.block]),querySelector:s=>{assert.equal(s,'summary');return {focus:o=>calls.push(['focus',o.preventScroll])}}};
   const panel={querySelector:s=>{assert.equal(s,`[data-equipment-index="${part}"]`);return card}};
   const ctx={valid:k=>k==='titan',input:{blur:()=>calls.push(['blur'])},draft:'fixture',hubShow:k=>calls.push(['show',k]),clearSearch:()=>calls.push(['clear']),$:id=>({tWho:whoControl,tMode:modeControl,etPanel:panel})[id],tSetup:reset=>{assert.equal(reset,true);assert.equal(whoControl.value,String(who));assert.equal(modeControl.value,'equipment');calls.push(['setup'])}};
   vm.createContext(ctx);vm.runInContext(titanOpen+'\nconst open='+hubOpen+';\nthis.run=open;',ctx);
   ctx.run(r.k,r.option);assert.equal(card.open,true);
   assert.deepEqual(calls,[['blur'],['show','titan'],['clear'],['setup'],['scroll','start'],['focus',true]]);
  }
 }
});
