(() => {
'use strict';
const api='https://uumrupvxvlwwofsydgqd.supabase.co/functions/v1/aoz-alliance-pilot';
const admin='https://t.me/MikhailXOne', bot='https://t.me/AOZV3CommunityBot';
const dict={
 ru:['Кабинет альянса','Доступ закрыт','Запросите доступ у администратора.','Запросить доступ','Закрыть'],
 en:['Alliance room','Access is closed','Request access from the administrator.','Request access','Close'],
 es:['Sala de la alianza','Acceso cerrado','Solicita acceso al administrador.','Solicitar acceso','Cerrar'],
 vi:['Phòng liên minh','Chưa có quyền truy cập','Hãy xin quyền truy cập từ quản trị viên.','Yêu cầu quyền truy cập','Đóng'],
 ar:['غرفة التحالف','الوصول مغلق','اطلب الوصول من المسؤول.','طلب الوصول','إغلاق'],
 'zh-hant':['聯盟房間','存取尚未開放','請向管理員申請權限。','申請權限','關閉'],
 'zh-hans':['联盟房间','访问暂未开放','请向管理员申请权限。','申请权限','关闭'],
 hr:['Soba saveza','Pristup je zatvoren','Zatražite pristup od administratora.','Zatraži pristup','Zatvori'],
 it:['Stanza dell’alleanza','Accesso chiuso','Chiedi l’accesso all’amministratore.','Chiedi l’accesso','Chiudi'],
 pt:['Sala da aliança','Acesso fechado','Solicite acesso ao administrador.','Solicitar acesso','Fechar'],
 de:['Allianzraum','Zugang geschlossen','Bitte den Administrator um Zugang.','Zugang anfragen','Schließen'],
 nl:['Alliantieruimte','Toegang gesloten','Vraag toegang aan bij de beheerder.','Toegang aanvragen','Sluiten'],
 fr:['Salle de l’alliance','Accès fermé','Demandez l’accès à l’administrateur.','Demander l’accès','Fermer'],
 ja:['同盟ルーム','アクセスできません','管理者にアクセスを申請してください。','アクセスを申請','閉じる'],
 ko:['연맹 공간','접근이 제한되어 있어요','관리자에게 접근 권한을 요청하세요.','접근 권한 요청','닫기'],
 th:['ห้องพันธมิตร','ยังไม่เปิดให้เข้าถึง','ขอสิทธิ์เข้าถึงจากผู้ดูแล','ขอสิทธิ์เข้าถึง','ปิด'],
 tr:['İttifak odası','Erişim kapalı','Yöneticiden erişim isteyin.','Erişim iste','Kapat'],
 pl:['Pokój sojuszu','Dostęp jest zamknięty','Poproś administratora o dostęp.','Poproś o dostęp','Zamknij'],
 ms:['Bilik pakatan','Akses ditutup','Minta akses daripada pentadbir.','Minta akses','Tutup'],
 id:['Ruang aliansi','Akses ditutup','Minta akses kepada administrator.','Minta akses','Tutup'],
  ka: ["ალიანსის ოთახი","წვდომა დახურულია","წვდომისთვის მიმართეთ ადმინისტრატორს.","წვდომის მოთხოვნა","დახურვა"]
};
function lang(){
 const x=String(document.documentElement.lang??'').toLowerCase();
 if(/^zh-(hans|cn|sg)(-|$)/.test(x))return 'zh-hans';
 if(x==='zh'||x.startsWith('zh-'))return 'zh-hant';
 if(x.startsWith('pt'))return 'pt';
 const key=x.split('-')[0];return Object.hasOwn(dict,key)?key:'en';
}
function make(el,txt,cls){const x=document.createElement(el);if(txt)x.textContent=txt;if(cls)x.className=cls;return x;}
function tg(){return window.Telegram?.WebApp;}
function button(label,fn,small=false){const b=make('button',label,small?'aop-small':undefined);b.type='button';b.addEventListener('click',fn);return b;}
function link(label,url){const a=make('a',label,'aop-link');a.href=url;a.target='_blank';a.rel='noopener noreferrer';
 a.addEventListener('click',e=>{try{const app=tg();if(typeof app?.openTelegramLink==='function'){app.openTelegramLink(url);e.preventDefault()}}catch{}});return a;}
function start(){
 const home=document.querySelector('#hubHome'),hero=home?.querySelector('.hubhero');
 if(!hero||document.querySelector('#aozAlliancePilotEntry'))return;
 const entry=button(dict[lang()][0]+'  ›',open);entry.id='aozAlliancePilotEntry';entry.setAttribute('aria-haspopup','dialog');hero.after(entry);
 const css=make('link');css.rel='stylesheet';css.href=new URL('alliance-pilot.css',document.currentScript?.src??new URL('data/alliance-pilot.js',location.href)).href;document.head.append(css);
 const dlg=make('dialog');dlg.id='aozAlliancePilotDialog';dlg.setAttribute('aria-labelledby','aopTitle');
 const h=make('h2');h.id='aopTitle';
 const close=button('',closeDialog,true);
 const header=make('div',null,'aop-head');header.append(h,close);
 const body=make('div');body.setAttribute('aria-live','polite');dlg.append(header,body);document.body.append(dlg);
 let ticket=0,busy=false,view=null;
 function text(){const l=lang();return dict[l];}
 function langView(){
  const l=lang();const labels=text();entry.textContent=labels[0]+'  ›';h.textContent=labels[0];close.textContent=labels[4];
  dlg.lang=l;dlg.dir=l==='ar'?'rtl':'ltr';
  if(!view&&dlg.open)locked();
 }
 function locked(){
  const [,title,hint,cta]=text();body.replaceChildren(make('h3',title),make('p',hint),link(cta,admin));
 }
 function closeDialog(){ticket++;view=null;busy=false;if(typeof dlg.close==='function')dlg.close();else dlg.removeAttribute('open');}
 dlg.addEventListener('close',()=>{ticket++;view=null;busy=false;});
 dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog();}});
 new MutationObserver(langView).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});langView();
 if(tg()?.initDataUnsafe?.start_param==='alliance_pilot'||new URL(location.href).searchParams.get('tgWebAppStartParam')==='alliance_pilot')void open();
 async function rpc(action,data={}){
  const initData=tg()?.initData;
  if(!initData||window.AOZ_HUB_GUEST_SESSION===true)return null;
  const res=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({initData,action,data}),signal:AbortSignal.timeout(8000)});
  if(!res.ok)return null;
  const v=await res.json();return v?.ok===true?v:null;
 }
 async function open(){
  const id=++ticket;view=null;langView();locked();
  if(!dlg.open){ if(typeof dlg.showModal==='function')dlg.showModal();else dlg.setAttribute('open',''); }
  try{const reply=await rpc('open');if(ticket!==id||!dlg.open||!reply)return;view=reply.data;owner();}catch{}
 }
 async function run(action,data,error){
  if(busy)return;
  const id=ticket;
  busy=true;
  try{
   const res=await rpc(action,data);
   if(ticket!==id||!dlg.open)return;
   if(!res)throw new Error('failed');
   const fresh=await rpc('open');
   if(ticket!==id||!dlg.open)return;
   if(!fresh)throw new Error('failed');
   view=fresh.data;owner();
  }catch{if(ticket===id&&dlg.open)error.textContent='Не удалось сохранить. Открой кабинет заново и попробуй ещё раз.';}
  finally{if(ticket===id)busy=false;}
 }
 function field(label,name,kind,max=0){
  const wrap=make('label',label),i=make('input');i.name=name;i.type=kind;i.required=true;if(max)i.maxLength=max;wrap.append(i);return[wrap,i];
 }
 function submit(label){const v=make('button',label);v.type='submit';return v;}
 function consent(){
  const card=make('div',null,'aop-card');
  card.setAttribute('aria-label','Личные уведомления');
  const status=make('p',null,'aop-status');status.role='status';
  const off=view.notices===false;
  if(view.notices===true){
   card.append(make('h3','Личные уведомления'),make('p','Разрешение сохранено. В закрытом пилоте рассылки пока выключены.'),button('Отключить уведомления',()=>run('notice',{room:view.room,enabled:false},status),true));
  }else{
   card.append(make('h3','Разрешите боту писать в личку'),make('p',off?'Уведомления выключены. Разрешение можно дать в любой момент.':'Так бот сможет присылать напоминания о сборах и изменения. Кабинет доступен и без уведомлений.'));
   card.append(button('Разрешить сообщения',()=>{
    if(busy)return;
    const sdk=tg(),id=ticket;
    if(typeof sdk?.requestWriteAccess!=='function'){
      status.textContent='В этом клиенте Telegram запрос недоступен. Открой чат с ботом и нажми «Старт», затем вернись в кабинет.';
      if(!card.querySelector('a'))card.append(link('Открыть чат с AOZ Hub',bot));
      return;
    }
    try{
     busy=true;
     let finished=false;
     const timeout=setTimeout(()=>{finished=true;if(ticket===id&&busy)busy=false;},30000);
     const cb=granted=>{if(finished||ticket!==id||!dlg.open)return;finished=true;clearTimeout(timeout);busy=false;void run('notice',{room:view.room,enabled:granted===true},status);};
     sdk.requestWriteAccess(cb);
    }catch{busy=false;status.textContent='Не удалось открыть запрос Telegram. Обнови Telegram или открой чат с ботом.';if(!card.querySelector('a'))card.append(link('Открыть чат с AOZ Hub',bot));}
   }),button('Не сейчас',()=>run('notice',{room:view.room,enabled:false},status),true));
  }
  card.append(status);return card;
 }
 function owner(){
  dlg.lang='ru';dlg.dir='ltr';body.replaceChildren();
  const error=make('p',null,'aop-status');error.role='status';
  if(!view.room){
   const form=make('form',null,'aop-card'),[l,t]=field('Название альянса','title','text',80);
   form.append(make('h3','Закрытый пилот'),make('p','Доступ открыт только тебе. После создания кабинета здесь можно проверить сборы и ответы.'),l,submit('Создать кабинет'),error);
   form.addEventListener('submit',e=>{e.preventDefault();void run('create',{title:t.value.trim()},error);});
   body.append(form);return;
  }
  body.append(make('h3',view.title+' · R5'),consent());
  const f=make('form',null,'aop-card'),[l,t]=field('Событие','title','text',100),[dl,d]=field('Начало по времени телефона','start','datetime-local');
  f.append(make('h3','Новый сбор'),l,dl,submit('Создать событие'),error);
  f.addEventListener('submit',e=>{e.preventDefault();const dt=new Date(d.value);if(!Number.isFinite(dt.getTime()))return;void run('new_event',{room:view.room,title:t.value.trim(),start:dt.toISOString()},error)});
  body.append(f);
  if(!(view.events??[]).length){body.append(make('p','Событий пока нет.'));return;}
  for(const event of view.events){
   const row=make('div',null,'aop-card');const outcome=event.your_answer==='yes'?'Буду':event.your_answer==='no'?'Не буду':'Нет ответа';
   row.append(make('h3',event.title),make('p',new Date(event.start).toLocaleString('ru-RU')+(event.cancelled?' · Отменено':' · '+outcome)));
   if(!event.cancelled&&Date.parse(event.start)>Date.now()){
    row.append(button('Буду',()=>run('respond',{room:view.room,event:event.id,answer:'yes',revision:event.revision},error),true),
     button('Не буду',()=>run('respond',{room:view.room,event:event.id,answer:'no',revision:event.revision},error),true),
     button('Отменить событие',()=>{if(confirm('Отменить это событие?'))void run('cancel_event',{room:view.room,event:event.id},error)},true));
   }
   const list=(view.history??[]).filter(h=>h.event===event.id);
   if(list.length){const d=make('details');d.append(make('summary','Изменения ответов'));const w={yes:'Буду',no:'Не буду'};
    for(const h of list)d.append(make('p',w[h.old]+' → '+w[h.answer]+' · '+new Date(h.at).toLocaleString('ru-RU')+(h.late?' · Поздний отказ':'')));
    row.append(d);}
   body.append(row);
  }
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
