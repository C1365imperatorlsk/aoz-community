const {chromium}=require(process.env.AOZ_BOARD_TEST_PLAYWRIGHT || 'playwright');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const root=resolve(__dirname,'..');
const fixtureId='84ae15f9-9df8-4c12-bebd-cf809adefcc0';
const fixture={id:fixtureId,game:'v1',category:'account_sale',world:'12',title:'Synthetic blue city',description:'Private detail @seller_fixture',contact:true,contact_username:'seller_fixture',author_id:1234,seller_id:5678,source_lang:'en',city_level:31,price:37.25,currency:'USD',image_count:0,status:'published'};
const link='https://t.me/example_qa_bot?startapp=board_'+fixtureId;
const port = 'https://fixture.invalid';

async function setup(browser,{lang='en',listing=fixture,telegram=true,clipboard=true}={}) {
  const context=await browser.newContext();
  const page=await context.newPage();
  await page.route(port+'/**', route=>route.fulfill({contentType:'text/html',body:'<div id="board"></div>'}));
  await page.goto(port);
  for (const name of ['hub-locales.js','board09-locales.js','board09.js']) await page.addScriptTag({path:resolve(root,'data',name)});
  await page.evaluate(async ({lang,listing,telegram,clipboard})=>{
    window.opened=[];window.copied=[];
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{
      if(!clipboard)throw Error('clipboard unavailable');
      window.copied.push(s);
    }},configurable:true});
    window.fetch=async (_,opts)=>{
      const packet=JSON.parse(opts.body);
      if(packet.action==='detail')return new Response(JSON.stringify({ok:true,listing}));
      return new Response(JSON.stringify({ok:true,api:9,allowed:true,role:'tester',rules_version:1,rules_accepted:true,categories:[]}));
    };
    window.board=AOZBoard09.install({root:document.getElementById('board'),config:{endpoint:'https://fixture.invalid/api',launchUrl:'https://t.me/example_qa_bot'},language:()=>lang,telegram:()=>({initData:'synthetic-only',...(telegram?{openTelegramLink:s=>window.opened.push(s)}:{})}),onAvailable(){},onBackState(){}});
    await window.board.init();
    window.board.open(listing.id,true);
  },{lang,listing,telegram,clipboard});
  await page.locator('.b9-listing-header').waitFor();
  return {page,context};
}

test('share card opens Telegram, has only public fields and is localized in all active languages',async()=>{
  const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    for(const lang of ['en','ru','es','vi','ar','zh','hr','it','pt','ka','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id']){
      const {page,context}=await setup(browser,{lang});
      try {
        const labels=await page.evaluate(lang=>Object.fromEntries(['share','world','price','cityLevel'].map(k=>[k,AOZBoard09Locales.t(lang,k)])),lang);
        await page.getByRole('button',{name:labels.share,exact:true}).click();
        const opened=await page.evaluate(()=>window.opened);
        assert.equal(opened.length,1,lang+': opens share composer first');
        const u=new URL(opened[0]);
        assert.equal(u.origin+u.pathname,'https://t.me/share/url');
        assert.equal(u.searchParams.get('url'),link);
        const text=u.searchParams.get('text');
        assert.ok(text.startsWith(fixture.title),lang+': headline');
        assert.ok(text.includes(labels.world+': '),lang+': world');
        assert.ok(text.includes(labels.cityLevel+': '),lang+': city level');
        assert.ok(text.includes(labels.price+': '),lang+': price');
        assert.ok(text.includes('AOZ Community Hub'),lang+': brand');
        assert.doesNotMatch(text,/seller_fixture|1234|5678|Private detail/);
        assert.deepEqual(await page.evaluate(()=>window.copied),[]);
      }finally{await context.close();}
    }
  }finally{await browser.close();}
});

test('fallback clipboard contains the complete compact announcement and link',async()=>{
  const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
  try{
    const {page,context}=await setup(browser,{telegram:false,listing:{...fixture,city_level:null,price:null,currency:null}});
    try {
      await page.getByRole('button',{name:'Share listing',exact:true}).click();
      const copy=await page.evaluate(()=>window.copied);
      assert.equal(copy.length,1);
      assert.match(copy[0],/^Synthetic blue city/);
      assert.doesNotMatch(copy[0],/City level:|Price:|seller_fixture|Private detail/);
      assert.ok(copy[0].includes('AOZ Community Hub'));
      assert.ok(copy[0].endsWith(link));
    }finally{await context.close();}
  }finally{await browser.close();}
});

test('pending or hidden listings cannot be shared',async()=>{
  const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
  try{
    for(const status of ['pending','closed','hidden','expired','deleted']){
      const {page,context}=await setup(browser,{listing:{...fixture,status,own:true}});
      try{
        assert.equal(await page.getByRole('button',{name:'Share listing',exact:true}).count(),0,status);
        assert.deepEqual(await page.evaluate(()=>[window.opened,window.copied]),[[],[]]);
      }finally{await context.close();}
    }
  }finally{await browser.close();}
});
