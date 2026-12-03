'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright-core');

(async()=>{
 const b=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 const p=await b.newPage({viewport:{width:390,height:780},isMobile:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 for(const file of ['city-import-details','city-import-core','city-profile-zh-hans','city-profile-locales','city-import-ui'])
   await p.addScriptTag({path:path.join(__dirname,'..','data',file+'.js')});
 await p.addScriptTag({content:`
  const id='training.speed';
  const entry=CitySmartImport.readValue('+20%','percent','en').entry;
  const profile={systems:{details:{schema:1,stats:{[id]:entry},updatedAt:1}}};
  let received, applied;
  const CityImportOCR={limits:{files:8,fileBytes:100000,batchBytes:100000}, async scan(_files,opts){
   received=opts.preferred;
   return {rows:[{stat:CityImportDetails.stats.find(x=>x.id===id),readings:[{entry}],review:false}],rejected:[],observations:[{lang:'zh'}]};
  }};
  const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
  const button=(text,on)=>{const el=node('button','',text);el.type='button';el.addEventListener('click',on);return el;};
  const ui=CityImportUI.install({node,button,lang:'zh-hans',fmt:String,stamp:()=>'2026-12-03',game:'global',profile:()=>profile,
   canWrite:()=>true,commit:async(action,entries)=>{applied=[action,entries];return 'saved';}});
  document.body.append(ui.element);
 `});
 const title=p.locator('.cpSmart h3');
 assert.equal(await title.textContent(),'导入属性');
 assert.equal(await p.locator('.cpSmartSaved dt').textContent(),'招募速度');
 assert.equal(await p.locator('.cpSmartSaved h4').textContent(),'军事');
 await p.locator('input[data-city-screenshot]').setInputFiles({name:'fake.png',mimeType:'image/png',buffer:Buffer.from('fixture')});
 await p.getByText('招募速度',{exact:true}).last().waitFor({state:'visible'});
 const source=p.locator('.cpSmartOutput bdi').first();
 assert((await source.textContent()).includes('详情'));
 assert((await source.textContent()).includes('繁體中文'));
 await p.locator('[data-city-ocr-apply]').click();
 const state=await p.evaluate(()=>({received,applied,ocr:CityImportDetails.profile('zh-hans')||null}));
 assert.equal(state.received,'zh-hans');
 assert.equal(state.ocr,null);
 assert.equal(state.applied[0],'apply');
 assert.deepEqual(Object.keys(state.applied[1]),['training.speed']);
 assert.deepEqual(errors,[]);
 console.log('Simplified Chinese display, simulated review/apply and unchanged OCR language registry passed.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
