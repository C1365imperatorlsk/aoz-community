const {readFileSync}=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),test=require('node:test');
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const read=p=>readFileSync(path.join(__dirname,'..',p),'utf8');
const retention=read('backend/sql/aoz_board_guarded_record_and_translation_retention.sql').match(/CREATE OR REPLACE FUNCTION board09_translation.prune_unused_cache[\s\S]*?END \$function\$\s*;/)[0];
const normalization=read('backend/sql/aoz_board_v09_translation.sql').match(/create function board09_translation.language[\s\S]*?\$\$;/)[0];
const migration=read('backend/sql/aoz_board_zh_hans.sql');
const langs="('ru','en','es','vi','ar','zh','hr','it','pt')";
function fixture(stale){
 const set=stale?"('ru','en')":langs;
 return `
CREATE SCHEMA board09;
CREATE SCHEMA board09_translation;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE TABLE board09.notice_languages(lang text NOT NULL CONSTRAINT notice_languages_lang_check CHECK(lang IN ${langs}));
CREATE TABLE board09.revisions(id int,listing_id int,state text,title text,description text,source_lang text CONSTRAINT revisions_source_lang_check CHECK(source_lang IN ${langs}));
CREATE TABLE board09.telegram_outbox(lang text CONSTRAINT telegram_outbox_lang_check CHECK(lang IN ${langs}));
CREATE TABLE public.aoz_subscribers(language text CONSTRAINT aoz_subscribers_language_check CHECK(language IN ${langs}));
CREATE TABLE board09_translation.jobs(id int,target_lang text CONSTRAINT jobs_target_lang_check CHECK(target_lang IN ${langs}),cache_key text,state text);
CREATE TABLE board09.listings(id int,published_revision_id int,state text);
CREATE TABLE board09.reports(listing_id int,status text);
CREATE TABLE board09_translation.settings(singleton boolean);
CREATE TABLE board09_translation.cache(cache_key text PRIMARY KEY,unused_since timestamptz);
CREATE FUNCTION board09.stage(bigint,text,text,jsonb) RETURNS boolean LANGUAGE sql AS $$ SELECT $3 IN ${set}; $$;
CREATE FUNCTION public.aoz_board_v09(bigint,text,text,jsonb) RETURNS boolean LANGUAGE sql AS $$ SELECT ($4->>'lang') IN ${langs}; $$;
CREATE FUNCTION public.aoz_notify_save_first(bigint,text,boolean,boolean,boolean,boolean,boolean) RETURNS boolean LANGUAGE sql AS $$ SELECT $2 IN ${langs}; $$;
CREATE FUNCTION board09_translation.clean(text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT pg_catalog.btrim($1); $$;
CREATE FUNCTION board09_translation.content_key(text,text,text,text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT pg_catalog.md5(pg_catalog.jsonb_build_array($1,$2,$3,$4)::text); $$;
${normalization}
${retention}
REVOKE ALL ON FUNCTION board09_translation.language(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION board09_translation.prune_unused_cache(boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION board09_translation.language(text) TO service_role;
`;
}
test('staged migration preserves locale identity, rejects unknown locales and keeps matching live cache rows',async()=>{
 const db=await PGlite.create();
 try{
  await db.exec(fixture(false));
  await assert.rejects(db.exec("INSERT INTO board09.notice_languages VALUES ('zh-hans')"),/notice_languages_lang_check/);
  await db.exec(migration);
  const q=async s=>(await db.query(s)).rows;
  const tags=await q("select v,board09_translation.language(v) as code from unnest(array['zh','zh-tw','zh_HK','zh-Hant-CN','zh-Hans-TW','zh-CN','zh-SG','zh-MY','pt-br','zh-other']) as v");
  assert.deepEqual(tags.map(r=>r.code),['zh','zh','zh','zh','zh-hans','zh-hans','zh-hans','zh-hans','pt',null]);
  for(const [table,col] of [['board09.notice_languages','lang'],['board09.revisions','source_lang'],['board09.telegram_outbox','lang'],['public.aoz_subscribers','language'],['board09_translation.jobs','target_lang']]){
   await db.exec(`insert into ${table} (${col}) values ('zh'),('zh-hans')`);
   await assert.rejects(db.exec(`insert into ${table} (${col}) values ('unknown')`),/check constraint/);
  }
  assert.deepEqual((await q("select board09.stage(1,'x','zh-hans','{}') a,public.aoz_board_v09(1,'x','x','{\"lang\":\"zh-hans\"}') b, public.aoz_notify_save_first(1,'zh-hans',true,false,false,false,true) c"))[0],{a:true,b:true,c:true});
  await db.exec("insert into board09.listings values (1,1,'published'); insert into board09.revisions values (1,1,'published','Title','Body','en'); insert into board09_translation.cache select board09_translation.content_key('Title','Body','en',l),now()-interval '8 days' from unnest(array['zh','zh-hans','unsupported']) as l;");
  const stat=(await q("select board09_translation.prune_unused_cache(true) as result"))[0].result;
  assert.equal(stat.cache_removed,1);
  assert.equal((await q("select count(*)::int as n from board09_translation.cache where unused_since is null"))[0].n,2);
  assert.deepEqual((await q("select has_function_privilege('anon','board09_translation.language(text)','execute') a,has_function_privilege('service_role','board09_translation.language(text)','execute') b,has_function_privilege('service_role','board09_translation.prune_unused_cache(boolean)','execute') c"))[0],{a:false,b:true,c:false});
 }finally{await db.close();}
});
test('unexpected live function layout fails closed and transaction rolls back locale constraints',async()=>{
 const db=await PGlite.create();
 try{await db.exec(fixture(true));await assert.rejects(db.exec(migration),/Language validation changed/);
  await db.exec('ROLLBACK');await assert.rejects(db.exec("INSERT INTO board09.notice_languages values ('zh-hans')"),/notice_languages_lang_check/);
 }finally{await db.close();}
});
