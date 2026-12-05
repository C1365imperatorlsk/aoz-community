/* Enable cloud sync on the normal Telegram launch without affecting web visitors. */
(() => {
  'use strict';
  if (window.top!==window){
    try{
      if(window.parent.AOZ_HUB_SYNC_TELEGRAM===true && window.parent.location.origin===location.origin){
        window.Telegram=window.Telegram||{};
        window.Telegram.WebApp=window.parent.Telegram.WebApp;
      }
    }catch{}
    return;
  }
  const entry=window.AOZ_HUB_ENTRY===true;
  const production=location.origin==='https://c1365imperatorlsk.github.io' &&
    ['/aoz-community/','/aoz-community/index.html','/aoz-community/hub-app.html'].includes(location.pathname);
  const query=new URLSearchParams(location.search);
  const launch=new URLSearchParams(String(window.Telegram?.WebApp?.initData||''));
  const cloud=production&&!query.has('aozLocal')&&launch.has('hash')&&launch.has('user')&&launch.get('start_param')!=='citypilot';
  if(cloud||entry){
    const route=new URL((cloud?'preview/hub-cloud.html':'hub-app.html')+location.search+location.hash,location.href);
    if(cloud)route.searchParams.set('aozBoot','9');
    location.replace(route.href);
    return;
  }
  if(production&&query.has('aozLocal')){
    window.AOZ_HUB_GUEST_SESSION=true;
    window.addEventListener('DOMContentLoaded',()=>{
      const line=document.createElement('div');
      line.role='status';
      line.style.cssText='padding:8px 12px;background:#33271a;color:#fff;font-size:13px';
      line.textContent=AOZSyncStatusCopy(window.Telegram?.WebApp?.initDataUnsafe?.user?.language_code||navigator.language)[6];
      line.dir='auto';
      document.body.prepend(line);
    },{once:true});
  }
})();
