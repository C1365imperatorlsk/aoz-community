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
  const say=(r,e)=>{status.textContent=ru?r:e;status.hidden=false};
  const appURL=new URL('../index.html',location.href);
  appURL.search=location.search;
  const plain=()=>location.replace(new URL(appURL.pathname+'?aozLocal=1'+(appURL.search?'&'+appURL.search.slice(1):'')+location.hash,appURL).href);
  if(!config?.publicBeta){plain();return}
  let client,account,frame,busy=false,dirty=false,timer,interacted=false;
  const visible=()=>document.visibilityState!=='hidden';
  const later=()=>{
    clearTimeout(timer);
    if(!busy&&visible())timer=setTimeout(()=>void sync(),500);
  };
  function open(){
    if(frame)return;
    frame=document.createElement('iframe');
    frame.title='AOZ Community Hub';
    const wired=new WeakSet();
    function bind(doc){
      if(!doc||wired.has(doc))return;
      wired.add(doc);
      for(const type of ['click','change','input','keydown'])doc.addEventListener(type,e=>{if(e.isTrusted)interacted=true},true);
      doc.addEventListener('load',e=>{if(e.target?.tagName==='IFRAME')try{bind(e.target.contentDocument)}catch{}},true);
      for(const f of doc.querySelectorAll('iframe'))try{bind(f.contentDocument)}catch{}
    }
    frame.addEventListener('load',()=>{
      try{
        const doc=frame.contentDocument;
        if(!doc||doc.URL==='about:blank')return;
        bind(doc);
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
  async function sync(initial=false){
    if(busy){if(initial)throw Error('busy');return}
    clearTimeout(timer);
    busy=true;
    const changedHere=dirty;
    dirty=false;
    let succeeded=false;
    try {
      const result=await client.sync({allowUpload:initial||changedHere});
      if(result.status==='retry'){dirty=dirty||changedHere;return}
      if(result.status==='review'){
        // The account is known, but two devices independently edited the same setting.
        // Keep local edits and the cloud copy intact; never guess which to overwrite.
        dirty=dirty||changedHere;
        say('Настройки менялись на двух устройствах. Облачная копия не перезаписана.','Settings changed on two devices. The cloud copy was not overwritten.');
        return;
      }
      if(result.status==='deleted'){say('Облачная копия удалена. Настройки остались на устройстве.','Cloud copy was deleted. Settings were kept on this device.');return}
      if(result.status==='upload-needed'){dirty=true;succeeded=true;return}
      status.hidden=true;
      if(result.changed.length&&frame&&!interacted&&!dirty)reload();
      succeeded=true;
    }catch{
      dirty=dirty||changedHere;
      say('Не удалось сверить настройки с облаком. Изменения сохранены на этом устройстве.','Could not sync. Changes are saved on this device.');
    }finally{
      busy=false;
      if(succeeded&&dirty&&visible())later();
    }
  }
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
    const bootDefaults=new Map();
    const set=(k,v)=>{
      const tracked=HubSyncState.keys.includes(k);
      if(tracked&&!interacted){bootDefaults.set(k,v);return;}
      if(tracked)bootDefaults.delete(k);
      const prev=tracked?client.scoped.getItem(k):localStorage.getItem(deviceKey(k));
      if(prev===v)return;
      if(tracked){
        client.scoped.setItem(k,v);
        if(interacted){dirty=true;later()}
      } else if(v===null)localStorage.removeItem(deviceKey(k));
      else localStorage.setItem(deviceKey(k),v);
    };
    globalThis.AOZ_HUB_SYNC_STORAGE={
      getItem:k=>HubSyncState.keys.includes(k)?(bootDefaults.has(k)?bootDefaults.get(k):client.scoped.getItem(k)):localStorage.getItem(deviceKey(k)),
      setItem:(k,v)=>set(k,String(v)),removeItem:k=>set(k,null)
    };
    globalThis.AOZ_HUB_SYNC_PREVIEW=true;
    globalThis.AOZ_HUB_SYNC_TELEGRAM=true;
    globalThis.aozHideCloudSplash=hideSplash;
    await sync(true);
    open();
    window.addEventListener('online',()=>void sync());
    document.addEventListener('visibilitychange',()=>{
      if(!visible()&&dirty)void sync();
      if(visible()&&!interacted)void sync();
    });
  }catch{
    // Nothing is uploaded or exposed from an unverified session.
    plain();
  }
})();
