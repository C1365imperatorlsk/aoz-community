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
const langs=['de','nl','fr'];
const tmp=await mkdtemp(join(tmpdir(),'aoz-worker-'));
try{
  const dictionaries={messages:{},pendingMessages:{},moderationReasons:{}};
  for(const lang of langs){
    const pack=JSON.parse(await readFile(new URL('localization/packs/'+lang+'/messages.json',base)));
    const fields=pack['backend/aoz-board-telegram/messages.mjs'];
    for(const [group,size] of [['messages',11],['pendingMessages',3]]){
      dictionaries[group][lang]=Array.from({length:size},(_,i)=>fields[group+'['+i+']']);
    }
    dictionaries.moderationReasons[lang]=Object.fromEntries(Object.entries(fields).filter(([key])=>key.startsWith('moderationReasons.')).map(([key,value])=>[key.split('.')[1],value]));
  }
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
  await writeFile(join(tmp,'provider.ts'),provider.replace(hook,hook+' de:"de",nl:"nl",fr:"fr",'));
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
  console.log('Passed offline board input, provider targets, 15 formatted messages and English fallback.');
}finally{await rm(tmp,{recursive:true,force:true});}
