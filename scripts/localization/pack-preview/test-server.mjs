// Exercise source-locked pure worker functions in a disposable, offline directory.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const base=new URL('../../../',import.meta.url);
const locks=JSON.parse(await readFile(new URL('source-lock.json',import.meta.url)));
async function source(file){
  const code=await readFile(new URL(file,base),'utf8');
  assert.equal(createHash('sha256').update(code).digest('hex'),locks[file],file);
  return code;
}
const allowed=['de','nl','fr','ja','ko','th','tr','pl','ms','id'];
const langs=process.argv.length>2?process.argv.slice(2):allowed.slice(0,3);
assert(langs.every(id=>allowed.includes(id))&&new Set(langs).size===langs.length);
const packRoot=process.env.AOZ_PREVIEW_PACK_ROOT||new URL('localization/packs/',base).pathname;
const tmp=await mkdtemp(join(tmpdir(),'aoz-worker-'));
try{
  const dictionaries={messages:{},pendingMessages:{},moderationReasons:{}};
  const notifications={msg:{},titles:{},pilot:{},descriptions:{}};
  for(const lang of langs){
    const pack=JSON.parse(await readFile(join(packRoot,lang,'messages.json')));
    const notice=pack['backend/aoz-notifications/index.ts'];
    notifications.msg[lang]=Array.from({length:5},(_,i)=>notice['msg['+i+']']);
    notifications.titles[lang]=notice.titles;
    notifications.pilot[lang]=Array.from({length:2},(_,i)=>pack['backend/aoz-notification-pilot/index.ts']['messages['+i+']']);
    notifications.descriptions[lang]=pack['backend/aoz-command-menu/index.ts'].descriptions;
    const fields=pack['backend/aoz-board-telegram/messages.mjs'];
    for(const [group,size] of [['messages',11],['pendingMessages',3]]){
      dictionaries[group][lang]=Array.from({length:size},(_,i)=>fields[group+'['+i+']']);
    }
    dictionaries.moderationReasons[lang]=Object.fromEntries(Object.entries(fields).filter(([key])=>key.startsWith('moderationReasons.')).map(([key,value])=>[key.split('.')[1],value]));
  }
  const notices=await source('backend/aoz-notifications/index.ts');
  const pilot=await source('backend/aoz-notification-pilot/index.ts');
  const menu=await source('backend/aoz-command-menu/index.ts');
  const declarations=notices.slice(notices.indexOf('const msg:'),notices.indexOf('Deno.serve('));
  assert(declarations.startsWith('const msg:'));
  const line=(code,name)=>{
    const result=code.split('\n').filter(line=>line.trimStart().startsWith('const '+name+':'));
    assert.equal(result.length,1);
    return result[0];
  };
  await writeFile(join(tmp,'notice.json'),JSON.stringify(notifications));
  await writeFile(join(tmp,'notice.ts'),[
    'import copy from "./notice.json" with {type:"json"};',declarations,line(notices,'titles'),line(pilot,'messages'),line(menu,'descriptions'),
    'Object.assign(msg,copy.msg);Object.assign(titles,copy.titles);Object.assign(messages,copy.pilot);Object.assign(descriptions,copy.descriptions);',
    'export {template,titles,messages,descriptions};'
  ].join('\n'));
  const fixtures=await import(pathToFileURL(join(tmp,'notice.ts')));
  for(const lang of langs){
    assert(fixtures.template(lang,'v3','TEST').text.startsWith(notifications.msg[lang][0]));
    assert.equal(fixtures.template(lang,'v3','TEST').reply_markup.inline_keyboard[0][0].text,notifications.msg[lang][3]);
    assert.equal(fixtures.titles[lang],notifications.titles[lang]);
    assert.deepEqual(fixtures.messages[lang],notifications.pilot[lang]);
    assert.equal(fixtures.descriptions[lang],notifications.descriptions[lang]);
  }
  assert.deepEqual(fixtures.template('xx','global','TEST'),fixtures.template('en','global','TEST'));
  assert.notEqual(fixtures.template('zh','global','TEST').text,fixtures.template('zh-hans','global','TEST').text);
  const formatter=await source('backend/aoz-board-telegram/messages.mjs');
  await writeFile(join(tmp,'copy.json'),JSON.stringify(dictionaries));
  const marker='const uuid = ';
  assert.equal(formatter.split(marker).length,2);
  await writeFile(join(tmp,'formatter.mjs'),formatter.replace(marker,
    'import copy from "./copy.json" with {type:"json"}; Object.assign(messages,copy.messages); Object.assign(pendingMessages,copy.pendingMessages); Object.assign(moderationReasons,copy.moderationReasons);\n'+marker));
  const {buildMessage}=await import(pathToFileURL(join(tmp,'formatter.mjs')));
  const job={listing:'00000000-0000-4000-a000-000000000001',recipient:'12',reason:'mod_duplicate'};
  for(const lang of langs){
    for(const [kind,index] of [['approved',0],['rejected',2],['expired',4],['hidden',6],['moderation_pending',0]]){
      const result=buildMessage({...job,lang,kind});
      const words=dictionaries[kind==='moderation_pending'?'pendingMessages':'messages'][lang];
      assert(result.text.startsWith(words[index]));
      if(kind==='rejected')assert(result.text.includes(dictionaries.moderationReasons[lang].mod_duplicate));
    }
  }
  assert.deepEqual(buildMessage({...job,lang:'xx',kind:'approved'}),buildMessage({...job,lang:'en',kind:'approved'}));
  const board=await source('backend/aoz-board/index.ts');
  const normalization=board.slice(board.indexOf('function boardLanguage('),board.indexOf('function v09Origin('));
  assert(normalization.startsWith('function boardLanguage('));
  const codes=board.match(/^const languageCodes=new Set\((\[.*\])\);$/m);
  const ids=JSON.parse(codes[1]);
  await writeFile(join(tmp,'normalize.ts'),'const languageCodes=new Set('+JSON.stringify([...ids,...langs])+');\nconst Deno={env:{get:()=>undefined}};\nexport '+normalization);
  const {boardLanguage}=await import(pathToFileURL(join(tmp,'normalize.ts')));
  for(const lang of langs)assert.equal(boardLanguage(lang+'-XX'),lang);
  assert.equal(boardLanguage('zh-Hans'),null);
  assert.equal(boardLanguage('zh'),'zh');
  assert.equal(boardLanguage('unknown'),null);
  const provider=await source('backend/aoz-board-translator/providers.ts');
  const hook='const languageCodes = {';
  assert.equal(provider.split(hook).length,2);
  await writeFile(join(tmp,'provider.ts'),provider.replace(hook,hook+langs.map(id=>JSON.stringify(id)+':'+JSON.stringify(id)+',').join('')));
  const {createTranslationProvider}=await import(pathToFileURL(join(tmp,'provider.ts')));
  const env={AOZ_BOARD_TRANSLATION_PROVIDER:'azure',AZURE_TRANSLATOR_KEY:'fixture',AOZ_BOARD_TRANSLATION_F0_CONFIRMED:'true'};
  const targets=[];
  const translate=createTranslationProvider(key=>env[key],async url=>{
    targets.push(new URL(url).searchParams.get('to'));
    return Response.json([{translations:[{text:'fixture',to:targets.at(-1)}]}]);
  });
  for(const to of [...langs,'zh','zh-hans']){
    assert.equal((await translate({to,title:'fixture',description:''})).outcome,'ready');
  }
  assert.deepEqual(targets,[...langs,'zh-Hant','zh-Hans']);
  console.log('Passed offline board input, provider targets, formatted messages and English fallback.');
}finally{await rm(tmp,{recursive:true,force:true});}
