/* Local integration preview. No public entry point to this host. */
'use strict';
(async()=>{
  const status=document.getElementById('status'), activate=document.getElementById('import'),
    syncButton=document.getElementById('sync'), conflictBox=document.getElementById('conflicts');
  const config=globalThis.AOZ_HUB_SYNC_PREVIEW_CONFIG;
  const local=['127.0.0.1','localhost','[::1]'].includes(location.hostname);
  const owner=location.origin==='https://c1365imperatorlsk.github.io' &&
    location.pathname==='/aoz-community/preview/hub-sync.html' && config?.ownerPilot===true;
  if((!local&&!owner)||!config||
      typeof config.request!=='function'||typeof config.credential!=='function'){
    status.textContent='Этот режим открывается из Telegram по ссылке владельца.';
    return;
  }
  let account,frame,pending=false,allowUpload=false,rendered=false;
  const client=HubSyncClient.create({storage:localStorage,request:config.request,credential:config.credential});
  const localOnly=/^aozMyCity_v1_(?:backups|pinned)$/;
  const scopeMarker=()=>['aozHubPreviewEnabled_v1',account].join(':');
  let enabled=false,changedWhileBusy=false,lastInput=-Infinity;
  const say=s=>{status.textContent=s};
  const refresh=()=>{
    if(!frame){
      frame=document.createElement('iframe');frame.title='AOZ Community Hub';document.body.append(frame);
      const wired=new WeakSet();
      const bind=doc=>{
        if(!doc||wired.has(doc))return;
        wired.add(doc);
        for(const event of ['click','change','input'])doc.addEventListener(event,e=>{
          if(e.isTrusted)lastInput=performance.now();
        },true);
        doc.addEventListener('load',e=>{
          if(e.target?.tagName==='IFRAME')try{bind(e.target.contentDocument)}catch{}
        },true);
        for(const iframe of doc.querySelectorAll('iframe'))try{bind(iframe.contentDocument)}catch{}
      };
      frame.addEventListener('load',()=>{try{bind(frame.contentDocument)}catch{}});
    }
    frame.src='../hub-app.html';
  };
  function showConflicts(keys,reviewToken){
    const picks={};
    conflictBox.replaceChildren();
    for(const key of keys){
      const label=document.createElement('label');
      label.append(key+' ');
      const choice=document.createElement('select');
      for(const [v,n] of [['','Выбери версию'],['local','Оставить на устройстве'],['cloud','Взять из облака']]){
        const option=new Option(n,v);choice.add(option);
      }
      choice.onchange=()=>{picks[key]=choice.value};
      label.append(choice);conflictBox.append(label);
    }
    const save=document.createElement('button');save.textContent='Применить выбор';
    save.onclick=()=>{if(keys.every(k=>picks[k]))void run(picks,reviewToken)};
    conflictBox.append(save);
  }
  async function run(pick={},reviewToken=null){
    if(pending)return;
    pending=true; syncButton.disabled=true; activate.disabled=true;
    try{
      const result=await client.sync({allowUpload,pick,reviewToken});
      if(result.status==='review'){
        say('На устройстве и в облаке разные данные. Ничего не заменено.');
        showConflicts(result.conflicts,result.reviewToken);
        return;
      }
      conflictBox.replaceChildren();
      if(result.status==='retry'){say('Данные поменялись на другом устройстве. Нажми «Синхронизировать» ещё раз.');return;}
      if(result.status==='upload-needed'){say('Данные сохранены здесь. Чтобы включить облако, подтверди перенос.');return;}
      if(result.status==='deleted'){say('Облачная копия была удалена. Локальные настройки остались.');return;}
      if(result.linked&&!enabled){
        enabled=allowUpload=true;
        localStorage.setItem(scopeMarker(),'1');
      }
      say(result.linked?'Настройки устройства сверены с облаком.':'На этом аккаунте облачная копия ещё не создана.');
      if(changedWhileBusy&&enabled){
        changedWhileBusy=false;
        setTimeout(()=>{if(!pending)void run()},0);
      }
      if(result.changed.length&&rendered)refresh();
      return result;
    }catch(error){console.warn('Hub sync preview:',error.message);say('Не удалось синхронизировать. Данные на устройстве не сбрасывались.');}
    finally{pending=false;syncButton.disabled=false;activate.disabled=false;}
  }
  try {
    account=await client.connect();
    const initialCredential=config.credential();
    const deviceKey=k=>{
      if(!localOnly.test(k))throw Error('unknown local-only key');
      if(config.credential()!==initialCredential)throw Error('account-changed');
      return 'aozHubPreviewDevice_v1:'+account+':'+k;
    };
    let queued=false;
    const touched=()=>{
      if(!enabled||queued||performance.now()-lastInput>700)return;
      if(pending){changedWhileBusy=true;return;}
      queued=true;
      queueMicrotask(()=>{queued=false;if(!pending)void run()});
    };
    globalThis.AOZ_HUB_SYNC_STORAGE={
      getItem:k=>HubSyncState.keys.includes(k)?client.scoped.getItem(k):localStorage.getItem(deviceKey(k)),
      setItem:(k,v)=>{
        if(HubSyncState.keys.includes(k)){client.scoped.setItem(k,v);touched();}
        else localStorage.setItem(deviceKey(k),v);
      },
      removeItem:k=>{
        if(HubSyncState.keys.includes(k)){client.scoped.removeItem(k);touched();}
        else localStorage.removeItem(deviceKey(k));
      }
    };
    globalThis.AOZ_HUB_SYNC_PREVIEW=true;
    allowUpload=enabled=localStorage.getItem(scopeMarker())==='1';
    activate.hidden=false;syncButton.hidden=false;
    activate.onclick=async()=>{
      if(pending)return;
      try{
        await client.migrate(k=>localStorage.getItem(k+':telegram:'+account)??localStorage.getItem(k));
        allowUpload=enabled=true;
        localStorage.setItem(scopeMarker(),'1');
        const result=await run();
        if(result?.linked){rendered=true;refresh();}
      }catch(error){say('Не удалось перенести настройки. Исходные данные сохранены.');}
    };
    syncButton.onclick=()=>void run();
    window.addEventListener('online',()=>{if(enabled)void run()});
    const initial=await run();
    if(initial?.linked){rendered=true;refresh();}
    else if(!conflictBox.childElementCount&&!HubSyncState.keys.some(k=>localStorage.getItem(k)!==null||localStorage.getItem(k+':telegram:'+account)!==null)){rendered=true;refresh();}
  }catch(error){
    say('Telegram-аккаунт не подтверждён. Облачные данные не открыты.');
  }
})();
