/* Owner-only campaign composer. The Edge Function authorizes every operation independently. */
globalThis.AOZNewsUI=(()=>{
 const machineLocales=['ru','en','es','vi','ar','zh','hr','it','pt'];
 // Promo / news / source language / source text / translations / missing translations / version option hint.
 const copy={
  ru:['Промокоды','Новости','Язык оригинала','Текст новости','Переводы','Не хватает переводов','China V1, China V3 и Global получают промокоды и обновления своей версии. «Новости HUB» только про приложение.'],
  en:['Gift codes','News','Original language','News text','Translations','Missing translations','China V1, China V3 and Global include codes and updates for that edition. HUB news is only about the app.'],
  es:['Códigos de regalo','Noticias','Idioma original','Texto de la noticia','Traducciones','Traducciones pendientes','China V1, China V3 y Global incluyen códigos y novedades de su versión. Las noticias de HUB son solo de la aplicación.'],
  vi:['Mã quà tặng','Tin tức','Ngôn ngữ gốc','Nội dung tin','Bản dịch','Thiếu bản dịch','China V1, China V3 và Global gồm mã và cập nhật của phiên bản đó. Tin HUB chỉ nói về ứng dụng.'],
  ar:['رموز الهدايا','الأخبار','اللغة الأصلية','نص الخبر','الترجمات','ترجمات ناقصة','تتضمن اشتراكات China V1 وChina V3 وGlobal الرموز وتحديثات النسخة. تخص أخبار HUB التطبيق فقط.'],
  zh:['禮包碼','消息','原文語言','消息內容','翻譯','缺少翻譯','China V1、China V3 和 Global 包含各版本的禮包碼和更新。HUB 消息僅限應用程式本身。'],
  hr:['Poklon-kodovi','Novosti','Jezik izvornika','Tekst novosti','Prijevodi','Nedostaju prijevodi','China V1, China V3 i Global uključuju kodove i ažuriranja tog izdanja. Novosti HUB-a odnose se samo na aplikaciju.'],
  it:['Codici regalo','Notizie','Lingua originale','Testo della notizia','Traduzioni','Traduzioni mancanti','China V1, China V3 e Global includono codici e aggiornamenti della versione. Le notizie HUB riguardano solo l’app.'],
  pt:['Códigos de presente','Notícias','Idioma original','Texto da notícia','Traduções','Faltam traduções','China V1, China V3 e Global incluem códigos e atualizações da versão. As notícias do HUB são só sobre o aplicativo.'],
  de:['Geschenkcodes','Neuigkeiten','Originalsprache','Nachrichtentext','Übersetzungen','Fehlende Übersetzungen','China V1, China V3 und Global umfassen Codes und Updates der jeweiligen Version. HUB-Neuigkeiten betreffen nur die App.'],
  nl:['Cadeaucodes','Nieuws','Brontaal','Nieuwstekst','Vertalingen','Ontbrekende vertalingen','China V1, China V3 en Global bevatten codes en updates voor die versie. HUB-nieuws gaat alleen over de app.'],
  fr:['Codes cadeaux','Actualités','Langue originale','Texte de l’annonce','Traductions','Traductions manquantes','China V1, China V3 et Global incluent les codes et mises à jour de cette version. Les actualités du HUB concernent uniquement l’application.'],
  'zh-hans':['礼包码','消息','原文语言','消息内容','翻译','缺少翻译','China V1、China V3 和 Global 包含各版本的礼包码和更新。HUB 消息仅限应用本身。'],
  ja:['ギフトコード','お知らせ','原文の言語','お知らせ本文','翻訳','未翻訳','China V1、China V3、Global では各バージョンのコードと更新情報を配信します。HUB のお知らせはアプリについてのみです。'],
  ko:['선물 코드','소식','원문 언어','소식 본문','번역','누락된 번역','China V1, China V3, Global에는 해당 버전의 코드와 업데이트가 포함됩니다. HUB 소식은 앱에 관한 내용만 다룹니다.'],
  th:['รหัสของขวัญ','ข่าวสาร','ภาษาต้นฉบับ','ข้อความข่าว','คำแปล','ยังขาดคำแปล','China V1, China V3 และ Global รวมรหัสและอัปเดตของเวอร์ชันนั้น ข่าว HUB เป็นข่าวเกี่ยวกับแอปเท่านั้น'],
  tr:['Hediye kodları','Haberler','Kaynak dil','Haber metni','Çeviriler','Eksik çeviriler','China V1, China V3 ve Global, ilgili sürümün kodlarını ve güncellemelerini içerir. HUB haberleri yalnızca uygulamayla ilgilidir.'],
  pl:['Kody podarunkowe','Aktualności','Język oryginału','Tekst aktualności','Tłumaczenia','Brakujące tłumaczenia','China V1, China V3 i Global obejmują kody i aktualizacje danej wersji. Aktualności HUB dotyczą tylko aplikacji.'],
  ms:['Kod hadiah','Berita','Bahasa asal','Teks berita','Terjemahan','Terjemahan tiada','China V1, China V3 dan Global merangkumi kod dan kemas kini versi tersebut. Berita HUB hanya berkaitan aplikasi.'],
  id:['Kode hadiah','Berita','Bahasa asli','Teks berita','Terjemahan','Terjemahan belum ada','China V1, China V3 dan Global berisi kode dan pembaruan versi tersebut. Berita HUB hanya tentang aplikasi.']
 };
 const machine={
 ru:['Перевести автоматически','Автоперевод недоступен. Можно ввести перевод вручную.'],en:['Translate automatically','Automatic translation is unavailable. You can enter a translation manually.'],es:['Traducir automáticamente','La traducción automática no está disponible. Puedes introducirla manualmente.'],vi:['Dịch tự động','Không thể dịch tự động. Bạn có thể nhập bản dịch thủ công.'],ar:['ترجمة تلقائية','الترجمة التلقائية غير متاحة. يمكنك إدخال ترجمة يدويًا.'],zh:['自動翻譯','目前無法自動翻譯。可手動輸入譯文。'],hr:['Prevedi automatski','Automatski prijevod nije dostupan. Možete ga unijeti ručno.'],it:['Traduci automaticamente','La traduzione automatica non è disponibile. Puoi inserire la traduzione a mano.'],pt:['Traduzir automaticamente','A tradução automática não está disponível. Você pode inserir a tradução manualmente.'],de:['Automatisch übersetzen','Die automatische Übersetzung ist nicht verfügbar. Eine manuelle Eingabe ist möglich.'],nl:['Automatisch vertalen','Automatisch vertalen is niet beschikbaar. Je kunt handmatig een vertaling invoeren.'],fr:['Traduire automatiquement','La traduction automatique n’est pas disponible. Vous pouvez saisir une traduction manuellement.'],'zh-hans':['自动翻译','暂时无法自动翻译。可以手动输入译文。'],ja:['自動翻訳する','自動翻訳を利用できません。翻訳を手入力できます。'],ko:['자동 번역','자동 번역을 사용할 수 없습니다. 번역을 직접 입력할 수 있습니다.'],th:['แปลอัตโนมัติ','ไม่สามารถแปลอัตโนมัติได้ คุณสามารถใส่คำแปลเองได้'],tr:['Otomatik çevir','Otomatik çeviri kullanılamıyor. Çeviriyi elle girebilirsiniz.'],pl:['Przetłumacz automatycznie','Tłumaczenie automatyczne jest niedostępne. Możesz wpisać tłumaczenie ręcznie.'],ms:['Terjemah secara automatik','Terjemahan automatik tidak tersedia. Anda boleh memasukkan terjemahan secara manual.'],id:['Terjemahkan otomatis','Terjemahan otomatis tidak tersedia. Anda dapat memasukkan terjemahan secara manual.']
 };
 const el=(tag,properties={})=>Object.assign(document.createElement(tag),properties);
 const btn=(id,fn)=>el('button',{id,type:'button',onclick:fn});
 const label=(input,id)=>{const x=el('label',{htmlFor:input.id}),s=el('span',{id});x.append(s,input);return x};
 const option=(name,value)=>el('option',{value,textContent:name});
 const maxLength=1000;
 function mount({tab,promo,root,preferences,prefsIntro,prefsNews,words,locale,confirm,call,open,locales,wideLocales=()=>false,fmt}){
  let isOwner=false,isOpen=false,busy=false,draft=null,history=[];
  const translations=Object.create(null),localeNames=Object.fromEntries(locales.map(x=>[x.id,x.label]));
  const audience=el('select',{id:'acNewsAudience'});
  audience.append(option('China V1','v1'),option('China V3','v3'),option('Global','global'),option('HUB','hub'));
  let editable=machineLocales;
  const source=el('select',{id:'acNewsSource'});
  function sourceOptions(){
   const prior=source.value||locale();
   editable=wideLocales()?locales.map(x=>x.id):machineLocales;
   source.replaceChildren(...editable.map(l=>option(localeNames[l]||l,l)));
   source.value=editable.includes(prior)?prior:'en';
  }
  sourceOptions();
  const original=el('textarea',{id:'acNewsOriginal',maxLength,rows:3,dir:'auto'});
  const translateTo=el('select',{id:'acNewsTranslationLanguage'});
  const translation=el('textarea',{id:'acNewsTranslation',maxLength,rows:3,dir:'auto'});
  const transWrap=el('details',{id:'acNewsTranslations'}),summary=el('summary'), translationLabel=label(translation,'acNewsVariantLabel');
  transWrap.append(summary,translateTo,translationLabel);
  const live=el('p',{id:'acNewsStatus'});live.setAttribute('role','status');live.setAttribute('aria-live','polite');
  const preview=el('div',{id:'acNewsPreview'}),previewText=el('p',{dir:'auto'}),previewLanguage=el('select',{id:'acNewsPreviewLanguage'}),previewInfo=el('p'),missingText=el('p');
  previewText.className='acNewsMessage';
  const list=el('div',{id:'acNewsHistory'});
  let errorsKey=-1;
  const labels=()=>copy[locale()]||copy.en, machineLabels=()=>machine[locale()]||machine.en;
  const mark=(i=-1)=>{errorsKey=i;live.textContent=i<0?'':words()[i];};
  const fails=(r)=>mark(r?.error==='audience_changed'?27:r?.error==='owner_only'?40:11);
  const capture=()=>({category:audience.value,original:original.value.trim(),sourceLanguage:source.value,translations:Object.fromEntries(editable.filter(k=>k!==source.value&&translations[k]?.trim()).map(k=>[k,translations[k].trim()]))});
  const currentPreview=()=>{
   if(!draft){previewText.textContent='';return}
   const k=previewLanguage.value;
   previewText.textContent=draft.missingLanguages.includes(k)?'':draft.previews[k]||(k===draft.payload.sourceLanguage?draft.payload.original:draft.payload.translations[k])||'';
  };
  previewLanguage.onchange=currentPreview;
  const invalidate=()=>{draft=null;renderPreview()};
  const resetTranslations=()=>{for(const k of Object.keys(translations))delete translations[k];showTranslation();invalidate()};
  audience.onchange=invalidate;original.oninput=resetTranslations;
  function showTranslation(){translation.value=translations[translateTo.value]||'';translationLabel.firstChild.textContent=localeNames[translateTo.value]||translateTo.value;}
  function options(){const selected=translateTo.value;translateTo.replaceChildren(...editable.filter(k=>k!==source.value).map(k=>option(localeNames[k]||k,k)));if([...translateTo.options].some(o=>o.value===selected))translateTo.value=selected;showTranslation();}
  source.onchange=()=>{options();resetTranslations()};translateTo.onchange=showTranslation;
  translation.oninput=()=>{translations[translateTo.value]=translation.value;invalidate()};
  let sendBtns=[];
  function renderButtons(){
   for(const b of [previewBtn,refresh,original,source,translation,translateTo,audience])b.disabled=busy;
   const machineAvailable=machineLocales.includes(draft?.payload.sourceLanguage)&&draft?.missingLanguages.some(k=>machineLocales.includes(k));
   translateBtn.hidden=!machineAvailable;
   translateBtn.disabled=busy||!machineAvailable;
   queueBtn.disabled=busy||!draft?.total||!draft?.audienceToken||draft.missingLanguages.length>0;
   for(const b of sendBtns)b.disabled=busy;
  }
  function renderPreview(){
   preview.hidden=!draft;
   if(draft){
    const l=words(),t=labels();
    previewInfo.textContent=l[18]+': '+fmt(draft.total);
    const keys=Object.keys(draft.counts||{}).filter(k=>editable.includes(k));
    if(!keys.length)keys.push(draft.payload.sourceLanguage);
    const keep=previewLanguage.value;
    previewLanguage.replaceChildren(...keys.map(k=>option((localeNames[k]||k)+(draft.counts[k]?' · '+fmt(draft.counts[k]):''),k)));
    if(keys.includes(keep))previewLanguage.value=keep;
    previewLanguage.setAttribute('aria-label',l[19]);
    missingText.hidden=!draft.missingLanguages.length;
    missingText.textContent=t[5]+': '+draft.missingLanguages.map(k=>localeNames[k]||k).join(', ');
    currentPreview();
   }
   renderButtons();
  }
  function renderHistory(){
   list.replaceChildren();sendBtns=[];
   const l=words();
   if(!history.length){list.textContent=l[38];return}
   for(const c of history){
    const card=el('div',{className:'ntCampaign'});
    const raw=String(c.category||''),name=[...audience.options].find(o=>o.value===raw)?.label||raw;
    const title=el('strong',{textContent:name+' · '+(c.status==='completed'?l[42]:c.status==='cancelled'?l[43]:l[41])});
    const row=el('p',{textContent:[[29,c.sent],[30,c.pending],[31,c.failed],[32,c.skipped],[33,c.uncertain]].map(([i,n])=>l[i]+': '+fmt(n)).join(' · ')});
    card.append(title,row);
    if(c.status==='queued'&&Number(c.pending)>0){const b=btn('',()=>send(c.id));b.textContent=l[23];b.disabled=busy;sendBtns.push(b);card.append(b)}
    list.append(card);
   }
  }
  async function run(fn){
   if(!isOwner||!isOpen||busy)return;
   busy=true;renderButtons();try{await fn()}catch{mark(11)}finally{busy=false;renderButtons()}
  }
  async function load(){const r=await call('news_history');if(!r?.ok){fails(r);return false}history=Array.isArray(r.history)?r.history:[];renderHistory();return true}
  async function send(id){if(busy||!isOwner||!isOpen||!await confirm(words()[25])||!isOpen)return;
   return run(async()=>{
    for(let i=0;i<100;i++){
     if(!isOpen||document.hidden)break
     const r=await call('news_batch',{campaign:id,confirm:true});
     if(!r?.ok){fails(r);await load();return}
     if(Array.isArray(r.history)){history=r.history;renderHistory()}
     else if(!await load())return;
     const c=history.find(x=>x.id===id), state=c?.status||r.status;
     if(state==='completed'){mark(36);return}
     if(state!=='queued'||Number(c?.pending)===0)break
    }
    mark(37);
   });
  }
  const refreshPreview=async()=>{
   const data=capture();invalidate();if(!data.original){mark(11);return}
   const r=await call('news_preview',data);if(!r?.ok){fails(r);return}
   draft={payload:data,total:Number(r.total)||0,audienceToken:r.audienceToken||'',counts:r.counts||{},missingLanguages:Array.isArray(r.missingLanguages)?r.missingLanguages:editable.filter(k=>Number(r.counts?.[k])>0&&k!==data.sourceLanguage&&!data.translations[k]),previews:r.previews||{}};
   renderPreview();mark(draft.total?-1:39);
  };
  const pushPreview=()=>run(refreshPreview);
  const queue=async()=>{const d=draft;if(!d?.total||!d?.audienceToken||d.missingLanguages.length||busy)return;
   if(!await confirm(words()[24]+' '+fmt(d.total)+'?')||d!==draft||!isOpen)return;
   return run(async()=>{const r=await call('news_queue',{...d.payload,audienceToken:d.audienceToken,confirm:true});
    if(!r?.ok){fails(r);invalidate();return}
    invalidate();if(await load())mark(35);
   });
  };
  const autoTranslate=()=>run(async()=>{
   const previous=draft;if(!previous?.missingLanguages.length)return;
   let changed=false,failed=false,firstLanguage='';
   for(const targetLanguage of previous.missingLanguages){
    if(!isOpen)break;
    if(!machineLocales.includes(targetLanguage)||!machineLocales.includes(previous.payload.sourceLanguage))continue;
    const {category,sourceLanguage,original}=previous.payload;
    let r;try{r=await call('news_translate',{category,sourceLanguage,original,targetLanguage})}catch{failed=true;continue}
    if(!isOpen)break;
    if(!r?.ok||typeof r.text!=='string'||!r.text.trim()||r.text.length>maxLength){
     failed=true;
     if(r?.error==='translation_unavailable'||r?.error==='translation_quota')break;
     continue;
    }
    translations[targetLanguage]=r.text.trim();changed=true;firstLanguage ||= targetLanguage;
   }
   if(changed&&isOpen){transWrap.open=true;translateTo.value=firstLanguage;showTranslation();await refreshPreview();}
   else mark();
   if(failed)live.textContent=machineLabels()[1];
  });
  const previewBtn=btn('acNewsPreviewButton',pushPreview),translateBtn=btn('acNewsTranslate',autoTranslate),queueBtn=btn('acNewsQueue',queue),refresh=btn('acNewsRefresh',()=>run(async()=>{mark();await load()})),head=el('h2'),historyTitle=el('h3');
  preview.append(previewInfo,previewLanguage,previewText,missingText,translateBtn,queueBtn);
  root.append(head,label(audience,'acNewsAudienceLabel'),label(source,'acNewsSourceLabel'),label(original,'acNewsOriginalLabel'),transWrap,previewBtn,preview,live,historyTitle,refresh,list);
  tab.onclick=()=>{if(isOwner){open();run(async()=>{mark();await load()})}};
  function sync(owner,active){
   isOwner=!!owner;isOpen=isOwner&&!!active;
   root.hidden=!isOpen;tab.hidden=!isOwner;tab.setAttribute('aria-pressed',String(isOpen));
   const t=labels(),l=words();
   sourceOptions();options();
   for(const [e,text] of [[tab,t[1]],[promo,t[0]],[head,t[1]],[summary,t[4]],[historyTitle,l[21]],[refresh,l[14]],[previewBtn,l[17]],[queueBtn,l[20]],[translateBtn,machineLabels()[0]]])e.textContent=text;
   for(const [id,text] of [['acNewsAudienceLabel',l[15]],['acNewsSourceLabel',t[2]],['acNewsOriginalLabel',t[3]]])document.getElementById(id).textContent=text;
   translateTo.setAttribute('aria-label',t[4]); if(preferences)preferences.textContent=t[6];if(prefsIntro)prefsIntro.hidden=true;
   if(prefsNews)prefsNews.textContent=prefsNews.textContent.replace(/\s*\([^\)]*\)\s*$/u,'').replace(/\s*（[^）]*）\s*$/u,'');
   if(errorsKey!==-1)mark(errorsKey);
   renderPreview();renderHistory();
  }
  options();renderPreview();
  return Object.freeze({sync});
 }
 return Object.freeze({mount});
})();
