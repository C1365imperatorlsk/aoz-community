// Telegram entrypoint shared by the private pilot and the board API.
const origin="https://c1365imperatorlsk.github.io";
const headers={"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply=(x:object,status=200)=>new Response(JSON.stringify(x),{status,headers});
const enc=new TextEncoder();
const hex=(a:ArrayBuffer)=>Array.from(new Uint8Array(a),b=>b.toString(16).padStart(2,"0")).join("");
const eq=(a:string,b:string)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
async function hmac(key:Uint8Array<ArrayBuffer>,data:string){const k=await crypto.subtle.importKey("raw",key,{name:"HMAC",hash:"SHA-256"},false,["sign"]);return crypto.subtle.sign("HMAC",k,enc.encode(data))}
async function identity(raw:unknown,token:string){
 if(typeof raw!=="string"||raw.length>12000||!raw)return null;
 const q=new URLSearchParams(raw);const seen=new Set<string>();for(const [k] of q){if(seen.has(k))return null;seen.add(k)}
 const hash=q.get("hash");if(!hash||! /^[a-f0-9]{64}$/.test(hash))return null;
 q.delete("hash");const data=[...q.entries()].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0).map(([k,v])=>k+"="+v).join("\n");
 const key=await hmac(enc.encode("WebAppData"),token);
 if(!eq(hex(await hmac(new Uint8Array(key),data)),hash))return null;
 const t=Number(q.get("auth_date")),now=Math.floor(Date.now()/1000);
 if(!Number.isSafeInteger(t)||t>now+60||now-t>1800)return null;
 try{
  const u=JSON.parse(q.get("user")||"null");
  if(!Number.isSafeInteger(u?.id)||u.id<=0)return null;
  return {
   id:String(u.id),
   username:typeof u.username==="string"&&/^[A-Za-z0-9_]{1,32}$/.test(u.username)?u.username:null,
   language:boardLanguage(u.language_code)
  };
 }catch{return null}
}


const bucket="aoz-board-private";
const fields="id,game_version,world,city_level,power,price,currency,title,description,image_count,status,created_at,published_at,expires_at,updated_at";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const clean=(x:unknown,max:number,min=0)=>typeof x==="string"&&x.trim().length>=min&&x.trim().length<=max?x.trim():null;

type BoardObject=Record<string,unknown>;
type BoardIdentity={id:string;username:string|null;language:string|null};
type BoardRpc=(name:string,input:BoardObject)=>Promise<BoardObject>;
const boardBucket="aoz-board-v09-private";
const maxRequestBytes=3_600_000;
const maxImageBytes=500_000;
const maxImageSide=1920;
const languageCodes=new Set(["ru","en","es","vi","ar","zh","hr","it","pt","de","nl","fr","zh-hans","ja","ko","th","tr","pl","ms","id","ka"]);
const boardActions=new Set([
 "access","list","mine","detail","translation","moderation_translation","contact","images","create","edit","renew","delete","close", "report","block",
 "managed","moderate","admin","set_user","categories","set_category","set_settings","resolve_report","translation_settings","notifications","accept_rules","moderation_alerts",
 "read_notifications","blocks","delegate_create","delegate_preview","delegate_accept","delegate_link"
]);
const uploadActions=new Set(["create","edit","renew","delegate_create"]);
const imageObjectPath=new RegExp(`^${uuid.source.slice(1,-1)}/${uuid.source.slice(1,-1)}/[0-4]\\.jpg$`);
const responseStatus:Record<string,number>={
 invalid:400, image:400, telegram_auth:401, forbidden:403, owner_only:403, disabled:403, blocked:403,
 not_found:404, processed:409, contact_unavailable:409, state:409, conflict:409, limit:409, rate:429, configuration:503, unavailable:503, server:500
};

function boardLanguage(value:unknown){
 if(typeof value!=="string")return null;
 const tag=value.toLowerCase().trim().replaceAll("_","-");
 if(/^zh-(?:hans|cn|sg|my)(?:-|$)/.test(tag))return "zh-hans";
 if(/^zh-(?:hant|tw|hk|mo)(?:-|$)/.test(tag))return "zh";
 let lang=tag.split("-",1)[0];if(lang==="in")lang="id";
 return languageCodes.has(lang)?lang:null;
}

function v09Origin():string|null{
 const value=Deno.env.get("AOZ_BOARD_V09_ORIGIN");
 if(value===undefined)return origin;
 try{
  const url=new URL(value);
  const secure=url.protocol==="https:"||url.protocol==="http:"&&["127.0.0.1","localhost","[::1]"].includes(url.hostname);
  return secure&&url.origin===value?value:null;
 }catch{return null;}
}

function corsResponse(response:Response,requestOrigin:string|null){
 if(requestOrigin===null||requestOrigin===origin)return response;
 const adjusted=new Headers(response.headers);
 adjusted.set("Access-Control-Allow-Origin",requestOrigin);
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers:adjusted});
}

function objectValue(value:unknown):BoardObject|null{
 return value!==null&&typeof value==="object"&&!Array.isArray(value)?value as BoardObject:null;
}

async function limitedBytes(stream:ReadableStream<Uint8Array>|null,limit:number){
 if(!stream)return null;
 const reader=stream.getReader(),chunks:Uint8Array[]=[];
 let length=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   length+=value.byteLength;
   if(length>limit){await reader.cancel();return null;}
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 const bytes=new Uint8Array(length);
 let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return bytes;
}

async function parseBody(req:Request){
 const header=req.headers.get("content-length");
 if(header!==null&&(!/^\d+$/.test(header)||Number(header)>maxRequestBytes))return null;
 const bytes=await limitedBytes(req.body,maxRequestBytes);
 if(!bytes)return null;
 try{return objectValue(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)));}
 catch{return null;}
}

function cleanBoardJpeg(bytes:Uint8Array<ArrayBuffer>):Uint8Array<ArrayBuffer>|null{
 if(bytes.length<16||bytes.length>maxImageBytes||bytes[0]!==0xff||bytes[1]!==0xd8)return null;
 let offset=2,components=0,inScan=false,scanSeen=false;
 let quantization=false,huffman=false;
 const profiles:{start:number;end:number}[]=[];
 while(offset<bytes.length){
  if(inScan){
   if(bytes[offset]!==0xff){offset++;continue;}
   while(bytes[offset+1]===0xff)offset++;
   const next=bytes[offset+1];
   if(next===0||next>=0xd0&&next<=0xd7){offset+=2;continue;}
   inScan=false;
  }
  const markerStart=offset;
  if(bytes[offset++]!==0xff)return null;
  while(bytes[offset]===0xff)offset++;
  const marker=bytes[offset++];
  if(marker===0xd9){
   if(!scanSeen||offset!==bytes.length)return null;
   return withoutJpegProfiles(bytes,profiles);
  }
  if(offset+2>bytes.length)return null;
  const length=bytes[offset]*256+bytes[offset+1];
  const start=offset+2,end=offset+length;
  if(length<2||end>bytes.length)return null;
  if(marker===0xe0){
   // Canvas-produced JFIF headers are accepted without embedded thumbnails.
   if(offset!==4||length!==16||String.fromCharCode(...bytes.subarray(start,start+5))!=="JFIF\0"||bytes[start+12]||bytes[start+13])return null;
  }else if(marker===0xe2){
   // Browser canvases can include an ICC profile. Strip it before storing the JPEG.
   if(scanSeen||length<17||String.fromCharCode(...bytes.subarray(start,start+12))!=="ICC_PROFILE\0")return null;
   if(bytes[start+12]<1||bytes[start+12]>bytes[start+13])return null;
   profiles.push({start:markerStart,end});
  }else if(marker===0xc0||marker===0xc1||marker===0xc2){
   const height=bytes[start+1]*256+bytes[start+2],width=bytes[start+3]*256+bytes[start+4];
   if(components||bytes[start]!==8||!height||!width||height>maxImageSide||width>maxImageSide)return null;
   components=bytes[start+5];
   if(![1,3].includes(components)||length!==8+3*components)return null;
  }else if(marker===0xdb){
   if(length<67)return null;
   quantization=true;
  }else if(marker===0xc4){
   if(length<19)return null;
   huffman=true;
  }else if(marker===0xdd){
   if(length!==4)return null;
  }else if(marker===0xda){
   const count=bytes[start];
   if(!components||!quantization||!huffman||count<1||count>components||length!==6+2*count)return null;
   scanSeen=true;
   inScan=true;
  }else{
   // Reject metadata segments, comments, unknown frames and extra payloads.
   return null;
  }
  offset=end;
 }
 return null;
}

function withoutJpegProfiles(bytes:Uint8Array<ArrayBuffer>,profiles:{start:number;end:number}[]){
 if(!profiles.length)return bytes;
 const clean=new Uint8Array(bytes.length-profiles.reduce((total,profile)=>total+profile.end-profile.start,0));
 let input=0,output=0;
 for(const profile of profiles){
  clean.set(bytes.subarray(input,profile.start),output);
  output+=profile.start-input;
  input=profile.end;
 }
 clean.set(bytes.subarray(input),output);
 return clean;
}

function readBoardImages(value:unknown){
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length>5)return null;
 const images:Uint8Array<ArrayBuffer>[]=[];
 for(const encoded of value){
  if(typeof encoded!=="string"||encoded.length>Math.ceil(maxImageBytes/3)*4||encoded.length%4!==0||! /^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return null;
  const bytes=cleanBoardJpeg(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));
  if(!bytes)return null;
  images.push(bytes);
 }
 return images;
}

function boardResponse(result:BoardObject){
 if(result.ok===true)return reply(result);
 const error=typeof result.error==="string"&&/^[a-z][a-z_]{0,39}$/.test(result.error)?result.error:"server";
 return reply({ok:false,error},Object.hasOwn(responseStatus,error)?responseStatus[error]:400);
}

function connectBoard(base:string,service:string){
 const auth={apikey:service,Authorization:"Bearer "+service};
 const rpc:BoardRpc=async(name,input)=>{
  const r=await fetch(`${base}/rest/v1/rpc/${name}`,{
   method:"POST",headers:{...auth,"Content-Type":"application/json"},body:JSON.stringify(input),signal:AbortSignal.timeout(8000)
  });
  if(!r.ok){console.warn("board_v09_db",r.status);throw Error("db");}
  const value=objectValue(await r.json());
  if(!value)throw Error("db_response");
  return value;
 };
 function storage(route:string,method:string,body?:BodyInit,type="application/json",newObject=false){
  return fetch(`${base}/storage/v1/${route}`,{
   method,headers:{...auth,"Content-Type":type,...(newObject?{"x-upsert":"false"}:{})},body,signal:AbortSignal.timeout(8000)
  });
 }
 return {rpc,storage};
}

type BoardConnection=ReturnType<typeof connectBoard>;

function checkedPaths(value:unknown,max:number){
 if(!Array.isArray(value)||value.length>max||value.some(x=>typeof x!=="string"||!imageObjectPath.test(x)))throw Error("image_path");
 if(new Set(value).size!==value.length)throw Error("image_path");
 return value as string[];
}

async function uploadBoardImage(connection:BoardConnection,path:string,bytes:Uint8Array<ArrayBuffer>,digest:string){
 const route=`object/${boardBucket}/${path}`;
 const r=await connection.storage(route,"POST",bytes,"image/jpeg",true);
 if(r.ok)return;
 if(r.status!==409){
  if(r.status!==400)throw Error("storage_upload");
  const data=objectValue(await r.json().catch(()=>null));
  if(data?.error!=="Duplicate"&&data?.message!=="The resource already exists")throw Error("storage_upload");
 }
 // Retrying the same revision must never replace an existing image.
 const current=await connection.storage(`object/authenticated/${boardBucket}/${path}`,"GET");
 const existing=current.ok?await limitedBytes(current.body,maxImageBytes):null;
 if(!existing||!eq(hex(await crypto.subtle.digest("SHA-256",existing)),digest))throw Error("storage_conflict");
}

async function uploadRevision(connection:BoardConnection,call:(action:string,input:BoardObject)=>Promise<BoardObject>,action:string,request:BoardObject,input:BoardObject){
 const listing=objectValue(input.listing);
 if(listing&&/(^|[^a-z0-9_])@[a-z0-9_]{5,32}([^a-z0-9_]|$)|\+[0-9][0-9 ()-]{8,}[0-9]/i.test([listing.title,listing.description,listing.world].filter(v=>typeof v==="string").join(" ")))return reply({ok:false,error:"invalid"},400);
 const images=readBoardImages(request.images);
 const keepImages=request.keep_images===true||(action==="renew"&&request.keep_images===undefined&&images?.length===0);
 if(!images||keepImages&&images.length>0||request.keep_images!==undefined&&typeof request.keep_images!=="boolean")return reply({ok:false,error:"image"},400);
 const digests=await Promise.all(images.map(async bytes=>hex(await crypto.subtle.digest("SHA-256",bytes))));
 const staged=await call(action,{...input,keep_images:keepImages,image_count:images.length,image_digests:digests});
 if(staged.ok!==true)return boardResponse(staged);
 const {id,revision_id,status}=staged;
 if(typeof id!=="string"||!uuid.test(id)||typeof revision_id!=="string"||!uuid.test(revision_id))throw Error("upload_state");
 const paths=checkedPaths(staged.paths,5);
 if(status!=="uploading"){
  if(paths.length!==0)throw Error("upload_state");
  return reply({ok:true,id,revision_id,status,...(action==="delegate_create"&&typeof staged.token==="string"&&uuid.test(staged.token)?{token:staged.token}:{})});
 }
 if(paths.length!==images.length||paths.some((path,index)=>path!==`${id}/${revision_id}/${index}.jpg`))throw Error("upload_state");
 // A failed transfer leaves a retryable reservation; cleanup reclaims abandoned revisions.
 await Promise.all(paths.map((path,index)=>uploadBoardImage(connection,path,images[index],digests[index])));
 const completed=await call(action==="delegate_create"?"delegate_finalize":"finalize_upload",{id,revision_id});
 if(completed.ok!==true)return boardResponse(completed);
 return reply({ok:true,id,revision_id,status:completed.status??"pending",...(action==="delegate_create"&&typeof completed.token==="string"&&uuid.test(completed.token)?{token:completed.token}:{})});
}

async function signBoardImages(result:BoardObject,connection:BoardConnection,base:string){
 const paths=checkedPaths(result.paths,5);
 const deadline=result.expires_at==null?null:typeof result.expires_at==="string"?Date.parse(result.expires_at):NaN;
 const seconds=deadline===null?120:Math.min(120,Math.floor((deadline-Date.now())/1000)-8);
 if(!Number.isFinite(seconds)||seconds<1)return reply({ok:false,error:"not_found"},404);
 const urls=await Promise.all(paths.map(async path=>{
  const signedPath=`/object/sign/${boardBucket}/${path}`;
  const r=await connection.storage(signedPath.slice(1),"POST",JSON.stringify({expiresIn:seconds}));
  if(!r.ok)throw Error("storage_sign");
  const payload=objectValue(await r.json());
  const signed=payload?.signedURL;
  if(typeof signed!=="string"||!signed.startsWith(`${signedPath}?token=`))throw Error("storage_sign");
  const url=new URL(base+"/storage/v1"+signed);
  if(url.origin!==new URL(base).origin||url.pathname!==`/storage/v1${signedPath}`||!url.searchParams.get("token")||url.hash)throw Error("storage_sign");
  return url.href;
 }));
 return reply({ok:true,urls});
}

async function cachedBoardFeed(result:BoardObject,rpc:BoardRpc,actor:string,lang:string,base:string){
 if(!Array.isArray(result.listings))throw Error("feed_response");
 const listings=result.listings.map(objectValue);
 const revisions=new Map<string,string>();
 for(const item of listings){
  if(typeof item?.id==="string"&&uuid.test(item.id)&&typeof item.revision_id==="string"&&uuid.test(item.revision_id)){
   revisions.set(item.id,item.revision_id);
  }
 }
 const ids=[...revisions.keys()].slice(0,20);
 if(!ids.length)return result;
 try{
  const cached=await rpc("aoz_board_v09_translation_cached",{p_actor:actor,p_ids:ids,p_lang:lang});
  if(cached.ok!==true||!Array.isArray(cached.translations))return result;
  const translations=new Map<string,BoardObject>();
  for(const raw of cached.translations){
   const item=objectValue(raw);
   if(typeof item?.id==="string"&&typeof item.revision_id==="string"&&revisions.get(item.id)===item.revision_id&&item.state==="ready"&&typeof item.title==="string"&&typeof item.description==="string"){
    translations.set(item.id,{state:"ready",title:item.title,description:item.description});
   }
  }
  // Enqueue only a small first batch of approved, currently visible cache misses.
  if(boardTranslationConfigured()){
   const missing=ids.filter(id=>!translations.has(id)).slice(0,3);
   for(const id of missing){
    const item=await rpc("aoz_board_v09_translation_get",{p_actor:actor,p_listing:id,p_lang:lang,p_enqueue:true});
    if(item.ok!==true)continue;
    if(item.state==="pending")translations.set(id,{state:"pending"});
    else if(item.state==="ready"&&item.revision_id===revisions.get(id)&&typeof item.title==="string"&&typeof item.description==="string")
     translations.set(id,{state:"ready",title:item.title,description:item.description});
   }
   if([...translations.values()].some(item=>item.state==="pending"))wakeBoardTranslator(base);
  }
  return {...result,listings:listings.map(listing=>typeof listing?.id==="string"&&translations.has(listing.id)?{...listing,translation:translations.get(listing.id)}:listing)};
 }catch{return result;}
}

function wakeBoardTranslator(base:string){
 const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();
 if(!service)return;
 const runtime=(globalThis as any).EdgeRuntime;
 if(typeof runtime?.waitUntil!=="function"){console.warn("board_translation_runtime_unavailable");return;}
 runtime.waitUntil((async()=>{
  // Domain-separated server-only HMAC; never send the underlying service key.
  const proof=hex(await hmac(enc.encode(service),"aoz-board-translator/internal/v1"));
  const response=await fetch(base+"/functions/v1/aoz-board-translator",{
   method:"POST",headers:{"x-aoz-board-internal-proof":proof},redirect:"error",signal:AbortSignal.timeout(55000)
  });
  if(!response.ok)console.warn("board_translation_worker_http:"+response.status);
  else {
   const result=await response.json();
   if(["disabled","failed","rate_limited","quota","empty","batch_complete"].includes(result?.state))console.info("board_translation_worker_state:"+result.state);
  }
 })().catch(()=>{console.warn("board_translation_worker_unreachable");}));
}
function boardTranslationConfigured(){
 const env=(name:string)=>Deno.env.get(name)?.trim();
 const provider=env("AOZ_BOARD_TRANSLATION_PROVIDER");
 const issues:string[]=[];
 if(!env("SUPABASE_SERVICE_ROLE_KEY"))issues.push("server_auth_missing");
 if(provider==="cloudflare"){
  if(!/^[a-f0-9]{32}$/i.test(env("CLOUDFLARE_ACCOUNT_ID")??""))issues.push("account_id_format");
  if(!env("CLOUDFLARE_API_TOKEN"))issues.push("api_token_missing");
  if(env("AOZ_BOARD_CLOUDFLARE_FREE_CONFIRMED")!=="true")issues.push("free_flag");
  if(env("AOZ_BOARD_CLOUDFLARE_BUDGET_CONFIRMED")!=="true")issues.push("budget_flag");
 }else if(provider!=="azure"&&provider!=="gemini")issues.push("provider_not_selected");
 if(issues.length){console.warn("board_translation_config:"+issues.join(","));return false;}
 if(provider==="azure"){
  const region=env("AZURE_TRANSLATOR_REGION");
  return !!env("AZURE_TRANSLATOR_KEY")&&env("AOZ_BOARD_TRANSLATION_F0_CONFIRMED")==="true"
   &&(!region||/^[a-z0-9-]+$/i.test(region));
 }
 if(provider==="cloudflare"){
  return /^[a-f0-9]{32}$/i.test(env("CLOUDFLARE_ACCOUNT_ID")??"")&&!!env("CLOUDFLARE_API_TOKEN")
   &&env("AOZ_BOARD_CLOUDFLARE_FREE_CONFIRMED")==="true"
   &&env("AOZ_BOARD_CLOUDFLARE_BUDGET_CONFIRMED")==="true";
 }
 if(provider==="gemini"){
  return !!env("GEMINI_API_KEY")&&env("AOZ_BOARD_GEMINI_FREE_CONFIRMED")==="true"
   &&/^gemini-[a-z0-9][a-z0-9.-]{1,79}$/i.test(env("GEMINI_TRANSLATOR_MODEL")??"");
 }
 return false;
}

async function privateChat(id:string):Promise<BoardObject|null>{
 const token=Deno.env.get("TELEGRAM_BOT_TOKEN");
 if(!token||!Number.isSafeInteger(Number(id))||Number(id)<1)return null;
 try{
  const result=await fetch("https://api.telegram.org/bot"+token+"/getChat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:Number(id)}),signal:AbortSignal.timeout(6000)});
  if(!result.ok)return null;
  const value=objectValue(await result.json()),chat=objectValue(value?.result);
  return value?.ok===true&&String(chat?.id)===id&&chat?.type==="private"?chat:null;
 }catch{return null;}
}
async function currentSellerUsername(id:string):Promise<string|null>{
 const chat=await privateChat(id);
 return typeof chat?.username==="string"&&/^[A-Za-z0-9_]{5,32}$/.test(chat.username)?chat.username:null;
}

async function boardV09(request:BoardObject,actor:BoardIdentity,base:string,service:string){
 const {action,api,initData,images,...input}=request;
 if(typeof action!=="string"||!boardActions.has(action))return reply({ok:false,error:"invalid"},400);
 if(JSON.stringify(input).length>16_000||images!==undefined&&!uploadActions.has(action))return reply({ok:false,error:"invalid"},400);
 const lang=boardLanguage(input.lang)??actor.language??"en";
 input.lang=lang;
 const connection=connectBoard(base,service);
 const call=(p_action:string,p_input:BoardObject)=>connection.rpc(p_action.startsWith("delegate_")||p_action==="contact_target"?"aoz_board_v09_delegate":"aoz_board_v09",{p_actor:actor.id,p_username:actor.username,p_action,p_input});
 // Never accept proof fields or a seller identity from the client.
 delete input.verified_chat;
 delete input.verified_seller;
 if(action==="set_user"&&input.role==="moderator"){
  const access=await call("access",{lang});
  if(access.role!=="owner"||access.rules_accepted!==true)return reply({ok:false,error:"forbidden"},403);
  const target=String(input.telegram_id);
  if(!/^[1-9][0-9]{0,15}$/.test(target)||!Number.isSafeInteger(Number(target)))return reply({ok:false,error:"invalid"},400);
  if(!await privateChat(target))return reply({ok:false,error:"bot_unavailable"},409);
  input.verified_chat=target;
 }
 if(action==="moderate"&&(input.decision==="approve"||input.decision==="restore")){
  const capability=await call("access",{lang});
  if(capability.review_team===true){
   const check=await call("review_target",input);
   if(check.ok!==true)return boardResponse(check);
   if(typeof check.seller!=="string"||!await currentSellerUsername(check.seller))return reply({ok:false,error:"contact_unavailable"},409);
   input.verified_seller=check.seller;
  }
 }
 if(action==="create"&&input.seller_mode==="self"){
  const listing=objectValue(input.listing);
  if(listing?.contact!==true||!actor.username)return reply({ok:false,error:"contact_unavailable"},409);
  const verified=await currentSellerUsername(actor.id);
  if(!verified||verified.toLowerCase()!==actor.username.toLowerCase())return reply({ok:false,error:"contact_unavailable"},409);
 }
 if(uploadActions.has(action))return uploadRevision(connection,call,action,request,input);
 if(action==="delegate_preview"){
  if(typeof input.token!=="string"||!uuid.test(input.token))return reply({ok:false,error:"invalid"},400);
  const result=await call(action,input);if(result.ok!==true)return boardResponse(result);
  const signed=await signBoardImages(result,connection,base);if(!signed.ok)return signed;
  const imageResult=objectValue(await signed.json());
  return reply({ok:true,listing:result.listing,urls:imageResult?.urls??[]});
 }
 if(action==="delegate_accept"||action==="delegate_link"){
  if(action==="delegate_accept"&&(typeof input.token!=="string"||!uuid.test(input.token)||input.accepted!==true))return reply({ok:false,error:"invalid"},400);
  if(action==="delegate_link"&&(typeof input.id!=="string"||!uuid.test(input.id)))return reply({ok:false,error:"invalid"},400);
  if(action==="delegate_accept"){
   const preview=await call("delegate_preview",{token:input.token,lang});if(preview.ok!==true)return boardResponse(preview);
   const verified=await currentSellerUsername(actor.id);if(!verified||verified.toLowerCase()!==actor.username?.toLowerCase())return reply({ok:false,error:"contact_unavailable"},409);
  }
  return boardResponse(await call(action,input));
 }
 if(action==="contact"){
  if(typeof input.id!=="string"||!uuid.test(input.id))return reply({ok:false,error:"invalid"},400);
  const target=await call("contact_target",input);
  if(target.ok!==true)return boardResponse(target);
  if(typeof target.seller_id!=="string"||!/^\d{1,16}$/.test(target.seller_id))return reply({ok:false,error:"contact_unavailable"},409);
  // Resolve by immutable ID, never open a stale/reassigned stored username.
  const username=await currentSellerUsername(target.seller_id);
  return username?reply({ok:true,username}):reply({ok:false,error:"contact_unavailable"},409);
 }

 if(action==="translation_settings"){
  const access=await call("access",{lang});
  if(access.rules_accepted!==true)return reply({ok:false,error:"rules_required"},403);
  if(input.enabled!==undefined&&typeof input.enabled!=="boolean")return reply({ok:false,error:"invalid"},400);
  return boardResponse(await connection.rpc("aoz_board_v09_translation_admin",{p_actor:actor.id,p_enabled:input.enabled??null}));
 }

 if(action==="moderation_translation"){
  if(typeof input.id!=="string"||!uuid.test(input.id)||typeof input.revision_id!=="string"||!uuid.test(input.revision_id))return reply({ok:false,error:"invalid"},400);
  const access=await call("access",{lang});
  if(access.allowed!==true||access.rules_accepted!==true||!["owner","moderator"].includes(String(access.role)))return reply({ok:false,error:"forbidden"},403);
  if(input.enqueue!==undefined&&typeof input.enqueue!=="boolean"||input.override!==undefined&&typeof input.override!=="boolean")return reply({ok:false,error:"invalid"},400);
  if(input.override===true&&(access.role!=="owner"||input.enqueue!==true))return reply({ok:false,error:"forbidden"},403);
  const configured=input.enqueue===true&&boardTranslationConfigured();
  const translated=await connection.rpc("aoz_board_v09_moderation_translation_control",{p_actor:actor.id,p_listing:input.id,p_revision:input.revision_id,p_lang:lang,p_enqueue:configured,p_override:input.override===true});
  if(translated.ok!==true)return boardResponse(translated);
  if(translated.state==="ready"&&translated.revision_id===input.revision_id&&typeof translated.title==="string"&&typeof translated.description==="string")return reply({ok:true,translation:{state:"ready",title:translated.title,description:translated.description}});
  if(translated.state==="pending"&&configured)wakeBoardTranslator(base);
  const state=input.enqueue!==true&&translated.state==="disabled"?"manual":["pending","original","disabled","unavailable","quota"].includes(String(translated.state))?translated.state:"unavailable";
  return reply({ok:true,translation:{state}});
 }
 if((action==="detail"||action==="translation")&&(typeof input.id!=="string"||!uuid.test(input.id)))return reply({ok:false,error:"invalid"},400);
 const result=await call(action==="translation"?"detail":action,input);
 if(action==="access"&&result.ok===true)return boardResponse({...result,seller_confirmation:true});
 if(result.ok!==true)return boardResponse(result);
 if(action==="images")return signBoardImages(result,connection,base);
 if(action==="list")return boardResponse(await cachedBoardFeed(result,connection.rpc,actor.id,lang,base));
 if(action==="detail"||action==="translation"){
  let translation:BoardObject={state:"unavailable"};
  const revision=objectValue(result.listing)?.revision_id;
  try{
   const translated=await connection.rpc("aoz_board_v09_translation_get",{p_actor:actor.id,p_listing:input.id,p_lang:lang,p_enqueue:boardTranslationConfigured()});
   if(translated.ok===true){
    if(translated.state!=="ready"){
     translation={state:translated.state};
     if(translated.state==="pending"&&action==="detail"&&boardTranslationConfigured())wakeBoardTranslator(base);
    }
    else if(typeof revision==="string"&&translated.revision_id===revision&&typeof translated.title==="string"&&typeof translated.description==="string"){
     translation={state:"ready",title:translated.title,description:translated.description};
    }
   }
  }catch{console.warn("board_translation_rpc_failed");/* The approved original is still available when translation is down. */}
  return reply(action==="detail"?{...result,translation}:{ok:true,translation});
 }
 return boardResponse(result);
}

async function maintainBoard(connection:BoardConnection){
 const rpc=(p_action:string,p_input:BoardObject)=>connection.rpc("aoz_board_v09_cleanup",{p_action,p_input});
 const claim=await rpc("claim",{limit:20});
 if(claim.ok!==true)return boardResponse(claim);
 const paths=checkedPaths(claim.paths,20);
 if(paths.length===0)return reply({ok:true,removed:0});
 if(typeof claim.lease_id!=="string"||!uuid.test(claim.lease_id))throw Error("cleanup_lease");
 const removed=await connection.storage(`object/${boardBucket}`,"DELETE",JSON.stringify({prefixes:paths}));
 if(!removed.ok)throw Error("cleanup_storage");
 const finished=await rpc("finish",{lease_id:claim.lease_id,paths});
 if(finished.ok!==true)return boardResponse(finished);
 return reply({ok:true,removed:paths.length});
}

Deno.serve(async(req:Request)=>{
 const requestOrigin=req.headers.get("origin"),versionOrigin=v09Origin();
 const allowedOrigin=requestOrigin!==null&&(requestOrigin===origin||requestOrigin===versionOrigin)?requestOrigin:null;
 if(req.method==="OPTIONS")return corsResponse(new Response(null,{status:204,headers}),allowedOrigin);
 const maintenance=new URL(req.url).pathname.endsWith("/maintenance");
 if(req.method!=="POST"||!maintenance&&!allowedOrigin)return reply({ok:false,error:"forbidden"},403);
 const send=(data:object,status:number)=>corsResponse(reply(data,status),allowedOrigin);
 const token=Deno.env.get("TELEGRAM_BOT_TOKEN"),base=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(maintenance){
  const secret=Deno.env.get("AOZ_BOARD_MAINTENANCE_SECRET"),authorization=req.headers.get("authorization");
  if(!secret||secret.length<32||!authorization||!eq(authorization,`Bearer ${secret}`))return reply({ok:false,error:"forbidden"},403);
  if(!base||!service)return reply({ok:false,error:"configuration"},503);
  try{return await maintainBoard(connectBoard(base,service));}
  catch{console.warn("board_v09_cleanup_failed");return reply({ok:false,error:"server"},500);}
 }
 if(!token||!base||!service)return send({ok:false,error:"configuration"},503);
 try{
  const parsed=await parseBody(req);
  if(!parsed)return send({ok:false,error:"invalid"},400);
  const b=parsed as Record<string,any>;
  if(b.api===9?requestOrigin!==versionOrigin:requestOrigin!==origin)return send({ok:false,error:"forbidden"},403);
  if(b.api!==undefined&&b.api!==9)return send({ok:false,error:"invalid"},400);
  const actor=await identity(b.initData,token);if(!actor)return send({ok:false,error:"telegram_auth"},401);
  if(b.api===9)return corsResponse(await boardV09(b,actor,base,service),allowedOrigin);
  const id=actor.id;
  const h={apikey:service,Authorization:"Bearer "+service};
  const rest=async(path:string,method="GET",body?:object,prefer?:string)=>{
   const hs:Record<string,string>={...h,"Content-Type":"application/json"};if(prefer)hs.Prefer=prefer;
   const r=await fetch(base+"/rest/v1/"+path,{method,headers:hs,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
   if(!r.ok){console.warn("board_db",method,r.status);throw Error("db")}
   const t=await r.text();return t?JSON.parse(t):null
  };
  // Administrative access is a separate flag; delivery test results never grant or revoke it.
  const owner=(await rest("aoz_notification_owner?singleton=eq.true&select=telegram_id,admin_enabled"))[0];
  const allowed=!!owner&&String(owner.telegram_id)===id&&owner.admin_enabled===true;
  if(b.action==="access")return reply({ok:true,allowed});
  if(!allowed)return reply({ok:false,error:"owner_only"},403);
  const path=(i:string)=>"aoz_board_listings?id=eq."+i+"&author_id=eq."+id;
  const files=(row:any)=>Array.from({length:row.image_count},(_,i)=>row.id+"/"+i+".jpg");
  const storage=async(route:string,method:string,body?:BodyInit,contentType="application/json")=>{
   const r=await fetch(base+"/storage/v1/"+route,{method,headers:{...h,"Content-Type":contentType},body,signal:AbortSignal.timeout(12000)});
   if(!r.ok){console.warn("board_storage",method,r.status);throw Error("storage")}
   return r;
  };
  const erase=async(row:any)=>{
   await rest(path(row.id),"PATCH",{status:"deleting",updated_at:new Date().toISOString()});
   if(row.image_count)await storage("object/"+bucket,"DELETE",JSON.stringify({prefixes:files(row)}));
   await rest(path(row.id)+"&status=eq.deleting","DELETE");
  };
  const present=(r:any)=>({...r,status:r.status==="published"&&Date.parse(r.expires_at)<=Date.now()?"expired":r.status});
  if(b.action==="list"){
   const rows=await rest("aoz_board_listings?author_id=eq."+id+"&select="+fields+"&order=created_at.desc&limit=50");
   return reply({ok:true,listings:rows.map(present)})
  }
  if(b.action==="create"){
   const x=b.listing||{},title=clean(x.title,80,1),world=clean(x.world,24,1),description=clean(x.description,1500);
   const level=x.city_level,power=x.power,price=x.price;
   if(!title||!world||description===null||!["v3","v1","global"].includes(x.game_version)||!["USD","EUR","RUB","CNY"].includes(x.currency)||!Number.isInteger(level)||level<1||level>99||(power!==null&&(!Number.isSafeInteger(power)||power<0||power>999999999999))||(price!==null&&(!Number.isFinite(price)||price<0||price>9999999999.99))||!Array.isArray(b.images)||b.images.length>5)return reply({ok:false,error:"invalid"},400);
   const images:Uint8Array<ArrayBuffer>[]=[];
   for(const v of b.images){if(typeof v!=="string"||v.length>342000||! /^[A-Za-z0-9+/]+={0,2}$/.test(v))return reply({ok:false,error:"image"},400);
    const bytes=Uint8Array.from(atob(v),c=>c.charCodeAt(0));if(bytes.length<4||bytes.length>256000||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)return reply({ok:false,error:"image"},400);images.push(bytes);
   }
   const current=await rest("aoz_board_listings?author_id=eq."+id+"&select=id&limit=20");if(current.length>=20)return reply({ok:false,error:"limit"},409);
   const row=(await rest("aoz_board_listings","POST",{author_id:id,game_version:x.game_version,world,city_level:level,power,price,currency:x.currency,title,description,image_count:images.length},"return=representation"))[0];
   try{
    for(let i=0;i<images.length;i++)await storage("object/"+bucket+"/"+row.id+"/"+i+".jpg","POST",images[i],"image/jpeg");
    const result=(await rest(path(row.id)+"&status=eq.uploading","PATCH",{status:"pending",updated_at:new Date().toISOString()},"return=representation"))[0];if(!result)throw Error("state");
    return reply({ok:true,id:row.id})
   }catch(e){try{await erase(row)}catch{console.warn("board_cleanup_pending")}throw e}
  }
  if(typeof b.id!=="string"||!uuid.test(b.id))return reply({ok:false,error:"invalid"},400);
  const row=(await rest(path(b.id)+"&select="+fields))[0];if(!row)return reply({ok:false,error:"not_found"},404);
  if(b.action==="images"){
   if(["uploading","deleting"].includes(row.status))return reply({ok:false,error:"state"},409);
   const urls=[];for(const file of files(row)){const r=await storage("object/sign/"+bucket+"/"+file,"POST",JSON.stringify({expiresIn:120}));const result=await r.json();urls.push(base+"/storage/v1"+result.signedURL)}
   return reply({ok:true,urls});
  }
  if(b.action==="delete"){
   if(row.status==="uploading"&&Date.now()-Date.parse(row.updated_at)<180000)return reply({ok:false,error:"state"},409);
   await erase(row);return reply({ok:true})
  }
  const now=new Date(),stamp=now.toISOString();let next:any;
  if(b.action==="approve"&&row.status==="pending")next={status:"published",published_at:stamp,expires_at:new Date(now.getTime()+30*86400000).toISOString()};
  if(b.action==="reject"&&row.status==="pending")next={status:"rejected"};
  if(b.action==="close"&&row.status==="published")next={status:"closed"};
  if(b.action==="renew"&&((row.status==="published"&&Date.parse(row.expires_at)<=now.getTime())||row.status==="closed"||row.status==="rejected"))next={status:"pending",published_at:null,expires_at:null};
  if(!next)return reply({ok:false,error:"state"},409);
  const updated=await rest(path(row.id)+"&status=eq."+row.status,"PATCH",{...next,updated_at:stamp},"return=representation");
  if(!updated.length)return reply({ok:false,error:"state"},409);
  return reply({ok:true});
 }catch{console.warn("board_request_failed");return send({ok:false,error:"server"},500)}
});
