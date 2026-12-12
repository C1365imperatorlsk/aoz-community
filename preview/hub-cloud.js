/* The normal Telegram app boots from its validated account snapshot. */
'use strict';
(async()=>{
  const status=document.getElementById('status');
  const splash=document.getElementById('aozSplash');
  const logo=document.getElementById('aozSplashLogo');
  const config=globalThis.AOZ_HUB_SYNC_PREVIEW_CONFIG;
  const launchLocale=String(globalThis.Telegram?.WebApp?.initDataUnsafe?.user?.language_code||navigator.language);
  if(/^ru\b/i.test(launchLocale))splash.setAttribute('aria-label','Загрузка AOZ Community Hub');
  if(/^ka\b/i.test(launchLocale))splash.setAttribute('aria-label','AOZ Community Hub იტვირთება');
  const sharp=new Image();
  sharp.onload=()=>{if(!splash.hidden&&sharp.naturalWidth>0)logo.src=sharp.src};
  sharp.src='../assets/aoz-splash-512.svg';
  const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches===true;
  let leaving=false,abandoned=false,openedMetric=false;
  globalThis.aozClaimOpenMetric=()=>{if(openedMetric)return false;openedMetric=true;return true;};
  const hideSplash=source=>{
    if(!frame||source!==frame.contentWindow||leaving)return;
    try{bindFrame(frame.contentDocument);}catch{}
    leaving=true;guestButton.hidden=true;
    requestAnimationFrame(()=>{
      if(reduce){splash.hidden=true;return}
      splash.style.opacity='0';
      setTimeout(()=>{splash.hidden=true},200);
    });
  };
  const guestButton=document.getElementById('syncGuest');
  const retryButton=document.getElementById('syncRetry');
  const statusText=document.getElementById('syncStatusText');
  const reviewBox=document.getElementById('syncReview');
  let statusCode=-1,canRetry=false,review=null,reviewDraft=null;
  const language=()=>{
    let tag;
    try{tag=frame?.contentDocument?.getElementById('lang')?.value}catch{}
    const raw=String(tag||globalThis.Telegram?.WebApp?.initDataUnsafe?.user?.language_code||navigator.language).toLowerCase().replaceAll('_','-');
    return /^zh-(?:hans|cn|sg|my)(?:-|$)/.test(raw)?'zh-hans':raw.split('-')[0];
  };
  function paint(){
    if(statusCode<0)return;
    const l=language(), t=AOZSyncStatusCopy(l);
    statusText.textContent=t[statusCode];retryButton.textContent=t[2];retryButton.hidden=!canRetry;status.dir=l==='ar'?'rtl':'ltr';status.hidden=false;
    if(!review){reviewBox.hidden=true;reviewBox.replaceChildren();return;}
    const active=review;
    HubConflictUI.mount(reviewBox,{
      review:active,locale:l,disabled:busy,draft:reviewDraft,
      title:key=>{try{return frame?.contentWindow?.aozSyncSectionTitle?.(key)}catch{return null}},
      apply:pick=>{if(busy||review!==active)return;hold=false;attempts=0;void sync(false,{pick,reviewToken:active.reviewToken});},
      download:()=>{
        try{
          const backup=client.reviewBackup(active.reviewToken);if(!backup)return;
          const data=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'});
          const url=URL.createObjectURL(data), link=document.createElement('a');
          link.href=url;link.download='aoz-conflicting-copies.json';document.body.append(link);
          link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
        }catch{/* The displayed choices remain intact. */}
      }
    });
  }
  function say(code,retry=false){
    statusCode=code;canRetry=retry;paint();
  }
  function clearReview(){review=null;reviewDraft=null;reviewBox.hidden=true;reviewBox.replaceChildren();}
  function hideStatus(){clearReview();statusCode=-1;status.hidden=true;retryButton.hidden=true;}
  const appURL=new URL('../index.html',location.href);
  appURL.search=location.search;
  const guest=()=>{
    const target=new URL(appURL.href);
    target.searchParams.set('aozLocal','1');target.hash=location.hash;location.replace(target.href);
  };
  if(!config?.publicBeta){guest();return}
  guestButton.textContent=AOZSyncStatusCopy(globalThis.Telegram?.WebApp?.initDataUnsafe?.user?.language_code||navigator.language)[9];
  guestButton.hidden=false;
  guestButton.onclick=()=>{abandoned=true;client?.close();guest();};
  let client,account,frame,busy=false,dirty=false,timer,interacted=false,attempts=0,hold=false;
  const delays=[800,2000,5000],bootDefaults=new Map();
  const pauseUntilEdit=Symbol();
  const visible=()=>document.visibilityState!=='hidden';
  function later(delay=500){
    clearTimeout(timer);
    if(!busy&&!hold&&visible())timer=setTimeout(()=>void sync(),delay);
  }
  function retryNow(){if(busy)return;attempts=0;hold=false;void sync(false,null,statusCode===8);}
  retryButton.onclick=retryNow;
  function transient(error){
    return ['AbortError','TimeoutError','TypeError'].includes(error?.name)||
      ['unavailable','local-changed','busy','rate-limited'].includes(error?.message);
  }
  function scheduleRetry(){
    if(attempts>=delays.length){
      // Keep a failed read quiet when nothing was saved, but let a later edit retry.
      hold=dirty?true:pauseUntilEdit;
      if(dirty)say(1,true);else hideStatus();
      return;
    }
    later(delays[attempts++]);
  }
  const wired=new WeakSet();
  function bindFrame(doc){
    if(!doc||wired.has(doc))return;
    wired.add(doc);
    for(const type of ['click','change','input','keydown'])doc.addEventListener(type,e=>{if(e.isTrusted)interacted=true},true);
    doc.addEventListener('change',e=>{if(e.target?.id==='lang')paint();});
      doc.addEventListener('load',e=>{if(e.target?.tagName==='IFRAME')try{bindFrame(e.target.contentDocument)}catch{}},true);
      for(const f of doc.querySelectorAll('iframe'))try{bindFrame(f.contentDocument)}catch{}
  }
  function open(){
    if(frame)return;
    frame=document.createElement('iframe');
    frame.title='AOZ Community Hub';
    frame.addEventListener('load',()=>{
      try{
        const doc=frame.contentDocument;
        if(!doc||doc.URL==='about:blank')return;
        bindFrame(doc);paint();
        // Safety net for a cached inner app without the ready callback.
        hideSplash(frame.contentWindow);
      }catch{hideSplash(frame.contentWindow)}
    });
    frame.src=appURL.href;
    document.body.append(frame);
  }
  function reload(){
    if(frame){interacted=false;bootDefaults.clear();if(frame.contentDocument?.URL!=='about:blank')frame.contentWindow.location.reload();}
  }
  async function sync(initial=false,choice=null,reloadOnChange=false){
    if(busy||hold&&!initial)return;
    clearTimeout(timer);
    if(!initial&&navigator.onLine===false){if(dirty)scheduleRetry();return}
    busy=true;
    retryButton.disabled=true;if(review)paint();
    const changedHere=dirty;
    dirty=false;
    let wait=false,again=false;
    try {
      const result=await client.sync({allowUpload:initial||changedHere||Boolean(choice),canHydrate:initial?()=>!interacted&&!abandoned:null,...choice});
      switch(result.status){
        case 'deferred':
          clearReview();dirty=dirty||changedHere;hold=true;say(8,true);break;
        case 'retry': clearReview();dirty=dirty||changedHere;wait=true;break;
        case 'review':
          review=result;reviewDraft=Object.create(null);
          dirty=dirty||changedHere;hold=true;say(4,true);break;
        case 'deleted':
          clearReview();dirty=dirty||changedHere;hold=true;say(5,false);break;
        case 'upload-needed':
          clearReview();dirty=true;again=true;break;
        case 'synced':
          clearReview();attempts=0;
          if(dirty)again=true;
          hideStatus();
          if(result.changed.length&&frame&&(result.resolved||reloadOnChange||!interacted)&&!dirty)reload();
          break;
      }
    }catch(error){
      clearReview();dirty=dirty||changedHere;
      if(error?.message==='account-changed'||error?.message==='account-mismatch'){
        guest();return;
      }
      if(['auth','telegram_auth','no-telegram'].includes(error?.message)){
        hold=true;if(dirty)say(7,false);else hideStatus();return;
      }
      if(transient(error))wait=true;
      else{hold=true;if(dirty)say(1,true);else hideStatus();}
    }finally{
      busy=false;retryButton.disabled=false;if(review)paint();
      if(wait)scheduleRetry();
      else if(again)later();
    }
  }
  try {
    client=HubSyncClient.create({storage:localStorage,request:config.request,credential:config.credential});
    account=await client.connect();if(abandoned)return;
    const signed=config.credential();
    globalThis.AOZHubDeviceRecoveryIdentity=()=>{
      if(config.credential()!==signed)return null;
      let user;
      try{user=JSON.parse(new URLSearchParams(signed).get('user'));}catch{}
      if(String(user?.id)!==account)return null;
      const username=typeof user.username==='string'&&/^[A-Za-z0-9_]{1,32}$/.test(user.username)?'@'+user.username:'';
      try{return Object.freeze({accountId:account,label:username||'#'+account,revision:client.confirmedRevision(),readCityArchive:client.readCityArchive});}catch{return null;}
    };
    // Only migrate previously account-scoped data. Legacy keys shared by a
    // WebView are never read or copied into another account.
    try{await client.migrate(k=>localStorage.getItem(k+':telegram:'+account),{accountScoped:true})}catch{}
    const localOnly=/^(?:aozMyCity_v1_(?:backups|pinned)|aozHubDeviceLocale_v1)$/;
    const deviceKey=k=>{
      if(!localOnly.test(k)||config.credential()!==signed)throw Error('unknown-setting');
      return 'aozHubPreviewDevice_v1:'+account+':'+k;
    };
    const set=(k,v)=>{
      const tracked=HubSyncState.keys.includes(k);
      const prev=tracked?client.scoped.getItem(k):localStorage.getItem(deviceKey(k));
      // The City form verifies its write by reading this adapter back. Its
      // profile must always go to persistent storage, including before load.
      if(tracked&&!interacted&&k!=='aozMyCity_v1'){bootDefaults.set(k,v);return;}
      if(prev!==v){
        if(tracked){
          if(v===null)client.scoped.removeItem(k);else client.scoped.setItem(k,v);
          if(client.scoped.getItem(k)!==v)throw Error('storage-write');
          let needsSync=true;
          try{
            const before=HubSyncState.snapshot(key=>key===k?prev:null);
            const after=HubSyncState.snapshot(key=>key===k?v:null);
            needsSync=before[k]!==after[k];
          }catch{/* A value the cloud cannot accept still belongs in the local profile. */}
          if(needsSync){
            dirty=true;attempts=0;
            if(statusCode===1||hold===pauseUntilEdit){hold=false;hideStatus();}
            if(!hold)later();
          }
        }else if(v===null)localStorage.removeItem(deviceKey(k));
        else localStorage.setItem(deviceKey(k),v);
      }
      if(tracked)bootDefaults.delete(k);
    };
    globalThis.AOZ_HUB_SYNC_STORAGE={
      accountScoped:true,
      getItem:k=>{
        if(!HubSyncState.keys.includes(k))return localStorage.getItem(deviceKey(k));
        const persistent=client.scoped.getItem(k);
        return bootDefaults.has(k)?bootDefaults.get(k):persistent;
      },
      setItem:(k,v)=>set(k,String(v)),removeItem:k=>set(k,null)
    };
    globalThis.AOZ_HUB_SYNC_PREVIEW=true;
    globalThis.AOZ_HUB_SYNC_TELEGRAM=true;
    globalThis.aozHideCloudSplash=hideSplash;
    try{dirty=client.hasLocalChanges();}catch{}
    open();
    void sync(true);
    window.addEventListener('online',()=>{if(!hold)retryNow();});
    document.addEventListener('visibilitychange',()=>{
      if(!visible()&&dirty&&!hold)void sync();
      if(visible()&&!hold&&(dirty||attempts>0||!interacted))void sync();
    });
  }catch{
    // Nothing is uploaded or exposed from an unverified session.
    if(!abandoned)guest();
  }
})();
