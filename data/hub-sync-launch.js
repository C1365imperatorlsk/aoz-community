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
    window.addEventListener('DOMContentLoaded',()=>{
      const line=document.createElement('div');
      line.role='status';
      line.style.cssText='padding:8px 12px;background:#33271a;color:#fff;font-size:13px';
      const ru=/^ru\b/i.test(String(window.Telegram?.WebApp?.initDataUnsafe?.user?.language_code||navigator.language));
      line.textContent=ru?'Облако недоступно. Изменения в этом сеансе останутся на устройстве.':'Cloud sync unavailable. Changes in this session stay on this device.';
      document.body.prepend(line);
    },{once:true});
    return;
  }
  const launch=new URLSearchParams(String(window.Telegram?.WebApp?.initData||''));
  if(!launch.has('hash')||!launch.has('user')||launch.get('start_param')==='citypilot')return;
  const route=new URL('preview/hub-cloud.html'+location.search+location.hash,location.href);
  route.searchParams.set('aozBoot','4');
  location.replace(route.href);
})();
