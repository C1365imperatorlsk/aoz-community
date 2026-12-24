const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {test}=require('node:test');
const {resolve}=require('node:path');
const root=resolve(__dirname,'..');
const scope=vm.createContext({});
scope.window=scope;scope.URL=URL;scope.URLSearchParams=URLSearchParams;
for(const file of ['hub-locales.js','board09-locales.js','board09.js'])
  vm.runInContext(fs.readFileSync(resolve(root,'data',file),'utf8'),scope);
const {AOZBoard09Locales:locales,AOZBoard09:board}=scope;
const fixture={id:'84ae15f9-9df8-4c12-bebd-cf809adefcc0',game:'v1',category:'account_sale',world:'12',title:'Synthetic blue city',description:'Private @seller_fixture',contact:true,contact_username:'seller_fixture',author_id:1234,seller_id:5678,city_level:31,price:37.25,currency:'USD',status:'published'};
const launch='https://t.me/example_qa_bot';
const url=launch+'?startapp=board_'+fixture.id;
const share=(listing=fixture,lang='en',launchUrl=launch)=>board.buildListingShare(listing,launchUrl,lang,locales);
test('compact share uses localized labels, a public title, branding and exact deep link',()=>{
  for(const lang of locales.languages) {
    const result=share(fixture,lang);
    const target=new URL(result.shareUrl);
    assert.equal(target.origin+target.pathname,'https://t.me/share/url');
    assert.equal(target.searchParams.get('url'),url);
    const message=target.searchParams.get('text');
    assert.equal(message,result.text);
    assert.ok(message.startsWith(fixture.title),lang);
    for(const label of ['world','cityLevel','price','detail'])assert.ok(message.includes(locales.t(lang,label)),lang+': '+label);
    assert.ok(message.includes('AOZ Community Hub'),lang);
    assert.doesNotMatch(message,/seller_fixture|1234|5678|Private detail/);
    assert.equal(result.copyText,message+'\n'+url);
  }
});
test('optional fields are omitted, free price and crypto prices preserve currency',()=>{
  const no=share({...fixture,city_level:null,price:null,currency:null});
  assert.doesNotMatch(no.text,/City level:|Price:/);
  assert.match(share({...fixture,price:0,currency:'USD'}).text,/USD\s?0\.00|0\.00\s?USD/);
  assert.match(share({...fixture,price:12.5,currency:'USDT'}).text,/12\.5 USDT/);
});
test('unpublished, invalid id, non-Telegram URL, and untrusted embedded contacts are not shared',()=>{
  for(const status of ['pending','closed','deleted','hidden','expired']) assert.equal(share({...fixture,status}),null);
  assert.equal(share({...fixture,id:'bogus'}),null);
  assert.equal(share(fixture,'en','https://fake.invalid/example'),null);
  const message=share({...fixture,title:'Contact @seller_foe',world:'+1 555 555 5555'}).text;
  assert.doesNotMatch(message,/seller_foe|555 555 5555/);
  assert.ok(message.startsWith(locales.t('en','category_account_sale')));
});
