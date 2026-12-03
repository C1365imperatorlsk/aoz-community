const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),test=require('node:test');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('search translation adds one title per row, without touching legacy title order or game IDs',()=>{
 const code=read('data/tactical-search-index.js');
 const load=new Function('HubLocales',code+'\nreturn aozSearchCatalog;');
 const off=load({normalize:()=>''}),on=load({normalize:l=>l});
 assert.deepEqual(on.langs,[...off.langs,'zh-hans']);
 for(const [k,idx] of [['tech',1],['bio',3]]){
  assert.equal(on[k].length,off[k].length);
  for(const [i,row] of on[k].entries()){
   assert.match(row[idx].at(-1),/\p{Script=Han}|^GPS/u);
   const orig=structuredClone(row);orig[idx].pop();
   assert.deepEqual(orig,off[k][i]);
  }
 }
});
test('campaign preview locale is exposed only when both server and UI report support',()=>{
 const s=read('index.html'),fn=s.split('\n').find(l=>l.startsWith('function ntPreviewLocales('));
 assert.ok(fn);
 const select={value:'',options:[{value:'en',dataset:{}},{value:'zh',dataset:{}}],add(o){this.options.push(o);}};
 function Option(label,value){this.label=label;this.value=value;this.dataset={};this.remove=()=>select.options.splice(select.options.indexOf(this),1);}
 const run=new Function('$','lang','HubLocales','Option',fn+'\nreturn ntPreviewLocales;')(()=>select,()=>'zh-hans',{available:[{id:'en',label:'English'},{id:'zh-hans',label:'简体中文'}]},Option);
 run({en:'en'});
 assert.equal(select.value,'en');assert.equal(select.options.length,2);
 run({en:'en','zh-hans':'zh'});
 assert.equal(select.value,'zh-hans');assert.equal(select.options.length,3);
 run({en:'en'});
 assert.equal(select.value,'en');assert.equal(select.options.length,2);
});
