import {buildMessage,classify} from "./messages.mjs";
const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async(req)=>{
 const key=req.headers.get("x-aoz-dispatch-key");
 if(req.method!=="POST"||!key||! /^[0-9a-f]{64}$/.test(key))return response({ok:false},403);
 const base=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),token=Deno.env.get("TELEGRAM_BOT_TOKEN");
 if(!base||!service||!token)return response({ok:false,error:"configuration"},503);
 const rpc=async(action:string,input:Record<string,unknown>={})=>{
  const r=await fetch(base+"/rest/v1/rpc/aoz_board_telegram_dispatch",{method:"POST",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},body:JSON.stringify({p_key:key,p_action:action,p_input:input}),signal:AbortSignal.timeout(5000)});
  if(!r.ok)throw Error("rpc");
  return await r.json();
 };
 if(new URL(req.url).pathname.endsWith("/cleanup")){
  const cleanup=async(action:string,input:Record<string,unknown>)=>{
   const result=await fetch(base+"/rest/v1/rpc/aoz_board_v09_scheduled_cleanup",{method:"POST",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},body:JSON.stringify({p_key:key,p_action:action,p_input:input}),signal:AbortSignal.timeout(5000)});
   if(!result.ok)throw Error("cleanup_rpc");
   return await result.json();
  };
  try{
   const claim=await cleanup("claim",{limit:20});
   if(claim.ok!==true)return response({ok:false},403);
   const paths=claim.paths;
   const pathPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-4]\.jpg$/;
   const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
   if(!Array.isArray(paths)||paths.length>20||new Set(paths).size!==paths.length||paths.some((x:unknown)=>typeof x!=="string"||!pathPattern.test(x)))throw Error("cleanup_paths");
   if(!paths.length)return response({ok:true,removed:0});
   if(typeof claim.lease_id!=="string"||!uuidPattern.test(claim.lease_id))throw Error("cleanup_lease");
   const removed=await fetch(base+"/storage/v1/object/aoz-board-v09-private",{method:"DELETE",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},body:JSON.stringify({prefixes:paths}),signal:AbortSignal.timeout(8000)});
   if(!removed.ok)throw Error("cleanup_storage");
   const finished=await cleanup("finish",{lease_id:claim.lease_id,paths});
   if(finished.ok!==true)throw Error("cleanup_finish");
   return response({ok:true,removed:paths.length});
  }catch{console.warn("board_scheduled_cleanup_failed");return response({ok:false,error:"cleanup"},503);}
 }
 let handled=0;
 try{
  for(let i=0;i<3;i++){
   const claim=await rpc("claim");
   if(!claim.ok)return response({ok:false},403);
   const j=claim.job;
   if(!j)break;
   let result:Record<string,unknown>;
   if(j.kind==="moderator_assigned"||j.kind==="moderation_pending"){
    let connected=false;
    try{
     const check=await fetch("https://api.telegram.org/bot"+token+"/getChat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:Number(j.recipient)}),signal:AbortSignal.timeout(5000)});
     const chat=await check.json();
     connected=check.ok&&chat.ok===true&&chat.result?.type==="private"&&String(chat.result.id)===j.recipient;
     result=connected?{}:chat.error_code===400||chat.error_code===403?{outcome:"failed",error:"bot_unavailable"}:{outcome:"retry",error:"chat_check"};
    }catch{result={outcome:"retry",error:"chat_check"};}
    if(connected){
     const auth=await rpc("authorize",{id:j.id,lease:j.lease});
     if(!auth.ok||auth.active!==true)result={outcome:"failed",error:"inactive"};
    }
   }else result={};
   if(!result.outcome)try{
    const payload=buildMessage(j);
    const r=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(8000)});
    result=classify(r.status,await r.json());
   }catch{result={outcome:"uncertain",error:"send_unconfirmed"};}
   const done=await rpc("finish",{id:j.id,lease:j.lease,...result});
   if(!done.ok)throw Error("finish");
   handled++;
   if(result.outcome==="retry")break;
  }
  return response({ok:true,handled});
 }catch{return response({ok:false,error:"dispatch"},503);}
});
