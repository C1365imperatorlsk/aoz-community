import assert from 'node:assert/strict';
import fs from 'node:fs';
import {sources} from './sources.mjs';
const src=sources();
const tokens=v=>(v.match(/\{\{?\w+\}\}?|\d+|%(?:\d+\$)?[sdif](?![a-z])|\\n|\[[a-f0-9]{6}\]|\[-\]|@\w+|https?:\/\/[^\s)]+/g)||[]).sort();
for(const lang of ['de','nl','fr']){
 const pack=JSON.parse(fs.readFileSync(new URL('../'+lang+'/messages.json',import.meta.url)));
 assert.deepEqual(Object.keys(pack).sort(),Object.keys(src).sort());
 for(const [file,keys] of Object.entries(src)){
   assert.deepEqual(Object.keys(pack[file]).sort(),Object.keys(keys).sort(),lang+' '+file);
   for(const [key,en] of Object.entries(keys)){
     const value=pack[file][key];
     assert.equal(typeof value,'string');
     assert(value.trim() && !value.includes('\ufffd'));
     assert.deepEqual(tokens(value),tokens(en),lang+' '+file+' '+key);
   }
 }
 const file='backend/aoz-board-telegram/messages.mjs';
 const copy=pack[file];
 const groups={messages:[],pendingMessages:[],moderationReasons:{}};
 for(const [anchor,value] of Object.entries(copy)){
   const [,name,index,key]=anchor.match(/^(\w+)(?:\[(\d+)\]|\.(\w+))$/);
   groups[name][index??key]=value;
 }
 const source=fs.readFileSync(new URL('../../../'+file,import.meta.url),'utf8');
 const withLocale=Object.entries(groups).map(([k,v])=>k+'['+JSON.stringify(lang)+']='+JSON.stringify(v)).join(';');
 const {buildMessage}=await import('data:text/javascript;charset=utf-8,'+encodeURIComponent(source.replace('const uuid =',withLocale+';\nconst uuid =')));
 for(const [kind,i] of Object.entries({approved:0,rejected:2,expired:4,hidden:6,moderation_pending:0})){
   const msg=buildMessage({kind,lang,recipient:'123',listing:'12345678-abcd-1234-abcd-123456789012',reason:'mod_photos_unreadable'});
   assert(msg.text.startsWith((kind==='moderation_pending'?groups.pendingMessages:groups.messages)[i]));
   if(kind==='rejected')assert(msg.text.includes(groups.moderationReasons.mod_photos_unreadable));
 }
 console.log(lang,Object.values(pack).reduce((n,group)=>n+Object.keys(group).length,0),'anchors and five Telegram payloads passed');
}
