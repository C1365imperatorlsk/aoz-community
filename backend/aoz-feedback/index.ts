// Feedback: Telegram-signed identity, rate limit, delivery to the project owner only.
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


const types:Record<string,string>={bug:"Ошибка",calc:"Неверные расчёты",translation:"Ошибка перевода",idea:"Предложение",other:"Другое"};
const sections:Record<string,string>={build:"Строительство",titan:"Титаны",editor:"Редактор сообщений",download:"Скачать игру",plane:"Самолёты",officer:"Офицеры",tech:"Технологии",equip:"Экипировка",codes:"Промокоды",guide:"Гайды",events:"События",city:"Мой город",general:"Общие вопросы",other:"Другое"};
const cors={...headers,"Access-Control-Allow-Headers":"content-type"};
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST"||req.headers.get("origin")!==origin)return reply({ok:false,error:"forbidden"},403);
 const token=Deno.env.get("TELEGRAM_BOT_TOKEN"),base=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!token||!base||!service)return reply({ok:false,error:"configuration"},503);
 try{
 const limit=5*1024*1024+65536;
 const length=Number(req.headers.get("content-length")||0);
 if(length>limit)return reply({ok:false,error:"file"},413);
 const reader=req.body?.getReader();if(!reader)return reply({ok:false,error:"invalid"},400);
 let total=0;const chunks:Uint8Array[]=[];while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>limit){await reader.cancel();return reply({ok:false,error:"file"},413)}chunks.push(value)}
 const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}
 const f=await new Response(bytes,{headers:{"content-type":req.headers.get("content-type")||""}}).formData();
 const raw=f.get("initData");const id=await identity(raw,token);if(!id)return reply({ok:false,error:"telegram_auth"},401);
 const type=String(f.get("type")||""),section=String(f.get("section")||"general"),description=String(f.get("description")||"").trim(),language=String(f.get("language")||""),version=String(f.get("version")||"");
 if(!Object.hasOwn(types,type)||!Object.hasOwn(sections,section)||!description||description.length>600||!new Set(["ru","en","es","vi","ar","zh","hr","it","pt","de","nl","fr","zh-hans","ja","ko","th","tr","pl","ms","id"]).has(language)||! /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(version))return reply({ok:false,error:"invalid"},400);
 const build=String(f.get("build")||"");
 const displayVersion=build.startsWith(version+"-")&&/^\d{1,3}\.\d{1,3}\.\d{1,3}-preview\.\d{1,3}$/.test(build)?build:version;
 const file=f.get("photo");if(file!==null&&(!(file instanceof File)||file.size<1||file.size>5*1024*1024||!["image/jpeg","image/png","image/webp"].includes(file.type)))return reply({ok:false,error:"file"},400);
 if(file instanceof File){const a=new Uint8Array(await file.slice(0,12).arrayBuffer());const good=(file.type==="image/jpeg"&&a[0]===255&&a[1]===216&&a[2]===255)||(file.type==="image/png"&&a[0]===137&&a[1]===80&&a[2]===78&&a[3]===71)||(file.type==="image/webp"&&String.fromCharCode(...a.slice(0,4))==="RIFF"&&String.fromCharCode(...a.slice(8,12))==="WEBP");if(!good)return reply({ok:false,error:"file"},400)}
 const rest=async(path:string,body?:object)=>{const r=await fetch(base+"/rest/v1/"+path,{method:body?"POST":"GET",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error("db");return r.json()};
 const owners=await rest("aoz_notification_owner?singleton=eq.true&admin_enabled=eq.true&select=telegram_id");const owner=owners[0]?.telegram_id;if(!owner)return reply({ok:false,error:"configuration"},503);
 if(await rest("rpc/aoz_feedback_claim",{p_id:id})!==true)return reply({ok:false,error:"rate"},429);
 const u=JSON.parse(new URLSearchParams(String(raw)).get("user")||"{}");const username=typeof u.username==="string"&&/^[A-Za-z0-9_]{1,32}$/.test(u.username)?"@"+u.username:"—";
 const write=async(path:string,method:string,body:object,prefer:string)=>{const r=await fetch(base+"/rest/v1/"+path,{method,headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json",Prefer:prefer},body:JSON.stringify(body),signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error("db");const v=await r.text();return v?JSON.parse(v):null};
 const rows=await write("aoz_feedback_tickets","POST",{telegram_id:id,username:username==="—"?null:username,category:type,section,description,language,version:displayVersion,has_photo:file instanceof File},"return=representation");
 const ticket=rows[0].id;
 const message=["📩 AOZ Community Hub — обратная связь","Обращение: "+ticket,"Тип: "+types[type],"Раздел: "+sections[section],"Версия: "+displayVersion+" | Язык: "+language,"От: "+username+" (ID "+id+")","","Описание:",description].join("\n");
 const payload=new FormData();payload.set("chat_id",String(owner));
 if(file instanceof File){payload.set("document",file,"screenshot."+({"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[file.type]||"png"));payload.set("caption",message)}
 else payload.set("text",message);
 let state="uncertain",messageId=null;
 try{const r=await fetch("https://api.telegram.org/bot"+token+"/"+(file instanceof File?"sendDocument":"sendMessage"),{method:"POST",body:payload,signal:AbortSignal.timeout(20000)});
 const j=await r.json();state=r.ok&&j.ok===true?"sent":j.ok===false?"failed":"uncertain";if(state==="sent")messageId=j.result?.message_id??null;}catch{console.warn("aoz_feedback_notification_uncertain")}
 try{await write("aoz_feedback_tickets?id=eq."+ticket,"PATCH",{owner_delivery:state,owner_message_id:messageId},"return=minimal")}catch{console.warn("aoz_feedback_status_uncertain")}
 return reply({ok:true,ticket,owner_delivery:state});
 }catch{return reply({ok:false,error:"server_error"},500)}
});
