const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const site=fs.realpathSync(process.argv[2]),pack=JSON.parse(fs.readFileSync(process.argv[3]));
async function inspect(locator,text,protectedTerms){
 const lines=await locator.evaluate((el,text)=>{
  const node=[...el.childNodes].find(n=>n.nodeType===3&&n.textContent===text);
  if(!node)throw Error('Translated text not found');
  let top=null,lines=[];
  const box=el.getBoundingClientRect();
  for(const g of new Intl.Segmenter('th',{granularity:'grapheme'}).segment(text)){
   const r=document.createRange();r.setStart(node,g.index);r.setEnd(node,g.index+g.segment.length);
   const rect=r.getBoundingClientRect();if(rect.width===0)continue;
   if(rect.left<box.left-1||rect.right>box.right+1||rect.top<box.top-1||rect.bottom>box.bottom+1||rect.right>innerWidth+1)throw Error('Clipped text: '+g.segment);
   if(rect.top!==top){lines.push(g.index);top=rect.top}
  }
  return lines;
 },text);
 console.log(await locator.page().viewportSize(),lines.map((n,i)=>text.slice(n,lines[i+1])).join(' | '));
 for(const term of protectedTerms){
  const start=text.indexOf(term);assert(start>=0,term);
  assert(!lines.some(n=>n>start&&n<start+term.length),'Split: '+term);
 }
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM});
 try{for(const width of [320,360]){
  const page=await browser.newPage({viewport:{width,height:780},locale:'th',serviceWorkers:'block'});
  await page.addInitScript(()=>localStorage.setItem('aozHubAnalyticsConsent_v2','no'));
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!=='http://localhost')return r.abort();
   if(u.pathname==='/fixture')return r.fulfill({json:{api:9,ok:true,allowed:true,role:'tester',rules_version:1,rules_accepted:false,categories:[]}});
   const f=path.resolve(site,'.'+u.pathname);return r.request().method()==='GET'&&f.startsWith(site+path.sep)&&fs.existsSync(f)?r.fulfill({path:f}):r.abort();
  });
  await page.goto('http://localhost/index.html?packPreview=th');
  await page.addScriptTag({url:'/data/board09-locales.js'});await page.addScriptTag({url:'/data/board09.js'});
  await page.evaluate(async()=>{
   const root=document.createElement('section');document.body.replaceChildren(root);
   const board=AOZBoard09.install({root,language:()=>'th',config:{endpoint:location.origin+'/fixture'},telegram:()=>({initData:'fixture'}),onAvailable(){},onBackState(){}});
   if(!await board.init())throw Error('fixture');
  });
  const rule=pack['data/board09-locales.js']['messages.marketDisclaimer'];
  await inspect(page.getByText(rule,{exact:true}),rule,['ลง\u2060ประกาศ','ผู้\u2060ซื้อ','ค้ำ\u2060ประ\u2060กัน','ผู้\u2060ขาย','ถูก\u2060ต้อง']);
  await page.goto('http://localhost/collections/artifacts.th.html');
  const sub=pack['collections/artifacts-locales.mjs']['words.sub'];
  await inspect(page.getByText(sub,{exact:true}),sub,['โบราณวัตถุ','ระดับดาว']);
  await page.goto('http://localhost/technology-preview.html?packPreview=th');
  await page.evaluate(()=>tech.go('detail',83886296));
  await page.locator('.tech-fields select').first().selectOption('20');
  const note=pack['data/technology-locales.js']['techWords.observedHp'];
  await inspect(page.getByText(note,{exact:true}),note,['3,400','คะแนน\u2060สมทบ 17','คะแนน\u2060สมทบ 21']);
  await page.close();
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
