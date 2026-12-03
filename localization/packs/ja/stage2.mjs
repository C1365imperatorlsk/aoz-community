import fs from 'node:fs';
import vm from 'node:vm';
const read=path=>fs.readFileSync(path,'utf8');
const index='index.html', picker='data/language-picker.js', board='backend/aoz-board-telegram/messages.mjs';
const notify='backend/aoz-notifications/index.ts', pilot='backend/aoz-notification-pilot/index.ts', menu='backend/aoz-command-menu/index.ts';
export const fields={};
function load(path,name,en){
 const out=fields[path]??={};
 for(const [key,value] of Object.entries(en)) out[name+'.'+key]=value;
}
const pickerEn=read(picker).split('const words = {')[1].match(/en: (\{[^}]+\})/)[1];
load(picker,'words',vm.runInNewContext('('+pickerEn+')'));
for(const name of ['msg','messages']){
 const path=name==='msg'?notify:pilot;
 load(path,name,JSON.parse(read(path).match(/\ben:(\[[^\]]+\])/)[1]));
}
fields[menu]={descriptions:read(menu).match(/const descriptions:.*?\ben:"([^"]+)"/)[1]};
for(const name of ['messages','moderationReasons','pendingMessages']){
 load(board,name,JSON.parse(read(board).split('const '+name+' = ')[1].split(';\n')[0]).en);
}
for(const name of ['fbCopy','ntWords','ntWelcomeWords']){
 const source=read(index).split('const '+name+'=')[1];
 load(index,name,JSON.parse(source.slice(0,source.indexOf('};')+1)).en);
}
const boardUi='data/board09-locales.js';
const boardDictionary=vm.runInNewContext(read(boardUi).replace('const aliases =','globalThis.english=messages.en; const aliases =')+'\nenglish');
load(boardUi,'messages',boardDictionary);
