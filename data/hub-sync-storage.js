/* A verified preview host supplies account-scoped storage before app initialization. */
'use strict';
const HubPreferenceStorage = (() => {
  let host=globalThis;
  try {
    for(let i=0;i<4;i++){
      if(host.AOZ_HUB_GUEST_SESSION===true){
        // Guest edits never enter shared or account-specific browser storage.
        if(!host.AOZ_HUB_GUEST_STORAGE){
          const values=new Map();
          host.AOZ_HUB_GUEST_STORAGE=Object.freeze({
            getItem:key=>values.get(key)??null,
            setItem:(key,value)=>values.set(key,String(value)),
            removeItem:key=>values.delete(key)
          });
        }
        return host.AOZ_HUB_GUEST_STORAGE;
      }
      if(host.AOZ_HUB_SYNC_PREVIEW===true && host.AOZ_HUB_SYNC_STORAGE)return host.AOZ_HUB_SYNC_STORAGE;
      if(!host.parent||host.parent===host||host.parent.location.origin!==globalThis.location.origin)break;
      host=host.parent;
    }
  } catch {}
  return {
    getItem:key=>globalThis.localStorage.getItem(key),
    setItem:(key,value)=>globalThis.localStorage.setItem(key,value),
    removeItem:key=>globalThis.localStorage.removeItem(key)
  };
})();
