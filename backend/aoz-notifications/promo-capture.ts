type Rpc=(name:string,args:Record<string,unknown>)=>Promise<Record<string,unknown>>;
const id=(x:unknown,group=false)=>typeof x==='string'&&(group?/^-[1-9][0-9]{0,15}$/:/^[1-9][0-9]{0,15}$/).test(x)&&Number.isSafeInteger(Number(x));
export async function captureRequest(b:Record<string,unknown>,rpc:Rpc,digest:(x:string)=>Promise<string>){
 const approve=b.action==='promo_capture_approve';
 if(!approve&&b.action!=='promo_capture_preview')return {status:400,body:{ok:false,error:'invalid'}};
 if(typeof b.secret!=='string'||! /^[0-9a-f]{64}$/.test(b.secret)||!id(b.group,true)||!id(b.sender)||!id(b.owner)||!Number.isSafeInteger(b.message)||(b.message as number)<1||typeof b.code!=='string'||! /^[A-Za-z0-9_-]{4,64}$/.test(b.code)||!/[A-Za-z]/.test(b.code))return {status:403,body:{ok:false,error:'denied'}};
 if(approve&&(!Number.isSafeInteger(b.expected)||(b.expected as number)<1||typeof b.capability!=='string'||! /^[0-9a-f]{64}$/.test(b.capability)))return {status:400,body:{ok:false,error:'invalid'}};
 const q=await rpc('aoz_promo_capture',{p_secret_hash:await digest(b.secret),p_group:b.group,p_sender:b.sender,p_message:b.message,p_code:b.code,p_actor:b.owner,p_action:approve?'approve':'preview',p_expected:approve?b.expected:null,p_key_hash:approve?await digest(b.capability as string):null});
 return {status:q.error?q.error==='denied'?403:q.error==='disabled'?503:409:200,body:{ok:!q.error,...q}};
}
