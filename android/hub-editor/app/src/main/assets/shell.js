'use strict';
const $=id=>document.getElementById(id);
const hubScreens={},hubCopy={},hubIcons={},hubCalcs=[];
let hubLabels=()=>{};
const hubTiles=()=>{},analyticsCapture=()=>{};
const supported=['ru','en','es','vi','ar','zh','zh-hans','hr','it','pt'];
const browserLanguage=(navigator.language||'en').toLowerCase();
const base=browserLanguage.startsWith('zh')?(/hans|cn|sg/.test(browserLanguage)?'zh-hans':'zh'):browserLanguage.split('-')[0];
const lang=()=>supported.includes(base)?base:'en';
document.documentElement.lang=lang();document.documentElement.dir=lang()==='ar'?'rtl':'ltr';
let fresh=false;try{fresh=localStorage.getItem('aozMessageEditor_v1')===null}catch{}
installMessageEditor();
$('hubEditor').hidden=false;
if(fresh){const a=document.querySelector('[data-destination="alliance"]');if(a)a.click();}
const mainCopy=$('edCopy'),quick=$('quickCopy');
function sync(){quick.textContent=mainCopy.textContent;quick.disabled=mainCopy.disabled; $('quick').hidden=false;}
quick.addEventListener('click',()=>{if(!mainCopy.disabled)mainCopy.click();});
new MutationObserver(sync).observe(mainCopy,{attributes:true,childList:true,subtree:true,characterData:true});sync();
