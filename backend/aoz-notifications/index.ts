import { captureRequest } from "./promo-capture.ts";
import { deliverPromoBatch } from "./promo-worker.ts";
import { createTranslationProvider } from "../aoz-board-translator/providers.ts";
// Notifications: Telegram-signed identity, opt-in, owner-only campaign controls.
const origin="https://c1365imperatorlsk.github.io";
const headers={"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply=(x:object,status=200)=>new Response(JSON.stringify(x),{status,headers});
const enc=new TextEncoder();
const hex=(a:ArrayBuffer)=>Array.from(new Uint8Array(a),b=>b.toString(16).padStart(2,"0")).join("");
const eq=(a:string,b:string)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
async function hmac(key:Uint8Array,data:string){const k=await crypto.subtle.importKey("raw",key,{name:"HMAC",hash:"SHA-256"},false,["sign"]);return crypto.subtle.sign("HMAC",k,enc.encode(data))}
async function identity(raw:unknown,token:string){
 if(typeof raw!=="string"||raw.length>12000||!raw)return null;
 const q=new URLSearchParams(raw);const seen=new Set<string>();for(const [k] of q){if(seen.has(k))return null;seen.add(k)}
 const hash=q.get("hash");if(!hash||! /^[a-f0-9]{64}$/.test(hash))return null;
 q.delete("hash");const data=[...q.entries()].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0).map(([k,v])=>k+"="+v).join("\n");
 const key=await hmac(enc.encode("WebAppData"),token);
 if(!eq(hex(await hmac(new Uint8Array(key),data)),hash))return null;
 const t=Number(q.get("auth_date")),now=Math.floor(Date.now()/1000);
 if(!Number.isSafeInteger(t)||t>now+60||now-t>1800)return null;
 try{const u=JSON.parse(q.get("user")||"null");return Number.isSafeInteger(u?.id)&&u.id>0?String(u.id):null}catch{return null}
}

const langs=["ru","en","es","vi","ar","zh","hr","it","pt"];
const msg:Record<string,string[]>={
ru:["🎁 Новый подарочный промокод!","Версия игры:","Активируйте код в игре.","Копировать код","Настройки уведомлений"],
en:["🎁 New gift code!","Game version:","Redeem the code in the game.","Copy code","Notification settings"],
es:["🎁 ¡Nuevo código de regalo!","Versión del juego:","Canjea el código en el juego.","Copiar código","Ajustes de notificaciones"],
vi:["🎁 Mã quà tặng mới!","Phiên bản trò chơi:","Đổi mã trong trò chơi.","Sao chép mã","Cài đặt thông báo"],
ar:["🎁 رمز هدية جديد!","إصدار اللعبة:","استخدم الرمز داخل اللعبة.","نسخ الرمز","إعدادات الإشعارات"],
zh:["🎁 新禮包碼！","遊戲版本：","請在遊戲中兌換代碼。","複製代碼","通知設定"],
hr:["🎁 Novi poklon-kod!","Verzija igre:","Iskoristite kod u igri.","Kopiraj kod","Postavke obavijesti"],
it:["🎁 Nuovo codice regalo!","Versione del gioco:","Riscatta il codice nel gioco.","Copia codice","Impostazioni notifiche"],
pt:["🎁 Novo código de presente!","Versão do jogo:","Resgate o código no jogo.","Copiar código","Configurações de notificações"]};
const categories:Record<string,string>={v3:"China V3",v1:"China V1",global:"Global"};
const fields:Record<string,string>={v3:"v3",v1:"v1",global:"global_codes"};
const openHub:Record<string,string>={"ru":"Открыть HUB","en":"Open HUB","es":"Abrir HUB","vi":"Mở HUB","ar":"فتح HUB","zh":"開啟 HUB","hr":"Otvori HUB","it":"Apri HUB","pt":"Abrir HUB"};
const optoutLabels:Record<string,string> = {ru:"Отписаться",en:"Unsubscribe",es:"Cancelar suscripción",vi:"Hủy đăng ký",ar:"إلغاء الاشتراك",zh:"取消訂閱",hr:"Otkaži pretplatu",it:"Annulla iscrizione",pt:"Cancelar inscrição"};
function template(language:string,category:string,code:string){const m=msg[language]||msg.en;return {text:m[0]+"\n\n"+m[1]+" "+categories[category]+"\n\n"+code+"\n\n"+m[2],reply_markup:{inline_keyboard:[[{text:m[3],copy_text:{text:code}}],[{text:openHub[language]||openHub.en,url:"https://t.me/AOZV3CommunityBot?startapp"}],[{text:optoutLabels[language]||optoutLabels.en,url:"https://t.me/AOZV3CommunityBot?startapp=unsub_"+category}]]}}}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({ok:false,error:"forbidden"},403);
 const token=Deno.env.get("TELEGRAM_BOT_TOKEN"),base=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!token||!base||!service)return reply({ok:false,error:"configuration"},503);
 try{
  const raw=await req.text();if(raw.length>28000)return reply({ok:false,error:"invalid"},400);
  const b=JSON.parse(raw);if(!["promo_worker_tick","promo_capture_preview","promo_capture_approve"].includes(b.action)&&req.headers.get("origin")!==origin)return reply({ok:false,error:"forbidden"},403);
  const rest=async(path:string,method="GET",body?:object,prefer?:string)=>{
   const h:Record<string,string>={apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"};if(prefer)h.Prefer=prefer;
   const r=await fetch(base+"/rest/v1/"+path,{method,headers:h,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(7000)});
   if(!r.ok){console.warn("aoz_notify_db",method,r.status);throw Error("db")}
   const payload=await r.text();return payload.trim()?JSON.parse(payload):null
  };
  const rpc=(name:string,args={})=>rest("rpc/"+name,"POST",args);
  const uuid=(x:unknown)=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
  const serverlessEnabled=async()=>{try{return await rpc("aoz_promo_worker_enabled")===true}catch{return false}};
  const digestCapability=async(x:string)=>hex(await crypto.subtle.digest("SHA-256",enc.encode(x)));
  if(b.action==="promo_capture_preview"||b.action==="promo_capture_approve"){const result=await captureRequest(b,rpc,digestCapability);return reply(result.body,result.status);}
  if(b.action==="promo_worker_tick"){
   if(!await serverlessEnabled())return reply({ok:false,error:"disabled"},503);
   if(!uuid(b.id)||typeof b.capability!=="string"||! /^[0-9a-f]{64}$/.test(b.capability))return reply({ok:false,error:"denied"},403);
   const key=await digestCapability(b.capability);
   const job=await rpc("aoz_promo_worker_claim",{p_id:b.id,p_key_hash:key});
   if(job.error)return job.error==="disabled"?reply({ok:false,error:"disabled"},503):reply({ok:false,error:"denied"},403);
   if(job.state!=="claimed")return reply({ok:true,state:job.state,delay:job.delay||1});
   const result=await deliverPromoBatch({category:job.category,recipientIds:job.recipients,
    read:async target=>(await rest("aoz_subscribers?telegram_id=eq."+target+"&select=language,v3,v1,global_codes,blocked_at,consent_at"))[0]||null,
    send:async(target,language)=>{const response=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:target,...template(language,job.category,job.code)}),signal:AbortSignal.timeout(6000)});return {httpOk:response.ok,body:await response.json()};}});
   const done=await rpc("aoz_promo_worker_finish",{p_id:b.id,p_key_hash:key,p_lease:job.lease,p_results:result.rows,p_wait:result.wait});
   return done.error?reply({ok:false,error:"lease"},409):reply({ok:true,state:done.state,delay:done.delay,pending:done.pending});
  }
  const id=await identity(b.initData,token);if(!id)return reply({ok:false,error:"telegram_auth"},401);
  const read=async(target=id)=>(await rest("aoz_subscribers?telegram_id=eq."+target+"&select=language,v3,v1,global_codes,news,blocked_at,consent_at"))[0]||null;
  // Administrative access is a separate flag; delivery test results never grant or revoke it.
  const access=await rpc("aoz_admin_access",{p_actor:id});
  const owner=access.owner===true, promo=access.promo===true;
  const validId=(x:unknown)=>typeof x==="string"&&/^[1-9][0-9]{0,15}$/.test(x)&&Number.isSafeInteger(Number(x));
  const digest=async(x:string)=>hex(await crypto.subtle.digest("SHA-256",enc.encode(x)));
  if(b.action==="admin_access")return reply({ok:true,owner,promo});
  if(b.action==="promo_report"||b.action==="promo_profile"){
   if(!owner)return reply({ok:false,error:"owner_only"},403);
   if(typeof b.id!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.id))return reply({ok:false,error:"invalid"},400);
   const profile=b.action==="promo_profile";
   if((b.after!=null&&!validId(b.after))||(profile&&(!validId(b.target)||b.confirm!==true)))return reply({ok:false,error:"invalid"},400);
   const result=await rpc("aoz_notify_report",{p_actor:id,p_id:b.id,p_after:profile?0:(b.after||0),p_target:profile?b.target:null});
   if(result.error)return reply({ok:false,error:result.error},result.error==="not_found"?404:403);
   if(!profile)return reply({ok:true,...result});
   if(!result.rows?.some((r:{id:string})=>r.id===b.target))return reply({ok:false,error:"not_found"},404);
   // A requested private profile shortcut goes only to the signed owner, never the recipient.
   const tr=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:id,text:"AOZ Community Hub · "+b.target,reply_markup:{inline_keyboard:[[{text:"Открыть профиль / Open profile",url:"tg://user?id="+b.target}]]}}),signal:AbortSignal.timeout(6000)});
   const tj=await tr.json();
   return tr.ok&&tj.ok===true?reply({ok:true}):reply({ok:false,error:"profile_unavailable"},502);
  }

  if(["feedback_list","feedback_status","feedback_reply"].includes(b.action)){
   if(!owner)return reply({ok:false,error:"owner_only"},403);
   const uuid=(x:unknown)=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
   if(b.action==="feedback_list"){
    if(b.status!=null&&!["new","working","closed"].includes(b.status))return reply({ok:false,error:"invalid"},400);
    if(b.cursor!=null&&(!uuid(b.cursor.id)||typeof b.cursor.at!=="string"||!Number.isFinite(Date.parse(b.cursor.at))))return reply({ok:false,error:"invalid"},400);
    const r=await rpc("aoz_admin_feedback",{p_actor:id,p_action:"list",p_status:b.status??null,p_before:b.cursor?.at??null,p_cursor:b.cursor?.id??null});
    return r.error?reply({ok:false,error:r.error},403):reply({ok:true,...r});
   }
   if(!uuid(b.ticket)||b.confirm!==true)return reply({ok:false,error:"invalid"},400);
   if(b.action==="feedback_status"){
    const r=await rpc("aoz_admin_feedback",{p_actor:id,p_action:"status",p_ticket:b.ticket,p_status:b.status});
    return r.error?reply({ok:false,error:r.error},409):reply({ok:true});
   }
   if(typeof b.text!=="string"||b.text.trim().length<1||b.text.trim().length>2000)return reply({ok:false,error:"invalid"},400);
   const r=await rpc("aoz_admin_feedback",{p_actor:id,p_action:"reply_start",p_ticket:b.ticket,p_text:b.text});
   if(r.error)return reply({ok:false,error:r.error},409);
   const titles:Record<string,string>={ru:"Ответ на ваше обращение",en:"Reply to your feedback",es:"Respuesta a tu consulta",vi:"Phản hồi cho bạn",ar:"رد على ملاحظاتك",zh:"意見回饋回覆",hr:"Odgovor na vašu prijavu",it:"Risposta alla segnalazione",pt:"Resposta à sua solicitação"};
   let state="uncertain";
   try{const response=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:r.target,text:"AOZ Community Hub — "+(titles[r.language]||titles.en)+"\n\n"+r.text}),signal:AbortSignal.timeout(6000)});const j=await response.json();state=response.ok&&j.ok===true?"sent":j.ok===false?"failed":"uncertain"}catch{}
   await rpc("aoz_admin_feedback",{p_actor:id,p_action:"reply_finish",p_ticket:b.ticket,p_status:state});
   return reply({ok:true,state});
  }
  if(b.action==="admin_audit"){
   if(!owner)return reply({ok:false,error:"owner_only"},403);
   if(b.before!=null&&(typeof b.before!=="string"||! /^[1-9][0-9]{0,17}$/.test(b.before)))return reply({ok:false,error:"invalid"},400);
   const result=await rpc("aoz_admin_audit_list",{p_actor:id,p_before:b.before??null});
   return result.error?reply({ok:false,error:result.error},403):reply({ok:true,...result});
  }
  if(b.action==="admin_stats"){
   if(!owner)return reply({ok:false,error:"owner_only"},403);
   if(!["today","yesterday","7d","30d","all"].includes(b.period))return reply({ok:false,error:"invalid"},400);
   const result=await rpc("aoz_admin_stats",{p_actor:id,p_period:b.period});
   return result.error?reply({ok:false,error:result.error},403):reply({ok:true,stats:result});
  }
  if(b.action==="team_claim"){
   if(typeof b.invite!=="string"||! /^[0-9a-f]{48}$/.test(b.invite))return reply({ok:false,error:"invite_invalid"},400);
   const result=await rpc("aoz_admin_team_audited",{p_actor:id,p_action:"claim",p_hash:await digest(b.invite)});
   return result.error?reply({ok:false,error:result.error},403):reply({ok:true});
  }
  if(["team_list","team_invite","team_revoke","team_cancel"].includes(b.action)){
   if(!owner)return reply({ok:false,error:"owner_only"},403);
   const action=b.action.slice(5),args:Record<string,unknown>={p_actor:id,p_action:action};
   let invite="";
   if(action==="invite"||action==="revoke"){if(!validId(b.target))return reply({ok:false,error:"invalid"},400);args.p_target=b.target}
   if(action==="invite"){if(b.confirm!==true)return reply({ok:false,error:"invalid"},400);invite=Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,"0")).join("");args.p_hash=await digest(invite)}
   if(action==="revoke"||action==="cancel"){if(b.confirm!==true)return reply({ok:false,error:"invalid"},400)}
   if(action==="cancel"){if(typeof b.id!=="string"||! /^[0-9a-f-]{36}$/i.test(b.id))return reply({ok:false,error:"invalid"},400);args.p_invite=b.id}
   const result=await rpc("aoz_admin_team_audited",args);
   return result.error?reply({ok:false,error:result.error},409):reply({ok:true,...result,...(invite?{invite}: {})});
  }
  const prefs=async()=>{const x=await read();return x?{language:x.language,v3:x.v3,v1:x.v1,global_codes:x.global_codes,news:x.news,blocked:!!x.blocked_at}:null};
  // Recover only unclaimed personal jobs. A claimed send is never retried:
  // a transport timeout may mean Telegram has already accepted the message.
  const deliverWelcome=async()=>{
   const jobs=await rest("aoz_welcome_first?telegram_id=eq."+id+"&status=eq.pending&select=category,campaign_id");
   for(const job of jobs){
    const path="aoz_welcome_first?telegram_id=eq."+id+"&category=eq."+job.category;
    const claimed=await rest(path+"&status=eq.pending","PATCH",{status:"sending",updated_at:new Date().toISOString()},"return=representation");
    if(!claimed.length)continue;
    let state="uncertain";
    try{
     const u=await read();
     const c=job.campaign_id?(await rest("aoz_campaigns?id=eq."+job.campaign_id+"&select=category,promo_code,status"))[0]:null;
     if(!u||!u.consent_at||u.blocked_at||!u[fields[job.category]]||!c||c.status==="cancelled"||!c.promo_code||c.category!==job.category)state="skipped";
     else{
      const r=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:id,...template(u.language,c.category,c.promo_code)}),signal:AbortSignal.timeout(6000)});
      const j=await r.json();state=r.ok&&j.ok===true?"sent":j.ok===false?"failed":"uncertain";
      if(j.error_code===403)await rest("aoz_subscribers?telegram_id=eq."+id,"PATCH",{blocked_at:new Date().toISOString()},"return=minimal");
     }
    }catch{console.warn("aoz_welcome_delivery_uncertain")}
    await rest(path+"&status=eq.sending","PATCH",{status:state,updated_at:new Date().toISOString()},"return=minimal");
   }
  };
  const scheduleWelcome=async()=>{
   const task=deliverWelcome().catch(()=>console.warn("aoz_welcome_worker_failed"));
   const runtime=(globalThis as typeof globalThis & {EdgeRuntime?:{waitUntil:(p:Promise<void>)=>void}}).EdgeRuntime;
   if(runtime?.waitUntil)runtime.waitUntil(task);else await task;
  };
  if(b.action==="unsubscribe_category"){
   const category=b.category;
   if(b.confirm!==true||typeof category!=="string"||!["v1","v3","global","news"].includes(category)
     ||new URLSearchParams(b.initData).get("start_param")!=="unsub_"+category)return reply({ok:false,error:"invalid"},400);
   await rpc("aoz_notify_unsubscribe_category",{p_id:id,p_category:category});
   return reply({ok:true,owner,promo,preferences:await prefs()});
  }
  if(b.action==="status"){const preferences=await prefs();if(preferences)await scheduleWelcome();return reply({ok:true,owner,promo,preferences})}
  if(b.action==="save"){
   const p=b.preferences;if(!p||!langs.includes(p.language)||!["v3","v1","global_codes","news"].every(k=>typeof p[k]==="boolean"))return reply({ok:false,error:"invalid"},400);
   const enabled=p.v3||p.v1||p.global_codes||p.news;
   if(enabled&&b.consent!==true)return reply({ok:false,error:"consent"},400);
   await rpc("aoz_notify_save_first",{p_id:id,p_language:p.language,p_v3:p.v3,p_v1:p.v1,p_global:p.global_codes,p_news:p.news,p_consent:b.consent===true});
   if(enabled)await scheduleWelcome();
   return reply({ok:true,owner,promo,preferences:await prefs()})
  }
  // The news audience is separate from the message type. Existing subscriptions are read as-is.
  if(typeof b.action==="string"&&b.action.startsWith("news_")){
   if(!owner)return reply({ok:false,error:"owner_only"},403);
   const newsFields:Record<string,string>={...fields,hub:"news"};
   const categoriesWithHub:Record<string,string>={...categories,hub:"AOZ Community Hub"};
   const optOut:Record<string,string>={ru:"Отписаться",en:"Unsubscribe",es:"Cancelar suscripción",vi:"Hủy đăng ký",ar:"إلغاء الاشتراك",zh:"取消訂閱",hr:"Otkaži pretplatu",it:"Annulla iscrizione",pt:"Cancelar inscrição"};
   const newsHistory=()=>rpc("aoz_news_history",{p_actor:id});
   if(b.action==="news_history")return reply({ok:true,history:await newsHistory()});
   if(b.action==="news_translate"){
    const {category,sourceLanguage,targetLanguage,original}=b;
    if(!Object.hasOwn(newsFields,category)||!langs.includes(sourceLanguage)||!langs.includes(targetLanguage)||targetLanguage===sourceLanguage||
     typeof original!=="string"||!original.trim()||original.length>1000||original.includes("__AOZLINK_"))
      return reply({ok:false,error:"invalid"},400);
    const preview=await rpc("aoz_news_preview",{p_actor:id,p_category:category,p_messages:{[sourceLanguage]:original.trim()}});
    if(!preview.counts?.[targetLanguage])return reply({ok:false,error:"invalid"},400);
    if(Deno.env.get("AOZ_NEWS_CLOUDFLARE_CONFIRMED")==="false"||Deno.env.get("AOZ_BOARD_TRANSLATION_PROVIDER")!=="cloudflare")
     return reply({ok:false,error:"translation_unavailable"},503);
    const provider=createTranslationProvider(name=>Deno.env.get(name),fetch);
    if(!provider)return reply({ok:false,error:"translation_unavailable"},503);
    // Use the translation model's direct text response for non-Chinese locales.
    // Keep the reviewed Traditional Chinese target mapping for the zh audience.
    const direct=sourceLanguage!=="zh"&&targetLanguage!=="zh";
    const key=await digest(JSON.stringify([direct?"news-m2m-v2":"news-v1",sourceLanguage,targetLanguage,original.trim()]));
    const claim=await rpc("aoz_news_translate_claim",{p_actor:id,p_key:key});
    if(claim.state==="ready")return reply({ok:true,text:claim.text});
    if(claim.state!=="claimed")return reply({ok:false,error:"translation_"+claim.state},409);
    const links:string[]=[];
    const linkPattern=/https?:\/\/[^\s<>"']+/gi;
    let translated:string|null=null;
    try{
     if(direct){
      // Never send links to the translation model, and never substitute generated links.
      const input=original.trim().replace(linkPattern,(url:string)=>{links.push(url);return "";}).trim();
      if(input){
       const account=Deno.env.get("CLOUDFLARE_ACCOUNT_ID")!.trim(), cfToken=Deno.env.get("CLOUDFLARE_API_TOKEN")!.trim();
       const response=await fetch("https://api.cloudflare.com/client/v4/accounts/"+account+"/ai/run/@cf/meta/m2m100-1.2b",{
        method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+cfToken},
        body:JSON.stringify({text:input,source_lang:sourceLanguage,target_lang:targetLanguage}),
        redirect:"error",signal:AbortSignal.timeout(8000)
       });
       if(response.ok){
        const value=await response.json(), raw=value?.result?.translated_text??value?.translated_text;
        if(value?.success!==false&&typeof raw==="string"&&raw.trim()&&!/https?:\/\//i.test(raw)){
         const text=[raw.trim(),...links].join("\n\n");
         if(text.length<=1000)translated=text;
        }
       }
       if(!translated)console.warn("aoz_news_translation_result",JSON.stringify({model:"m2m100",status:response.status,target:targetLanguage}));
      }else if(links.length)translated=links.join("\n\n");
     }else{
      const input=original.trim().replace(linkPattern,(url:string)=>"__AOZLINK_"+(links.push(url)-1)+"__");
      const result=await provider({from:sourceLanguage,to:targetLanguage,title:input,description:""});
      if(result.outcome==="ready"){
       const raw=result.title;
       const matches=[...raw.matchAll(/__AOZLINK_(\d+)__/g)];
       if(!/https?:\/\//i.test(raw)&&matches.length===links.length
        &&links.every((_,index)=>matches.filter(m=>m[1]===String(index)).length===1)){
        const text=raw.replace(/__AOZLINK_(\d+)__/g,(_,n)=>links[Number(n)]);
        if(text.trim()&&text.length<=1000)translated=text;
       }
      }
      if(!translated)console.warn("aoz_news_translation_result",JSON.stringify({model:"gemma",outcome:result.outcome,target:targetLanguage}));
     }
    }catch{console.warn("aoz_news_translation_result",JSON.stringify({stage:"exception",target:targetLanguage}));}
    const saved=await rpc("aoz_news_translate_finish",{p_actor:id,p_key:key,p_attempt:claim.attempt,p_text:translated});
    return saved&&translated!==null?reply({ok:true,text:translated}):reply({ok:false,error:"translation_failed"},502);
   }
   if(b.action==="news_preview"||b.action==="news_queue"){
    const {category,sourceLanguage,original,translations}=b;
    if(!Object.hasOwn(newsFields,category)||!langs.includes(sourceLanguage)||typeof original!=="string"||!original.trim()||original.length>1000)
     return reply({ok:false,error:"invalid"},400);
    const messages:Record<string,string>={};
    if(translations!=null){
     if(typeof translations!=="object"||Array.isArray(translations)||Object.keys(translations).length>langs.length)
      return reply({ok:false,error:"invalid"},400);
     for(const [lang,value] of Object.entries(translations)){
      if(!langs.includes(lang)||typeof value!=="string"||value.length>1000)return reply({ok:false,error:"invalid"},400);
      if(value.trim())messages[lang]=value.trim();
     }
    }
    messages[sourceLanguage]=original.trim();
    const common={p_actor:id,p_category:category,p_messages:messages};
    if(b.action==="news_preview"){
     const result=await rpc("aoz_news_preview",common);
     return result.error?reply({ok:false,error:result.error},400):reply({ok:true,...result});
    }
    if(b.confirm!==true||typeof b.audienceToken!=="string"||! /^[a-f0-9]{32}$/.test(b.audienceToken))
     return reply({ok:false,error:"invalid"},400);
    const result=await rpc("aoz_news_queue",{...common,p_preview:b.audienceToken});
    return result.error?reply({ok:false,error:result.error},409):reply({ok:true,...result});
   }
   if(b.action==="news_batch"){
    const campaign=b.campaign;
    if(b.confirm!==true||typeof campaign!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(campaign))
     return reply({ok:false,error:"invalid"},400);
    const job=await rpc("aoz_news_batch",{p_actor:id,p_id:campaign});
    if(job.error)return reply({ok:false,error:job.error},409);
    if(!job.lease)return reply({ok:true,history:await newsHistory()});
    try{
     for(const target of job.recipients){
      let status="uncertain";
      try{
       const u=await read(target), locale=langs.includes(u?.language)?u.language:"en";
       const translated=job.messages?.[locale];
       if(!u?.consent_at||u.blocked_at||!u[newsFields[job.category]]||typeof translated!=="string")status="skipped";
       else{
        const deep=job.category==="hub"?"news":job.category;
        const response=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
         chat_id:target,text:categoriesWithHub[job.category]+"\n\n"+translated,link_preview_options:{is_disabled:true},
         reply_markup:{inline_keyboard:[[{text:openHub[locale],url:"https://t.me/AOZV3CommunityBot?startapp"}],[{text:optOut[locale],url:"https://t.me/AOZV3CommunityBot?startapp=unsub_"+deep}]]}
        }),signal:AbortSignal.timeout(6000)});
        const body=await response.json();
        status=response.ok&&body.ok===true?"sent":body.ok===false?"failed":"uncertain";
        if(body.error_code===403)await rest("aoz_subscribers?telegram_id=eq."+target,"PATCH",{blocked_at:new Date().toISOString()},"return=minimal");
       }
      }catch{console.warn("aoz_news_delivery_uncertain")}
      await rpc("aoz_news_delivery",{p_actor:id,p_id:campaign,p_lease:job.lease,p_target:target,p_status:status});
      await new Promise(r=>setTimeout(r,250));
     }
    }finally{await rpc("aoz_news_finish",{p_actor:id,p_id:campaign,p_lease:job.lease})}
    return reply({ok:true,history:await newsHistory()});
   }
   return reply({ok:false,error:"invalid"},400);
  }
  if(b.action==="promo_background_probe"){
   if(!owner)return reply({ok:false,error:"owner_only"},403);
   if(b.confirm!==true)return reply({ok:false,error:"invalid"},400);
   const probe=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,"0")).join("");
   const r=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:"@HUBCommunityDeskbot",text:"/aoz_probe "+probe}),signal:AbortSignal.timeout(6000)});
   const j=await r.json();return r.ok&&j.ok===true?reply({ok:true,probe:probe.slice(0,8)}):reply({ok:false,error:"wake_failed"},502);
  }
  if(!promo)return reply({ok:false,error:"owner_only"},403);
  const counts=()=>rpc("aoz_notify_counts"),history=()=>rpc("aoz_notify_history");
  if(b.action==="admin")return reply({ok:true,counts:await counts(),history:await history(),workerEnabled:await serverlessEnabled()});
  if(b.action==="promo_background_start"){
   if(!await serverlessEnabled())return reply({ok:false,error:"disabled"},503);
   if(b.confirm!==true||!uuid(b.id))return reply({ok:false,error:"invalid"},400);
   const capability=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,"0")).join("");
   const key=await digestCapability(capability);
   const result=await rpc("aoz_promo_background_start",{p_actor:id,p_id:b.id,p_key_hash:key});
   if(result.error)return reply({ok:false,error:result.error},409);
   try{
    // Private bot-to-bot wake only. Never expose this capability to the client or logs.
    const response=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:"@HUBCommunityDeskbot",text:"/aoz_worker "+b.id+" "+capability}),signal:AbortSignal.timeout(6000)});
    const answer=await response.json();
    if(response.ok&&answer.ok===true)return reply({ok:true,background:true,history:await history()});
    if(answer.ok===false){const released=await rpc("aoz_promo_background_release",{p_actor:id,p_id:b.id,p_key_hash:key});return reply({ok:false,error:released?"wake_failed":"wake_uncertain",fallback:released===true},502);}
   }catch{/* Delivery of the wake itself may be unknown. Do not start another sender here. */}
   return reply({ok:false,error:"wake_uncertain"},502);
  }
  if(b.action==="preview"||b.action==="queue"){
   const category=b.category,code=b.code;
   if(!Object.hasOwn(categories,category)||typeof code!=="string"||! /^[A-Za-z0-9_-]{1,64}$/.test(code))return reply({ok:false,error:"invalid_code"},400);
   if(b.action==="preview"){const c=await counts();return reply({ok:true,total:c[category],previews:Object.fromEntries(langs.map(l=>[l,template(l,category,code).text]))})}
   if(b.confirm!==true||!Number.isSafeInteger(b.expected)||b.expected<1)return reply({ok:false,error:"invalid"},400);
   const q=await rpc("aoz_admin_queue_audited",{p_actor:id,p_category:category,p_code:code,p_expected:b.expected});return q.error?reply({ok:false,error:q.error},409):reply({ok:true,...q});
  }
  if(b.action==="batch"){
   if(b.confirm!==true||typeof b.id!=="string"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.id))return reply({ok:false,error:"invalid"},400);
   const job=await rpc("aoz_admin_batch_audited",{p_actor:id,p_id:b.id});if(job.error)return reply({ok:false,error:job.error},409);
   try{
    for(const target of job.recipients){
     let state="uncertain",error_code:number|null=null,error_description:string|null=null;
     try{
      const u=await read(target);
      if(!u||!u.consent_at||u.blocked_at||!u[fields[job.category]]){state="skipped";error_description="Subscription unavailable or disabled";}
      else{
       const r=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:target,...template(u.language,job.category,job.code)}),signal:AbortSignal.timeout(6000)});
       const j=await r.json();state=r.ok&&j.ok===true?"sent":j.ok===false?"failed":"uncertain";
       if(state==="failed"){
        error_code=Number.isInteger(j.error_code)&&j.error_code>=100&&j.error_code<=599?j.error_code:null;
        error_description=typeof j.description==="string"?j.description.replace(/[\x00-\x1f\x7f]/g," ").replace(/https?:\/\/\S+/gi,"[link]").slice(0,256):null;
       }
       if(j.error_code===403){await rest("aoz_subscribers?telegram_id=eq."+target,"PATCH",{blocked_at:new Date().toISOString()},"return=minimal")}
      }
     }catch{if(state==="uncertain")error_description="Network or server error; delivery not confirmed";console.warn("aoz_notify_delivery_uncertain")}
     await rest("aoz_deliveries?campaign_id=eq."+b.id+"&telegram_id=eq."+target+"&status=eq.sending","PATCH",{status:state,updated_at:new Date().toISOString(),error_code,error_description},"return=minimal");
     await new Promise(r=>setTimeout(r,250));
    }
   }finally{await rpc("aoz_admin_finish_audited",{p_actor:id,p_id:b.id,p_lease:job.lease})}
   return reply({ok:true,history:await history()})
  }
  return reply({ok:false,error:"invalid"},400)
 }catch{return reply({ok:false,error:"server_error"},500)}
});
