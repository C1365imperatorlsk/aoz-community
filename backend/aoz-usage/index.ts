const origin='https://c1365imperatorlsk.github.io';
const metrics=new Set('app_open section_build section_titan section_editor section_download section_feedback section_install section_tools section_guides section_legal section_board section_home calc_building calc_city calc_titan editor_copy share download_v3_android download_v3_ios download_v3_telegram download_v1_universal feedback_open_telegram section_plane section_officer section_biolab section_island interact_plane interact_officer interact_biolab interact_island lang_ru lang_en lang_es lang_vi lang_ar lang_zh lang_hr lang_it lang_pt lang_de lang_nl lang_fr lang_zh-hans lang_ja lang_ko lang_th lang_tr lang_pl lang_ms lang_id platform_android platform_ios platform_desktop platform_web platform_other release_0_7_78 release_0_7_79 release_0_7_80 release_0_7_81 section_tech interact_tech section_city release_0_8_0 active_30s active_120s active_300s'.split(' '));
const buildVersions=new Set(['0.8.3-beta.8','0.8.3-beta.9','1.0.0']);
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type','Vary':'Origin','Cache-Control':'no-store'};
let minute=0,requests=0;
Deno.serve(async(req)=>{
 const reply=(status)=>new Response(null,{status,headers});
 if(req.headers.get('origin')!==origin)return reply(403);
 if(req.method==='OPTIONS')return reply(204);
 if(req.method!=='POST')return reply(405);
 const now=Math.floor(Date.now()/60000);if(now!==minute){minute=now;requests=0}if(++requests>600)return reply(429);
 try{
 if(Number(req.headers.get('content-length')||0)>2048)return reply(413);
 const reader=req.body?.getReader();if(!reader)return reply(400);let size=0;const chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2048){await reader.cancel();return reply(413)}chunks.push(value)}
 const bytes=new Uint8Array(size);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.length}
 const payload=JSON.parse(new TextDecoder().decode(bytes));if(!payload||typeof payload!=='object'||Array.isArray(payload))return reply(400);
 const hasBuild=Object.hasOwn(payload,'build_version');
 const {build_version:buildVersion,...counts}=payload;
 const entries=Object.entries(counts);if(!entries.length||entries.length>metrics.size||entries.some(([k,v])=>!metrics.has(k)||!Number.isInteger(v)||Number(v)<1||Number(v)>20))return reply(400);
 if(hasBuild&&(!buildVersions.has(buildVersion)||!Object.hasOwn(counts,'app_open')))return reply(400);
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),url=Deno.env.get('SUPABASE_URL');if(!key||!url)return reply(503);
 const rpc=hasBuild?'aoz_usage_increment_build':'aoz_usage_increment';
 const args=hasBuild?{p_counts:counts,p_build_version:buildVersion}:{p_counts:counts};
 const res=await fetch(url+'/rest/v1/rpc/'+rpc,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(args)});return reply(res.ok?204:503)
 }catch{return reply(400)}
});
