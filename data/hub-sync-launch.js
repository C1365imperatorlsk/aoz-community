/* Owner pilot entry point; the backend independently checks the signed launch and active owner. */
(() => {
  'use strict';
  if (window.top !== window || location.origin !== 'https://c1365imperatorlsk.github.io' ||
      !['/aoz-community/','/aoz-community/index.html'].includes(location.pathname)) return;
  const launch=String(window.Telegram?.WebApp?.initData||'');
  if(new URLSearchParams(launch).get('start_param')!=='hubsync')return;
  location.replace(new URL('preview/hub-sync.html'+location.hash,location.href).href);
})();
