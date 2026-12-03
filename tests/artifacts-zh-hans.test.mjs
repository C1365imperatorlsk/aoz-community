import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const root=new URL('../',import.meta.url);
const read=p=>fs.readFileSync(new URL(p,root),'utf8');
const descend=e=>[e,...e.children.flatMap(descend)];
class El {
 constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.attrs={};this.own='';}
 set textContent(v){this.own=String(v);this.children=[];}
 get textContent(){return this.own+this.children.map(x=>x.textContent).join('');}
 get childElementCount(){return this.children.length;}
 get firstElementChild(){return this.children[0];}
 append(...children){this.children.push(...children);}
 replaceChildren(...children){this.children=children;}
 setAttribute(k,v){this.attrs[k]=String(v);}
 removeAttribute(k){delete this.attrs[k];}
 querySelectorAll(s){return descend(this).slice(1).filter(x=>s.startsWith('.')?x.className?.split(' ').includes(s.slice(1)):x.tag===s);}
 querySelector(s){return this.querySelectorAll(s)[0];}
 addEventListener(k,fn){this['on'+k]=fn;}
 focus(){}
}
let uid=0;
let draftReads=0;
async function run(tag,pilot=false,{missing=false,noRegistry=false}={}){
 const panel=new El('section'),nav=new El('nav'),heading=new El('h1'),sub=new El('p');
 for(const mode of ['all','sets','upgrade']){const b=new El('button');b.dataset.mode=mode;nav.append(b);}
 const map={'#art-panel':panel,nav,h1:heading,'header p':sub};
 const document={querySelector:s=>map[s],createElement:tag=>new El(tag),documentElement:new El('html')};
 const setGlobal=(k,v)=>Object.defineProperty(globalThis,k,{value:v,configurable:true,writable:true});
 const source=read('data/hub-locales.js');
 const registry=pilot?source.replace(/('zh-hans','zh-Hans','[^']*','[^']*',)false/,'$1true'):source;
 if(pilot)assert.notEqual(registry,source);
 setGlobal('HubLocales',noRegistry?undefined:vm.runInNewContext(registry+'\n;HubLocales'));
 setGlobal('location',{href:'http://aoz.test/collections/artifacts.html?lang='+tag});
 setGlobal('navigator',{language:'en'});
 setGlobal('document',document);
 setGlobal('fetch',async path=>{
  const pathname=typeof path==='string'?'collections/'+path.slice(2):path;
  const isDraft=new URL(pathname,root).pathname.includes('/localization/drafts/');
  if(isDraft)draftReads++;
  if(isDraft&&missing)return {ok:false};
  return {ok:true,json:async()=>JSON.parse(read(pathname))};
 });
 await import('../collections/artifacts.mjs?test='+uid++);
 return {panel,document,heading,nav};
}
const click=(r,i)=>r.nav.children[i].onclick();
const all=(r,s)=>r.panel.querySelectorAll(s);
const find=(r,s)=>r.panel.querySelector(s);
const values=r=>find(r,'.art-result').querySelectorAll('dd').map(e=>e.textContent);
const english=await run('zh-Hans');
assert.equal(english.heading.textContent,'Artifacts');
assert.equal(draftReads,0);
click(english,2);
const before=values(english);

const pilot=await run('zh-CN',true);
assert.equal(pilot.document.documentElement.lang,'zh-Hans');
assert.equal(pilot.heading.textContent,'神器');
assert.equal(draftReads,1);
const input=find(pilot,'input');
for(const token of ['黄金狙击手','Ｇｏｌｄ： Ｓｎｉｐｅｒ']){
 input.value=token; input.oninput();
 assert.equal(all(pilot,'.artifact-card').length,1);
 assert.equal(find(pilot,'.artifact-card').querySelector('strong').textContent,'黄金狙击手');
}
input.value='not-an-item';input.oninput();
assert.equal(find(pilot,'.note').textContent,'未找到匹配的神器。');
click(pilot,1);
assert.equal(find(pilot,'.artset').querySelector('summary').textContent,'璀璨珍宝 · 4');
assert.ok(all(pilot,'.art-effects').flatMap(x=>x.querySelectorAll('dt')).every(x=>/\p{Script=Han}/u.test(x.textContent)));
assert.ok(all(pilot,'dd').some(x=>x.textContent==='效果尚未核实'));
click(pilot,2);
assert.deepEqual(values(pilot),before);
assert.ok(find(pilot,'.art-plan-pair').querySelectorAll('option').some(x=>x.textContent.includes(' 星')));
const owned=all(pilot,'input').find(x=>x.dataset.input==='inventory');owned.value='2';owned.oninput();
assert.equal(Number(values(pilot)[1]),Number(before[1])-2);
find(pilot,'.art-picker-trigger').onclick();
const pickerInput=all(pilot,'input').find(x=>x.type==='search');pickerInput.value='黄金狙击手';pickerInput.oninput();
assert.equal(all(pilot,'.art-picker-option').length,1);
find(pilot,'.art-picker-option').onclick();assert.match(find(pilot,'.art-picker-trigger').textContent,/黄金狙击手/);

const traditional=await run('zh-Hant',true);
assert.equal(traditional.document.documentElement.lang,'zh-Hant');
click(traditional,2);
assert.match(find(traditional,'.art-picker-trigger').textContent,/Gold: Infantry/);
assert.equal(draftReads,1);

const failed=await run('zh-CN',true,{missing:true});
assert.equal(failed.heading.textContent,'Artifacts');
assert.equal(draftReads,2);
assert.equal((await run('zh-hans',false,{noRegistry:true})).heading.textContent,'Artifacts');
assert.equal(draftReads,2);
console.log('Artifacts zh-Hans DOM contract: registry gate, searches, sets, known/unknown effects, numeric behavior, traditional and missing-draft fallbacks verified.');
