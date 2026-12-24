type Subscriber={language?:string,consent_at?:unknown,blocked_at?:unknown,v3?:boolean,v1?:boolean,global_codes?:boolean};
type ResponseBody={ok?:boolean,error_code?:number,description?:string,parameters?:{retry_after?:number}};
type Delivery={id:string,status:"sent"|"failed"|"skipped"|"uncertain"|"pending",error_code:number|null,error_description:string|null};
const fields={v3:"v3",v1:"v1",global:"global_codes"} as const;
const safeReason=(raw:unknown)=>typeof raw==="string"?raw.replace(/[\x00-\x1f\x7f]/g," ").replace(/https?:\/\/\S+/gi,"[link]").slice(0,256):null;
export async function deliverPromoBatch({category,recipientIds,read,send}:{category:keyof typeof fields,recipientIds:string[],read:(id:string)=>Promise<Subscriber|null>,send:(id:string,language:string)=>Promise<{httpOk:boolean,body:ResponseBody}>}):Promise<{rows:Delivery[],wait:number}>{
 if(!Object.hasOwn(fields,category)||recipientIds.length>10||new Set(recipientIds).size!==recipientIds.length||recipientIds.some(id=>! /^[1-9][0-9]{0,15}$/.test(id)||!Number.isSafeInteger(Number(id))))throw Error("invalid batch");
 let wait=1;
 const rows=await Promise.all(recipientIds.map(async id=>{
  let row:Delivery={id,status:"uncertain",error_code:null,error_description:null};
  try{
   const u=await read(id);
   if(!u?.consent_at||u.blocked_at||!u[fields[category]])return {...row,status:"skipped" as const,error_description:"Subscription unavailable or disabled"};
   const {httpOk,body}=await send(id,u.language||"en");
   if(httpOk&&body.ok===true)return {...row,status:"sent" as const};
   if(body.ok===false){
    const code=Number.isInteger(body.error_code)&&Number(body.error_code)>=100&&Number(body.error_code)<=599?Number(body.error_code):null;
    row={...row,status:"failed",error_code:code,error_description:safeReason(body.description)};
    if(code===429){
     const retry=Number(body.parameters?.retry_after);
     const pause=Number.isFinite(retry)&&retry>0?Math.ceil(retry):10;
     // Never retry before Telegram's explicit wait, or after the capability horizon.
     if(pause<=86400){wait=Math.max(wait,pause);row.status="pending";}
    }
    return row;
   }
   return {...row,error_description:"Network or server error; delivery not confirmed"};
  }catch{return {...row,error_description:"Network or server error; delivery not confirmed"}}
 }));
 return {rows,wait};
}
