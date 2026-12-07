const HubAssistantLocales=(()=>{'use strict';
 const registry=[["ru","ru","Русский"],["en","en","English"],["es","es","Español"],["vi","vi","Tiếng Việt"],["ar","ar","العربية"],["zh","zh-Hant","繁體中文"],["hr","hr","Hrvatski"],["it","it","Italiano"],["pt","pt-BR","Português (Brasil)"],["de","de","Deutsch"],["nl","nl","Nederlands"],["fr","fr","Français"],["zh-hans","zh-Hans","简体中文"],["ja","ja","日本語"],["ko","ko","한국어"],["th","th","ภาษาไทย"],["tr","tr","Türkçe"],["pl","pl","Polski"],["ms","ms","Bahasa Melayu"],["id","id","Bahasa Indonesia"]];
 const codes=Object.freeze(registry.map(r=>r[0]));
 const dict=Object.fromEntries(codes.map(c=>[c,Object.freeze({...HubAssistantBaseDict[c],...HubAssistantToolsDict[c]})]));
 const t=(code,key)=>{const d=dict[code]||dict.en;if(!Object.hasOwn(d,key))throw new Error('Unknown locale key: '+key);return d[key];};
 const tag=code=>registry.find(r=>r[0]===code)?.[1]||'en';
 const editorQuick=code=>['Copy & collapse','More','Gradients','Templates','Color settings','Copy'].map(k=>t(code,k));
 return Object.freeze({codes,registry,dict,t,tag,editorQuick});
})();
