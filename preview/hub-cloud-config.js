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
      const startup=body?.action==='identify';
      // Retry only the read-only identity check on a transport failure.
      const deadline=Date.now()+(startup?5500:4500);
      for(let attempt=0;attempt<(startup?2:1);attempt++){
        const control=new AbortController();
        const timer=setTimeout(()=>control.abort(),Math.max(0,deadline-Date.now()));
        try{
          const res=await fetch(endpoint,{method:'POST',credentials:'omit',cache:'no-store',
            headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:control.signal});
          if(!res.ok&&![400,401,403,409,413,503].includes(res.status))throw Error('unavailable');
          return await res.json();
        }catch(error){
          const transport=control.signal.aborted||['AbortError','TimeoutError','TypeError'].includes(error?.name);
          if(!startup||attempt!==0||!transport||Date.now()>=deadline||signed()!==body.initData)throw error;
        }finally{clearTimeout(timer)}
      }
    }
  };
})();
