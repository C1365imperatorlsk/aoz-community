import assert from 'node:assert/strict';
import test from 'node:test';
import {buildMessage,classify} from '../backend/aoz-board-telegram/messages.mjs';
const listing='00000000-0000-4000-8000-000000000000';
test('all 21 languages and four notification types produce safe localized Telegram messages',()=>{
 for(const lang of ['ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id','ka'])for(const kind of ['approved','rejected','expired','hidden']){
  const m=buildMessage({lang,kind,listing,recipient:'123456',title:'Fixture',reason:'Test'});
  assert.ok(m.text.includes('Fixture'));
  assert.equal(m.parse_mode,undefined);
  assert.equal(m.reply_markup.inline_keyboard[0][0].url,'https://t.me/AOZV3CommunityBot?startapp='+(kind==='approved'?'board_'+listing:'board_mine'));
 }
});
test('delivery acknowledgement, retry and uncertainty are separate',()=>{
 assert.equal(classify(200,{ok:true,result:{message_id:1}}).outcome,'sent');
 assert.deepEqual(classify(429,{ok:false,error_code:429,parameters:{retry_after:42}}),{outcome:'retry',retry_after:42,error:'telegram_429'});
 assert.equal(classify(403,{ok:false,error_code:403}).outcome,'failed');
 assert.equal(classify(500,{}).outcome,'uncertain');
});

test('all rejection reasons are localized and emphasized without parsing user markup',()=>{
 const codes=['mod_photos_unreadable','mod_photos_inappropriate','mod_wrong_category','mod_missing_details','mod_misleading','mod_prohibited','mod_duplicate'];
 for(const lang of ['ru','en','es','vi','ar','zh','hr','it','pt','de','nl','fr','zh-hans','ja','ko','th','tr','pl','ms','id','ka'])for(const reason of codes){
  const m=buildMessage({lang,kind:'rejected',listing,recipient:'123456',title:'<b>Fixture</b>',reason});
  assert.ok(!m.text.includes(reason));
  assert.equal(m.parse_mode,undefined);
  assert.equal(m.entities.length,2);
  assert.equal(m.entities[1].type,'bold');
  const reasonBlock=m.text.slice(m.entities[1].offset,m.entities[1].offset+m.entities[1].length);
  assert.ok(reasonBlock.includes(':\n'));
  assert.ok(!reasonBlock.includes('Fixture'));
  assert.ok(reasonBlock.length>10);
 }
});
