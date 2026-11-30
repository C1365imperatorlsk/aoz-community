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
 let handled=0;
 try{
  for(let i=0;i<3;i++){
   const claim=await rpc("claim");
   if(!claim.ok)return response({ok:false},403);
   const j=claim.job;
   if(!j)break;
   let result:Record<string,unknown>;
   try{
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
