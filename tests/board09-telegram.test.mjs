import assert from 'node:assert/strict';
import test from 'node:test';
import {buildMessage,classify} from '../backend/aoz-board-telegram/messages.mjs';
const listing='00000000-0000-4000-8000-000000000000';
test('all eight languages and four notification types produce safe localized Telegram messages',()=>{
 for(const lang of ['ru','en','es','vi','ar','zh','hr','it'])for(const kind of ['approved','rejected','expired','hidden']){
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
