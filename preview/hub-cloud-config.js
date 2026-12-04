(() => {
  'use strict';
  if(location.origin!=='https://c1365imperatorlsk.github.io' ||
      location.pathname!=='/aoz-community/preview/hub-cloud.html' || window.top!==window) return;
  const telegram=window.Telegram?.WebApp;
  const signed=()=>String(telegram?.initData||'');
  if(!new URLSearchParams(signed()).has('hash')) return;
  const endpoint='https://uumrupvxvlwwofsydgqd.supabase.co/functions/v1/aoz-hub-sync-beta';
  telegram.ready?.();
  telegram.expand?.();
  globalThis.AOZ_HUB_SYNC_PREVIEW_CONFIG={
    publicBeta:true,credential:signed,
    async request(body){
      const res=await fetch(endpoint,{method:'POST',credentials:'omit',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(4500)});
      if(!res.ok&&![400,401,403,409,413,503].includes(res.status))throw Error('unavailable');
      return res.json();
    }
  };
})();
