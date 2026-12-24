const {chromium}=require(process.env.AOZ_BOARD_TEST_PLAYWRIGHT||'playwright');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');const {test}=require('node:test');
const root=resolve(__dirname,'..'),id='84ae15f9-9df8-4c12-bebd-cf809adefcc0', token='9fcb1011-27fb-4a17-8b9f-2d19f44ba111';
const listing={id,revision_id:id,game:'v3',category:'account_sale',world:'12',title:'Test city listing',description:'Synthetic city',city_level:31,power:50000,price:37.25,currency:'USD',contact:false,image_count:0,status:'awaiting_seller'};
const endpoint='https://fixture.invalid/api';
async function setup(browser,lang='ru',mode='author'){
 const c=await browser.newContext({viewport:{width:390,height:844}}),page=await c.newPage();
 await page.route('https://fixture.invalid/**',route=>route.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width, initial-scale=1"><div id="board"></div>'}));
 await page.goto('https://fixture.invalid');
 for(const x of ['hub-locales.js','board09-locales.js','board09.js'])await page.addScriptTag({path:resolve(root,'data',x)});
 await page.addStyleTag({path:resolve(root,'data','board09.css')});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.evaluate(async ({lang,mode,endpoint,id,token,listing})=>{
  window.packets=[];window.opened=[];
  const tg={initData:'synthetic',initDataUnsafe:{user:{id:mode==='seller'?22:11,username:mode==='seller'?'seller_fixture':'author_fixture'}},openTelegramLink:url=>window.opened.push(url)};
  const access={ok:true,api:9,allowed:true,role:'tester',rules_version:1,rules_accepted:true,seller_confirmation:true,categories:[{game:'v3',category:'account_sale',enabled:true}]};
  window.fetch=async (_,opts)=>{
   const p=JSON.parse(opts.body);packets.push(p);let data=access;
   if(p.action==='list'||p.action==='mine')data={ok:true,listings:[]};
   if(p.action==='delegate_create')data={ok:true,id,revision_id:id,status:'awaiting_seller',token};
   if(p.action==='create')data={ok:true,id,revision_id:id,status:'pending'};
   if(p.action==='delegate_preview')data={ok:true,listing,urls:[]};
   if(p.action==='delegate_accept')data={ok:true,id,status:'pending'};
   return new Response(JSON.stringify(data));
  };
  window.board=AOZBoard09.install({root:document.getElementById('board'),config:{endpoint,launchUrl:'https://t.me/example_qa_bot'},language:()=>lang,telegram:()=>tg,prepareImage:async()=>'',onAvailable(){},onBackState(){}});
  await board.init();board.open(mode==='seller'?'seller_'+token:'mine',true);
 },{lang,mode,endpoint,id,token,listing});
 const click=async key=>page.getByRole('button',{name:await page.evaluate(([lang,key])=>AOZBoard09Locales.t(lang,key),[lang,key]),exact:true}).click();
 return {c,page,click,errors};
}
async function draft(f){
 await f.click('newListing');
 const p=f.page;await p.locator('#b9-listing-game').selectOption('v3');
 await p.locator('#b9-listing-trade_side').selectOption('sell');await p.locator('#b9-listing-trade_subject').selectOption('account');
 await p.locator('#b9-listing-world').fill('12');
 await p.locator('#b9-listing-title').fill('Test city');
 await p.locator('#b9-listing-description').fill('Synthetic example');
}
test('mobile form uses two modes and generates a private, exact seller invitation; only seller accepts',async()=>{
 const b=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const a=await setup(b);
  try{
   await draft(a);await a.click('sellerDelegate');assert.equal(await a.page.locator('#b9-listing-contact').count(),0);
   await a.click('submit');
   await a.page.getByText('Подтверждение продавцом',{exact:true}).waitFor();
   assert.ok((await a.page.evaluate(()=>packets)).some(p=>p.action==='delegate_create'&&p.listing.contact===false&&p.seller_id===undefined));
   await a.click('sellerInviteSend');
   const u=new URL((await a.page.evaluate(()=>opened))[0]);
   assert.equal(u.searchParams.get('url'),'https://t.me/example_qa_bot?startapp=board_seller_'+token);
   assert.equal(a.errors.length,0);
   if(process.env.AOZ_BOARD_TEST_OUTPUT)await a.page.screenshot({path:process.env.AOZ_BOARD_TEST_OUTPUT+'/invite.png'});
  }finally{await a.c.close();}
  const s=await setup(b,'ru','seller');
  try{
   await s.page.getByText('Test city listing',{exact:true}).waitFor();
   assert.equal((await s.page.evaluate(()=>packets)).some(p=>p.action==='delegate_accept'),false);
   await s.click('sellerApprove');await s.click('confirm');
   await s.page.waitForFunction(()=>packets.some(p=>p.action==='delegate_accept'));
   const body=(await s.page.evaluate(()=>packets)).find(p=>p.action==='delegate_accept');
   assert.equal(body.accepted,true);assert.equal(body.token,token);assert.equal(body.seller_id,undefined);assert.equal(s.errors.length,0);
  }finally{await s.c.close();}
 }finally{await b.close();}
});

test('seller confirmation preview renders in every Hub locale and sends canonical locale',async()=>{
 const b=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
 try {
  for(const lang of ['ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id','ka']){
   const s=await setup(b,lang,'seller');
   try {
    await s.page.getByText('Test city listing',{exact:true}).waitFor();
    const label=await s.page.evaluate(l=>AOZBoard09Locales.t(l,'sellerApprove'),lang);
    assert.ok(await s.page.getByRole('button',{name:label,exact:true}).isVisible(),lang);
    assert.equal((await s.page.evaluate(()=>packets)).find(x=>x.action==='delegate_preview').lang,lang);
    assert.equal(s.errors.length,0,lang);
   }finally{await s.c.close();}
  }
 }finally{await b.close();}
});
