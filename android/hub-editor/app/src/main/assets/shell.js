'use strict';
const $=id=>document.getElementById(id);
const hubScreens={},hubCopy={},hubIcons={},hubCalcs=[];
let hubLabels=()=>{};
const hubTiles=()=>{},analyticsCapture=()=>{};
const supported=HubAssistantLocales.codes;
const browserLanguage=(navigator.language||'en').toLowerCase();
const base=browserLanguage.startsWith('zh')?(/hans|cn|sg|my/.test(browserLanguage)?'zh-hans':'zh'):browserLanguage.split('-')[0].replace(/^in$/,'id');
let chosen='';try{chosen=localStorage.getItem('assistantLanguage')||'';}catch{}
try{const native=window.HubAndroid.getLanguage();if(supported.includes(native)){chosen=native;localStorage.setItem('assistantLanguage',native);}}catch{}
const lang=()=>supported.includes(chosen)?chosen:(supported.includes(base)?base:'en');
globalThis.aozSurfacePreview=HubEditorExtraLocales[lang()];
// Native preferences are authoritative; only an explicit user choice may change them.

document.documentElement.lang=lang();document.documentElement.dir=lang()==='ar'?'rtl':'ltr';
let fresh=false;try{fresh=localStorage.getItem('aozMessageEditor_v1')===null}catch{}
installMessageEditor();
$('hubEditor').hidden=false;
if(fresh){const a=document.querySelector('[data-destination="alliance"]');if(a)a.click();}

(()=>{
// Keep the upstream editor and its listeners intact; reorganize existing DOM nodes only.
const root=$('hubEditor'), section=root.querySelector('section'), mainCopy=$('edCopy'),quick=$('quickCopy');
const byLabel=n=>section.querySelector('[data-ed="'+n+'"]');
const wrap=(tag,cls)=>{const e=document.createElement(tag);e.className=cls;return e;};
const moves=(to,...els)=>els.filter(Boolean).forEach(e=>to.append(e));
const labels={
ru:['Скопировать и свернуть','Дополнительно','Градиенты','Шаблоны','Настройки цвета','Скопировать'],
en:['Copy & collapse','More','Gradients','Templates','Color settings','Copy'],
es:['Copiar y minimizar','Más','Degradados','Plantillas','Ajustes de color','Copiar'],
vi:['Sao chép và thu gọn','Thêm','Chuyển màu','Mẫu','Cài đặt màu','Sao chép'],
ar:['نسخ وطي','المزيد','تدرجات','قوالب','إعدادات اللون','نسخ'],
zh:['複製並收合','更多','漸層','範本','色彩設定','複製'],
'zh-hans':['复制并收起','更多','渐变','模板','颜色设置','复制'],
hr:['Kopiraj i sklopi','Više','Gradijenti','Predlošci','Postavke boje','Kopiraj'],
it:['Copia e riduci','Altro','Sfumature','Modelli','Impostazioni colore','Copia'],
pt:['Copiar e recolher','Mais','Degradês','Modelos','Ajustes de cor','Copiar']
}[lang()]||HubAssistantLocales.editorQuick(lang());
const original=Array.from(section.children);
const compact=wrap('div','quickLayout');
const top=wrap('div','quickTop');
const counter=wrap('span','quickBudget');
moves(top,$('edDestination'),counter);
const text=$('edText');text.rows=2;text.placeholder=byLabel(2).textContent;
const palette=$('edQuick'),solid=$('edSolidBox');
const paletteWrap=wrap('div','quickPalette');
const paletteButton=wrap('button','quickPaletteButton');paletteButton.type='button';paletteButton.textContent='⋯';paletteButton.setAttribute('aria-label',labels[4]);
moves(paletteWrap,palette,paletteButton);
const preview=$('edPreview').parentElement;
const nav=wrap('div','quickNav');
const details=wrap('details','quickExtra');const summary=wrap('summary','');summary.textContent=labels[1];details.append(summary);
const templates=Array.from(section.querySelectorAll('details')).find(d=>d.querySelector('#edBuiltins'));
const originalPalette=solid.querySelectorAll('details')[0];
const moreBtn=(title,fn)=>{const b=wrap('button','');b.type='button';b.textContent=title;b.onclick=fn;nav.append(b);return b;};
function openExtra(){details.open=true;}
moreBtn(labels[3],()=>{openExtra();if(templates){templates.open=true;templates.scrollIntoView({block:'nearest'});}});
moreBtn(labels[2],()=>{openExtra();$('edTwo').click();section.querySelector('.edModes').scrollIntoView({block:'nearest'});});
moreBtn(labels[1],()=>{details.open=!details.open;if(details.open)details.scrollIntoView({block:'nearest'});});
paletteButton.onclick=()=>{openExtra();$('edSolid').click();if(originalPalette)originalPalette.open=true;solid.scrollIntoView({block:'nearest'});};
moves(compact,top,text,paletteWrap,$('edToolbar'),preview,$('edOver'),$('edSplit'),$('edParts'),$('edStatus'),nav,details);
section.prepend(compact);
for(const el of original)if(el.parentNode===section)details.append(el);
// The original copy button stays wired, but the sticky action is the only visible one.
mainCopy.classList.add('originalCopy');
const budget=$('edCount');let autoCollapse=true;
function sync(){
 quick.textContent=(autoCollapse?labels[0]:labels[5])||mainCopy.textContent;quick.disabled=mainCopy.disabled;$('quick').hidden=document.body.dataset.screen!=='editor';
 const stats=budget.querySelectorAll('strong');counter.textContent=stats[1]?.textContent||'';
 counter.dataset.budget=budget.dataset.budget||'normal';
}
quick.addEventListener('click',()=>{if(!mainCopy.disabled)mainCopy.click();});
new MutationObserver(sync).observe(mainCopy,{attributes:true,childList:true,subtree:true,characterData:true});
new MutationObserver(sync).observe(budget,{attributes:true,childList:true,subtree:true,characterData:true});
sync();
window.hubEditorSetAutoCollapse=(value)=>{autoCollapse=!!value;sync();};
window.hubEditorSetExpanded=(expanded)=>{document.body.classList.toggle('expanded',!!expanded);details.open=!!expanded;};

})();
