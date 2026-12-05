/* Open the Hub while verifying the Telegram account in the background. */
'use strict';
(async()=>{
  const status=document.getElementById('status');
  const splash=document.getElementById('aozSplash');
  const logo=document.getElementById('aozSplashLogo');
  const config=globalThis.AOZ_HUB_SYNC_PREVIEW_CONFIG;
  const ru=/^ru\b/i.test(String(globalThis.Telegram?.WebApp?.initDataUnsafe?.user?.language_code||navigator.language));
  if(ru)splash.setAttribute('aria-label','Загрузка AOZ Community Hub');
  const sharp=new Image();
  sharp.onload=()=>{if(!splash.hidden&&sharp.naturalWidth>0)logo.src=sharp.src};
  sharp.src='../assets/aoz-splash-512.svg';
  const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches===true;
  let leaving=false;
  const hideSplash=source=>{
    if(!frame||source!==frame.contentWindow||leaving)return;
    leaving=true;
    requestAnimationFrame(()=>{
      if(reduce){splash.hidden=true;return}
      splash.style.opacity='0';
      setTimeout(()=>{splash.hidden=true},200);
    });
  };
  const retryButton=document.getElementById('syncRetry');
  const statusText=document.getElementById('syncStatusText');
  const localButton=document.getElementById('syncKeepLocal');
  const cloudButton=document.getElementById('syncKeepCloud');
  const openAccountButton=document.getElementById('syncOpenAccount');
  let review, activateAccount;
  function updateActions(){
    const t=copy();
    localButton.textContent=t[8];cloudButton.textContent=t[9];openAccountButton.textContent=t[10];
    localButton.hidden=cloudButton.hidden=!review;
    localButton.disabled=cloudButton.disabled=busy;
    openAccountButton.hidden=!activateAccount;
  }
  let statusCode=-1,canRetry=false,noticeTimer;
  const copy=()=>{
    let tag;
    try{tag=frame?.contentDocument?.getElementById('lang')?.value}catch{}
    return AOZSyncStatusCopy(tag||globalThis.Telegram?.WebApp?.initDataUnsafe?.user?.language_code||navigator.language);
  };
  function paint(){
    updateActions();
    if(statusCode<0){status.hidden=!activateAccount;return}
    const t=copy();statusText.textContent=t[statusCode];retryButton.textContent=t[2];retryButton.hidden=!canRetry;status.dir='auto';status.hidden=false;
  }
  function say(code,retry=false){
    clearTimeout(noticeTimer);statusCode=code;canRetry=retry;paint();
    if(code===3)noticeTimer=setTimeout(hideStatus,3000);
  }
  function hideStatus(){clearTimeout(noticeTimer);statusCode=-1;statusText.textContent='';retryButton.hidden=true;paint();}
  const appURL=new URL('../index.html',location.href);
  appURL.search=location.search;
  const guest=()=>{
    const target=new URL(appURL.href);
    target.searchParams.set('aozLocal','1');target.hash=location.hash;location.replace(target.href);
  };
  if(!config?.publicBeta){guest();return}
  let client,account,frame,busy=false,dirty=false,timer,interacted=false,attempts=0,hold=false;
  const delays=[800,2000,5000];
  const visible=()=>document.visibilityState!=='hidden';
  function later(delay=500){
    clearTimeout(timer);
    if(!busy&&!hold&&visible()&&navigator.onLine!==false)timer=setTimeout(()=>void sync(),delay);
  }
  function retryNow(){if(busy)return;attempts=0;hold=false;void sync();}
  retryButton.onclick=retryNow;
  function resolve(choice){
    if(!review||busy)return;
    const reviewed=review;
    review=null;
    hold=false;
    attempts=0;
    void sync(false,{choice,reviewed});
  }
  localButton.onclick=()=>resolve('local');
  cloudButton.onclick=()=>resolve('cloud');
  openAccountButton.onclick=()=>activateAccount?.();
  function transient(error){
    return ['AbortError','TimeoutError','TypeError'].includes(error?.name)||
      ['unavailable','local-changed','busy','rate-limited'].includes(error?.message);
  }
  function scheduleRetry(){
    if(attempts>=delays.length){hold=true;say(1,true);return}
    say(0,true);
    later(delays[attempts++]);
  }
  function open(){
    if(frame)return;
    frame=document.createElement('iframe');
    frame.title='AOZ Community Hub';
    const wired=new WeakSet();
    function bind(doc){
      if(!doc||wired.has(doc))return;
      wired.add(doc);
      for(const type of ['click','change','input','keydown'])doc.addEventListener(type,e=>{if(e.isTrusted)interacted=true},true);
      doc.addEventListener('change',paint);
      doc.addEventListener('load',e=>{if(e.target?.tagName==='IFRAME')try{bind(e.target.contentDocument)}catch{}},true);
      for(const f of doc.querySelectorAll('iframe'))try{bind(f.contentDocument)}catch{}
    }
    frame.addEventListener('load',()=>{
      try{
        const doc=frame.contentDocument;
        if(!doc||doc.URL==='about:blank')return;
        bind(doc);paint();
        // Safety net for a cached inner app without the ready callback.
        hideSplash(frame.contentWindow);
      }catch{hideSplash(frame.contentWindow)}
    });
    frame.src=appURL.href;
    document.body.append(frame);
  }
  function reload(){
    if(frame)frame.contentWindow.location.reload();
  }
  async function sync(initial=false,resolution={}){
    if(busy||hold&&!initial)return;
    clearTimeout(timer);
    if(!initial&&navigator.onLine===false){review=resolution.reviewed||review;say(1,true);return}
    busy=true;
    retryButton.disabled=true;
    updateActions();
    const changedHere=dirty;
    dirty=false;
    let wait=false,again=false;
    try {
      const result=await client.sync({allowUpload:initial||changedHere||Boolean(resolution.choice),...resolution});
      switch(result.status){
        case 'retry': dirty=dirty||changedHere||Boolean(resolution.choice);wait=true;break;
        case 'review':
          review=result.review;dirty=dirty||changedHere;hold=true;say(4,false);break;
        case 'deleted':
          review=null;dirty=dirty||changedHere;hold=true;say(5,false);break;
        case 'upload-needed':
          dirty=true;again=true;break;
        case 'synced':
          review=null;attempts=0;
          if(dirty){say(0,true);again=true;}
          else if(changedHere)say(3);
          else hideStatus();
          if(result.changed.length&&frame&&!dirty&&(resolution.choice||!interacted)){bootDefaults.clear();reload();}
          break;
      }
    }catch(error){
      dirty=dirty||changedHere||Boolean(resolution.choice);
      if(error?.message==='account-changed'||error?.message==='account-mismatch'){
        guest();return;
      }
      if(['auth','telegram_auth','no-telegram'].includes(error?.message)){
        hold=true;say(7,false);return;
      }
      if(transient(error))wait=true;
      else{hold=true;say(1,true);}
    }finally{
      busy=false;retryButton.disabled=false;updateActions();
      if(wait)scheduleRetry();
      else if(again)later();
    }
  }
  const bootDefaults=new Map();
  globalThis.AOZ_HUB_GUEST_SESSION=true;
  globalThis.AOZ_HUB_SYNC_TELEGRAM=true;
  globalThis.aozHideCloudSplash=hideSplash;
  open();
  try {
    client=HubSyncClient.create({storage:localStorage,request:config.request,credential:config.credential});
    account=await client.connect();
    const signed=config.credential();
    // Only migrate previously account-scoped data. Legacy keys shared by a
    // WebView are never read or copied into another account.
    try{await client.migrate(k=>localStorage.getItem(k+':telegram:'+account),{accountScoped:true})}catch{}
    const localOnly=/^aozMyCity_v1_(?:backups|pinned)$/;
    const deviceKey=k=>{
      if(!localOnly.test(k)||config.credential()!==signed)throw Error('unknown-setting');
      return 'aozHubPreviewDevice_v1:'+account+':'+k;
    };
    const set=(k,v)=>{
      const tracked=HubSyncState.keys.includes(k);
      if(tracked&&!interacted){bootDefaults.set(k,v);return;}
      if(tracked)bootDefaults.delete(k);
      const prev=tracked?client.scoped.getItem(k):localStorage.getItem(deviceKey(k));
      if(prev===v)return;
      if(tracked){
        client.scoped.setItem(k,v);
        if(interacted){dirty=true;attempts=0;if(!hold){say(0,true);later();}}
      } else if(v===null)localStorage.removeItem(deviceKey(k));
      else localStorage.setItem(deviceKey(k),v);
    };
    globalThis.AOZ_HUB_SYNC_STORAGE={
      accountScoped:true,
      getItem:k=>{
        if(!HubSyncState.keys.includes(k))return localStorage.getItem(deviceKey(k));
        const stored=client.scoped.getItem(k);
        return bootDefaults.has(k)?bootDefaults.get(k):stored;
      },
      setItem:(k,v)=>set(k,String(v)),removeItem:k=>set(k,null)
    };
    globalThis.AOZ_HUB_SYNC_PREVIEW=true;
    const enterAccount=()=>{
      activateAccount=null;
      globalThis.AOZ_HUB_GUEST_SESSION=false;
      delete globalThis.AOZ_HUB_GUEST_STORAGE;
      interacted=false;
      bootDefaults.clear();
      frame.src=appURL.href;
      hideStatus();
    };
    if(interacted){
      activateAccount=()=>{
        enterAccount();
        void sync(true);
      };
      say(6);
    }else{
      enterAccount();
      await sync(true);
    }
    window.addEventListener('online',()=>{if(!hold&&!activateAccount)retryNow();});
    document.addEventListener('visibilitychange',()=>{
      if(activateAccount)return;
      if(!visible()&&dirty&&!hold)void sync();
      if(visible()&&!hold&&(dirty||attempts>0||!interacted))void sync();
    });
  }catch{
    // Nothing is uploaded or exposed from an unverified session.
    say(6);
  }
})();
