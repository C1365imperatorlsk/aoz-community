/* The normal Telegram app boots from its validated account snapshot. */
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
  let leaving=false,abandoned=false,openedMetric=false;
  globalThis.aozClaimOpenMetric=()=>{if(openedMetric)return false;openedMetric=true;return true;};
  const hideSplash=source=>{
    if(!frame||source!==frame.contentWindow||leaving)return;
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
  let statusCode=-1,canRetry=false,noticeTimer,review=null,reviewDraft=null;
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
    clearTimeout(noticeTimer);statusCode=code;canRetry=retry;paint();
    if(code===3)noticeTimer=setTimeout(hideStatus,3000);
  }
  function clearReview(){review=null;reviewDraft=null;reviewBox.hidden=true;reviewBox.replaceChildren();}
  function hideStatus(){clearReview();clearTimeout(noticeTimer);statusCode=-1;status.hidden=true;retryButton.hidden=true;}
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
  const visible=()=>document.visibilityState!=='hidden';
  function later(delay=500){
    clearTimeout(timer);
    if(!busy&&!hold&&visible()&&navigator.onLine!==false)timer=setTimeout(()=>void sync(),delay);
  }
  function retryNow(){if(busy)return;attempts=0;hold=false;void sync(false,null,statusCode===8);}
  retryButton.onclick=retryNow;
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
      doc.addEventListener('change',e=>{if(e.target?.id==='lang')paint();});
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
    if(frame){interacted=false;bootDefaults.clear();if(frame.contentDocument?.URL!=='about:blank')frame.contentWindow.location.reload();}
  }
  async function sync(initial=false,choice=null,reloadOnChange=false){
    if(busy||hold&&!initial)return;
    clearTimeout(timer);
    if(!initial&&navigator.onLine===false){say(1,true);return}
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
          if(dirty){say(0,true);again=true;}
          else if(changedHere||result.resolved)say(3);
          else hideStatus();
          if(result.changed.length&&frame&&(result.resolved||reloadOnChange||!interacted)&&!dirty)reload();
          break;
      }
    }catch(error){
      clearReview();dirty=dirty||changedHere;
      if(error?.message==='account-changed'||error?.message==='account-mismatch'){
        guest();return;
      }
      if(['auth','telegram_auth','no-telegram'].includes(error?.message)){
        hold=true;say(7,false);return;
      }
      if(transient(error))wait=true;
      else{hold=true;say(1,true);}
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
      try{return Object.freeze({accountId:account,label:username||'#'+account,revision:client.confirmedRevision()});}catch{return null;}
    };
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
      getItem:k=>HubSyncState.keys.includes(k)?(bootDefaults.has(k)?bootDefaults.get(k):client.scoped.getItem(k)):localStorage.getItem(deviceKey(k)),
      setItem:(k,v)=>set(k,String(v)),removeItem:k=>set(k,null)
    };
    globalThis.AOZ_HUB_SYNC_PREVIEW=true;
    globalThis.AOZ_HUB_SYNC_TELEGRAM=true;
    globalThis.aozHideCloudSplash=hideSplash;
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
