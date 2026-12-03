const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');

(async()=>{
 const {collectionTables}=await import('./collection-adapter.mjs');
 const read=p=>JSON.parse(fs.readFileSync(p));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  for(const lang of ['ja','ko','th']){
   const tables=collectionTables(read('localization/packs/'+lang+'/messages.json'),read('collections/artifacts.json'),read('collections/artifact-progression.json'),read('decorations/decorations.json'));
   const context=await browser.newContext();
   await context.route('http://draft.test/**',async route=>{
    const file=new URL(route.request().url()).pathname.slice(1);
    if(!/^(collections|decorations|data)\/[\w./-]+$/.test(file)||!fs.existsSync(file))return route.fulfill({status:404,body:''});
    let body=fs.readFileSync(file);
    const ext=file.split('.').pop();
    if(file==='collections/artifacts.mjs'){
     const s=body.toString();
     body=s.slice(0,s.indexOf('let lang='))+'const lang='+JSON.stringify(lang)+', zhHans='+JSON.stringify(tables.artifact)+';\n'+s.slice(s.indexOf('const t=zhHans')).replaceAll("zhHans?formatStage","lang==='zh-hans'?formatStage").replaceAll("(zhHans?' 星'","(lang==='zh-hans'?' 星'");
    }else if(file==='decorations/ui.mjs'){
     const s=body.toString();
     body=s.slice(0,s.indexOf('const lang=decorationLanguage'))+'const lang='+JSON.stringify(lang)+', localized='+JSON.stringify(tables.decoration)+';\n'+s.slice(s.indexOf('const localeTag=')).replace('const T=labels[lang]','const T=localized.ui').replace('=>localized?fmt(level)',"=>lang==='zh-hans'?fmt(level)");
    }
    await route.fulfill({body,contentType:({html:'text/html; charset=utf-8',js:'text/javascript',mjs:'text/javascript',json:'application/json',css:'text/css',webp:'image/webp'})[ext]||'application/octet-stream'});
   });
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://draft.test/collections/artifacts.html');
   assert.equal(await page.locator('h1').innerText(),tables.artifact.ui.title);
   for(const name of Object.values(tables.artifact.artifactNames))assert.ok((await page.locator('#art-panel').innerText()).includes(name),name);
   await page.locator('[data-mode=sets]').click();
   for(const name of Object.values(tables.artifact.setNames))assert.ok((await page.locator('#art-panel').innerText()).includes(name),name);
   await page.locator('[data-mode=upgrade]').click();
   assert.ok((await page.locator('#art-panel').innerText()).includes(tables.artifact.ui.choose));
   await page.goto('http://draft.test/decorations/index.html');
   assert.equal(await page.locator('h1').innerText(),tables.decoration.ui.title);
   await page.locator('[data-tab=catalog]').click();
   assert.ok((await page.locator('#scope').innerText()).includes(tables.decoration.itemNames[69074949]));
   await page.locator('[data-tab=sets]').click();
   for(const name of Object.values(tables.decoration.setNames))assert.ok((await page.locator('#scope').innerText()).includes(name),name);
   assert.deepEqual(errors,[]);
   await context.close();
   console.log(lang+' collection views passed');
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
