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
  if (location.origin!=='https://c1365imperatorlsk.github.io' ||
      !['/aoz-community/','/aoz-community/index.html'].includes(location.pathname)) return;
  if(new URLSearchParams(location.search).has('aozLocal')){
    window.AOZ_HUB_GUEST_SESSION=true;
    window.addEventListener('DOMContentLoaded',()=>{
      const line=document.createElement('div');
      line.role='status';
      line.style.cssText='padding:8px 12px;background:#33271a;color:#fff;font-size:13px';
      line.textContent=AOZSyncStatusCopy(window.Telegram?.WebApp?.initDataUnsafe?.user?.language_code||navigator.language)[6];
      line.dir='auto';
      document.body.prepend(line);
    },{once:true});
    return;
  }
  const launch=new URLSearchParams(String(window.Telegram?.WebApp?.initData||''));
  if(!launch.has('hash')||!launch.has('user')||launch.get('start_param')==='citypilot')return;
  const route=new URL('preview/hub-cloud.html'+location.search+location.hash,location.href);
  route.searchParams.set('aozBoot','17');
  location.replace(route.href);
})();

/* The authenticated Hub renders index.html in its own same-origin frame. */
(() => {
  if(!['/aoz-community/','/aoz-community/index.html'].includes(location.pathname))return;
  if(window.top!==window){
    try{
      if(window.parent.location.origin!==location.origin||window.parent.AOZ_HUB_SYNC_TELEGRAM!==true)return;
    }catch{return;}
  }
  const parent=document.currentScript;
  if(!parent?.src)return;
  const s=document.createElement('script');s.type='module';s.src=new URL('./alliance-pilot.js?v=6',parent.src).href;
  const ready=()=>document.head.append(s);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
})();
