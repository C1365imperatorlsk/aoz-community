const messages = {"ru":["✅ Объявление одобрено","Ваше объявление прошло модерацию и опубликовано.","❌ Объявление отклонено","Ваше объявление не прошло модерацию.","⌛ Срок объявления истёк","Объявление снято с публикации. Вы можете продлить его.","⚠️ Объявление скрыто","Модератор снял объявление с публикации.","Причина","Открыть объявление","Мои объявления"],"en":["✅ Listing approved","Your listing passed moderation and is published.","❌ Listing rejected","Your listing did not pass moderation.","⌛ Listing expired","Your listing is no longer published. You can renew it.","⚠️ Listing hidden","A moderator has removed your listing from publication.","Reason","Open listing","My listings"],"es":["✅ Anuncio aprobado","Tu anuncio ha superado la moderación y está publicado.","❌ Anuncio rechazado","Tu anuncio no ha superado la moderación.","⌛ Anuncio caducado","Tu anuncio ya no está publicado. Puedes renovarlo.","⚠️ Anuncio oculto","Un moderador ha retirado tu anuncio.","Motivo","Abrir anuncio","Mis anuncios"],"vi":["✅ Tin đăng đã được duyệt","Tin đăng của bạn đã được duyệt và công bố.","❌ Tin đăng bị từ chối","Tin đăng của bạn không được duyệt.","⌛ Tin đăng đã hết hạn","Tin đăng không còn hiển thị. Bạn có thể gia hạn.","⚠️ Tin đăng bị ẩn","Người kiểm duyệt đã gỡ tin đăng của bạn.","Lý do","Mở tin đăng","Tin đăng của tôi"],"ar":["✅ تمت الموافقة على الإعلان","تمت مراجعة إعلانك ونشره.","❌ تم رفض الإعلان","لم يجتز إعلانك المراجعة.","⌛ انتهت صلاحية الإعلان","لم يعد إعلانك منشورًا. يمكنك تجديده.","⚠️ تم إخفاء الإعلان","أزال المشرف إعلانك من النشر.","السبب","فتح الإعلان","إعلاناتي"],"zh":["✅ 公告已通過審核","您的公告已通過審核並刊登。","❌ 公告未通過審核","您的公告未通過審核。","⌛ 公告已到期","您的公告已下架，您可以續期。","⚠️ 公告已隱藏","管理員已將您的公告下架。","原因","開啟公告","我的公告"],"hr":["✅ Oglas odobren","Vaš je oglas prošao pregled i objavljen je.","❌ Oglas odbijen","Vaš oglas nije prošao pregled.","⌛ Oglas je istekao","Vaš oglas više nije objavljen. Možete ga obnoviti.","⚠️ Oglas skriven","Moderator je uklonio vaš oglas.","Razlog","Otvori oglas","Moji oglasi"],"it":["✅ Annuncio approvato","Il tuo annuncio è stato approvato e pubblicato.","❌ Annuncio rifiutato","Il tuo annuncio non ha superato la moderazione.","⌛ Annuncio scaduto","Il tuo annuncio non è più pubblicato. Puoi rinnovarlo.","⚠️ Annuncio nascosto","Un moderatore ha rimosso il tuo annuncio.","Motivo","Apri annuncio","I miei annunci"]};
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export function buildMessage(job) {
 if (!job || !uuid.test(job.listing) || !/^[1-9][0-9]{0,15}$/.test(job.recipient)) throw Error('invalid_job');
 const chatId=Number(job.recipient);
 if (!Number.isSafeInteger(chatId)) throw Error('invalid_chat');
 const m=Object.hasOwn(messages,job.lang)?messages[job.lang]:messages.en;
 const index=({approved:0,rejected:2,expired:4,hidden:6})[job.kind];
 if (!Number.isInteger(index)) throw Error('invalid_kind');
 const clean=(v,n)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,n):'';
 const title=clean(job.title,100),reason=clean(job.reason,500);
 const text=[m[index],title?'«'+title+'»':'',m[index+1],reason&&['rejected','hidden'].includes(job.kind)?m[8]+': '+reason:'','AOZ Community Hub'].filter(Boolean).join('\n\n');
 const approved=job.kind==='approved';
 return {chat_id:chatId,text,link_preview_options:{is_disabled:true},reply_markup:{inline_keyboard:[[{text:approved?m[9]:m[10],url:'https://t.me/AOZV3CommunityBot?startapp='+(approved?'board_'+job.listing:'board_mine')}]]}};
}
export function classify(status,data) {
 if(data?.ok===true&&Number.isSafeInteger(data.result?.message_id)&&data.result.message_id>0)return {outcome:'sent',message_id:data.result.message_id};
 if(data?.ok===false&&data.error_code===429)return {outcome:'retry',retry_after:Math.max(5,Math.min(86400,Math.ceil(Number(data.parameters?.retry_after)||60))),error:'telegram_429'};
 if(data?.ok===false&&[400,401,403,404].includes(data.error_code))return {outcome:'failed',error:'telegram_'+data.error_code};
 return {outcome:'uncertain',error:'telegram_unconfirmed'};
}
