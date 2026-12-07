(()=>{'use strict';
const ru=lang()==='ru';
const L=(r,e)=>HubAssistantLocales.t(lang(),e);
const strings={
home:L('Игровой помощник','Game assistant'), editor:L('Редактор','Editor'), translator:L('Переводчик','Translator'), clip:L('Буфер обмена','Clipboard'), note:L('Заметки','Notes'), timers:L('Таймеры','Timers'), calc:L('Калькуляторы','Calculators'),
back:L('Назад','Back'), local:L('Данные хранятся на устройстве','Data stays on your device'), soon:L('В разработке','In development'), import:L('Импортировать текущий буфер','Import current clipboard'), search:L('Поиск по истории…','Search history…'), searchNotes:L('Найти заметку…','Find a note…'), all:L('Все','All'), pinned:L('Избранное','Pinned'),
expand:L('Развернуть полностью','Show full text'), shrink:L('Свернуть','Collapse'), copy:L('Копировать','Copy'), pin:L('Закрепить','Pin'), unpin:L('Открепить','Unpin'), edit:L('Редактировать','Edit'), remove:L('Удалить','Delete'), send:L('В редактор','To editor'), more:L('Показать ещё','Show more'), cancel:L('Отмена','Cancel'), save:L('Сохранить','Save'), addNote:L('Создать заметку','New note'), title:L('Название','Title'), body:L('Текст','Text'), confirmDelete:L('Удалить эту запись?','Delete this entry?'), emptyList:L('Здесь пока пусто','Nothing here yet'), noMatch:L('Ничего не найдено','No matches'), replace:L('Заменить черновик','Replace draft'), append:L('Добавить к черновику','Append to draft'), draft:L('В редакторе уже есть текст. Что сделать?','The editor has a draft. What should we do?'), units:L('симв.','chars'), privacy:L('Импортируй только нужные тексты. Пароли и коды лучше не сохранять.','Import only texts you need. Avoid storing passwords and codes.')
};
const statuses={ok:L('Готово','Done'),duplicate:L('Уже в истории — дата обновлена','Already in history — date updated'),empty:L('Нет текста','No text'),too_long:L('Лимит — 100 000 символов','Limit: 100,000 characters'),full:L('Хранилище заполнено. Удали ненужные записи.','Storage full. Remove unused entries.'),no_focus:L('Окно должно быть активно. Повтори действие.','Focus the window and try again.'),sensitive:L('Защищённый текст не сохраняется','Sensitive text was not stored'),unsupported:L('В буфере нет обычного текста','Clipboard does not contain plain text'),missing:L('Запись не найдена','Entry not found'),already_exists:L('Такой текст уже сохранён','This text already exists'),error:L('Операция не выполнена','Operation failed')};
const icons={
home:'<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',
translator:'<path d="M3 5h12M9 3v2m4 0c-1 6-4 9-9 12m1-9c2 4 5 7 9 9M14 20l4-10 4 10m-6-4h4"/>',
editor:'<path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-4 1 1 0 0 1 1-2h3a3 3 0 0 0 3-3 9 9 0 0 0-9-9Z"/><path d="M7 11h.01M10 7h.01M15 7h.01M18 11h.01"/>',
clip:'<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6m-6 4h6"/>',
timers:'<circle cx="12" cy="14" r="7"/><path d="M12 10v4l3 2M9 3h6m-3 0v4m6 1 2-2"/>',
calc:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8m-8 5h2m4 0h2m-8 4h2m4 0h2"/>',
note:'<path d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6V3Zm-2 4h4M4 12h4m-4 5h4m3-9h6m-6 5h6"/>',
shield:'<path d="M12 3 4 6v6c0 5 4 8 8 10 4-2 8-5 8-10V6z"/><path d="m8 12 3 3 5-6"/>',
arrow:'<path d="m12 5-7 7 7 7M5 12h14"/>',
copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
pin:'<path d="m16 3 5 5-4 2-2 6-4-4-7 7m4-8 6-2 2-6"/>',
edit:'<path d="m14 5 5 5M4 20l4-1 12-12-5-5L3 15z"/>',
remove:'<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
import:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
chevron:'<path d="m9 5 7 7-7 7"/>',
reorder:'<path d="M9 5h11M9 12h11M9 19h11M4 5h.01M4 12h.01M4 19h.01"/>'
};
function el(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}
function ico(name){const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.7');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.setAttribute('aria-hidden','true');s.innerHTML=icons[name]||icons.home;return s;}
function button(label,fn,cls='',icon){const b=el('button',cls);b.type='button';if(icon)b.append(ico(icon));if(label)b.append(el('span','',label));b.onclick=fn;return b;}
function mini(name,label,fn,active=false){const b=button('',fn,'haMini'+(active?' active':''),name);b.title=label;b.setAttribute('aria-label',label);return b;}
function bridge(method,...args){try{return window.HubAndroid[method](...args);}catch(e){return null;}}
const main=document.querySelector('main'),editor=$('hubEditor'),page=el('section','haPage');page.id='assistantPage';main.insertBefore(page,editor);
const bar=el('div','haNav');bar.id='assistantNav';main.insertBefore(bar,page);
let screen='home',kind='clip',query='',folderFilter='',onlyPinned=false,offset=0,entries=[],expanded=new Set(),pendingDelete=0,statusNode,listNode,countNode,moreNode,searchNode,searchDebounce=0;
function go(next){HubAssistantTools.leave();clearTimeout(searchDebounce);screen=next;document.body.dataset.screen=next;bar.replaceChildren();page.replaceChildren();editor.hidden=next!=='editor';page.hidden=next==='editor';$('quick').hidden=next!=='editor';
 if(next!=='home'){bar.append(button(strings.back,()=>go('home'),'haBack','arrow'),el('strong','',next==='language'?HubAssistantLocales.t(lang(),'App language'):next==='order'?HubAssistantLocales.t(lang(),'Tool order'):strings[next]||''));}
 bar.hidden=next==='home';window.scrollTo(0,0);
 if(next==='home')home();
 if(next==='order')orderScreen();
 if(next==='clip'||next==='note'){kind=next;query='';folderFilter='';onlyPinned=false;expanded.clear();pendingDelete=0;collection();}
 if(next==='translator')translatorScreen();
 if(next==='timers')HubAssistantTools.timers({page,el,button,bridge,go});
 if(next==='calc')HubAssistantTools.calculators({page,el,button,bridge,go});
 if(next==='language')languagePicker();
}
const DEFAULT_ORDER=['translator','editor','clip','timers','calc','note'];
const TOOL_ORDER_KEY='assistantToolOrderV1';
const defs={
 translator:[L('Перевод сообщений','Translate messages'),'#65b9ff'],
 editor:[L('Цвета и оформление','Colors and styles'),'#ba9aff'],
 clip:[L('История текстов','Text history'),'#64d5a6'],
 timers:[L('Игровые события','Game events'),'#efbc72'],
 calc:[L('Быстрые расчёты','Quick calculations'),'#81c9ed'],
 note:[L('Важная информация','Important information'),'#efcf88']
};
const tr=k=>HubAssistantLocales.t(lang(),k);
function getToolOrder(){
 try{const a=JSON.parse(localStorage.getItem(TOOL_ORDER_KEY)||'null');
 if(Array.isArray(a)&&a.length===DEFAULT_ORDER.length&&new Set(a).size===a.length&&a.every(k=>DEFAULT_ORDER.includes(k)))return a;}
 catch(e){}
 return DEFAULT_ORDER.slice();
}
function home(){
 const heading=el('div','haHeading');const mark=el('div','haMark');mark.append(brandMark());const labels=el('div','haHeadingLabels');labels.append(el('strong','','HUB ASSISTANT'),el('div','haSub',strings.home));heading.append(mark,labels);
 const current=HubAssistantLocales.registry.find(r=>r[0]===lang());const language=button('',()=>go('language'),'haLanguage');language.append(flag(lang()),el('span','haLanguageName',current?.[2]||'English'));language.id='haLanguage';language.setAttribute('aria-label',tr('Choose language'));heading.append(language);page.append(heading);
 const order=button('',()=>go('order'),'haOrderButton');order.id='haToolOrder';order.setAttribute('aria-label',tr('Tool order'));order.title=tr('Tool order');order.append(ico('reorder'));
 const toolLine=el('div','haToolLine');toolLine.append(el('span','',tr('Tools')),order);page.append(toolLine);
 const grid=el('div','haGrid');
 for(const key of getToolOrder()){const [desc,color]=defs[key];const b=button('',()=>go(key),'haTile');b.dataset.tool=key;b.style.setProperty('--accent',color);const txt=el('div','haTileWords');txt.append(el('strong','',strings[key]),el('span','haSub',desc));b.append(ico(key),txt);grid.append(b);}
 page.append(grid);
 const foot=el('div','haPrivacy');foot.append(ico('shield'),el('span','',strings.local));page.append(foot);
}
function orderScreen(){
 let working=getToolOrder(),drag=null;const list=el('div','haOrderList');list.id='haOrderList';
 page.append(el('p','haOrderHint',tr('Drag to rearrange')),list);
 function move(from,to){if(from===to||to<0||to>=working.length)return;const [key]=working.splice(from,1);working.splice(to,0,key);render();}
 function render(){list.replaceChildren();working.forEach((key,i)=>{
  const row=el('div','haOrderRow');row.dataset.key=key;row.style.setProperty('--accent',defs[key][1]);
  const grip=button('',null,'haGrip');grip.type='button';grip.setAttribute('aria-label',tr('Drag to rearrange')+' · '+strings[key]);grip.append(ico('reorder'));
  grip.addEventListener('pointerdown',e=>{if(drag||e.button!==0)return;drag={key,id:e.pointerId};try{list.setPointerCapture(e.pointerId);}catch(err){}list.classList.add('dragging');row.classList.add('isDragging');e.preventDefault();});
  const icon=ico(key);icon.classList.add('haOrderIcon');
  const label=el('strong','haOrderName',strings[key]);
  const up=button('↑',()=>move(i,i-1),'haOrderArrow');up.disabled=i===0;up.dataset.move='up';up.setAttribute('aria-label',tr('Move up')+' · '+strings[key]);
  const down=button('↓',()=>move(i,i+1),'haOrderArrow');down.disabled=i===working.length-1;down.dataset.move='down';down.setAttribute('aria-label',tr('Move down')+' · '+strings[key]);
  row.append(grip,icon,label,up,down);if(drag?.key===key)row.classList.add('isDragging');list.append(row);
 });}
 list.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;e.preventDefault();
  const rows=Array.from(list.children);const candidate=rows.find(row=>{const r=row.getBoundingClientRect();return e.clientY>=r.top&&e.clientY<=r.bottom;});
  if(candidate&&candidate.dataset.key!==drag.key)move(working.indexOf(drag.key),working.indexOf(candidate.dataset.key));
  const box=list.getBoundingClientRect();if(e.clientY<Math.max(20,box.top+18))window.scrollBy(0,-8);else if(e.clientY>innerHeight-28)window.scrollBy(0,8);
 },{passive:false});
 function finish(e){if(!drag||drag.id!==e.pointerId)return;drag=null;list.classList.remove('dragging');try{if(list.hasPointerCapture(e.pointerId))list.releasePointerCapture(e.pointerId);}catch(err){}render();}
 list.addEventListener('pointerup',finish);list.addEventListener('pointercancel',finish);list.addEventListener('lostpointercapture',finish);
 const save=button(strings.save,()=>{try{localStorage.setItem(TOOL_ORDER_KEY,JSON.stringify(working));go('home');}catch(e){note.textContent=statuses.error;}},'haPrimary');save.id='haOrderSave';
 const note=el('p','haOrderHint');const actions=el('div','haOrderActions');actions.append(save,button(strings.cancel,()=>go('home'),'haSecondary'));page.append(actions,note);render();
}
function translatorScreen(){
 const result=bridge('openTranslator');renderTranslatorStatus(result===true?'opening':'unsupported');
}
function renderTranslatorStatus(state){
 const msg=el('div','haPlanned');
 const label=state==='opening'?tr('Opening translator…'):state==='unsupported'?tr('Translator unavailable on this device'):statuses.error;
 msg.append(ico('translator'),el('p','',label));
 const modelState=bridge('modelStateLabel');if(modelState&&state!=='unsupported')msg.append(el('p','haSub',modelState));
 if(state!=='unsupported'&&typeof window.HubAndroid?.openModelSettings==='function')msg.append(button(bridge('modelActionLabel')||strings.translator,()=>bridge('openModelSettings'),'haPrimary'));
 if(state==='error')msg.append(button(strings.translator,()=>go('translator'),'haSecondary'));
 msg.append(button(strings.back,()=>go('home'),'haSecondary'));page.replaceChildren(msg);
}
window.hubAssistantGoHome=()=>go('home');
window.hubAssistantTranslatorFailed=()=>{if(screen==='translator')renderTranslatorStatus('error');};
function brandMark(){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 80 80');svg.setAttribute('aria-hidden','true');svg.innerHTML='<rect x="5" y="5" width="70" height="70" rx="21" fill="#1b3650" stroke="#72b9ef" stroke-width="1.5"/><path d="M22 24V56M58 24V56M22 40H58" stroke="#9bd8ff" stroke-width="8" stroke-linecap="round"/><circle cx="64" cy="15" r="4" fill="#64d5a6"/>';return svg;}
function flag(code){const f=el('span','haFlag',HubAssistantLocales.flags[code]);f.setAttribute('aria-hidden','true');return f;}
function languagePicker(){
 const list=el('div','haLangList');
 for(const [code,tag,name] of HubAssistantLocales.registry){const b=button('',()=>{if(code===lang()){go('home');return;}if(typeof window.HubAndroid?.changeLanguage==='function'){if(bridge('changeLanguage',code)!==true){const err=el('p','haStatus',statuses.error);list.append(err);}return;}try{localStorage.setItem('assistantLanguage',code);location.reload();}catch(e){const err=el('p','haStatus',statuses.error);list.append(err);}},'haSecondary');b.append(flag(code),el('bdi','haLanguageName',name));if(code===lang())b.append(el('span','haLangCheck','✓'));b.lang=tag;b.dir=document.documentElement.dir;b.dataset.language=code;b.setAttribute('aria-pressed',String(code===lang()));list.append(b);}
 page.append(list);
}
function planned(key){const p=el('div','haPlanned');p.append(ico(key),el('h3','',strings[key]),el('p','',key==='translator'?L('Подключим после выбора языковой модели.','Available after the language model is selected.'):L('Этот инструмент ещё не подключён.','This tool is not connected yet.')),button(strings.back,()=>go('home'),'haPrimary'));page.append(p);}
function status(code){if(statusNode){statusNode.textContent=statuses[code]||statuses.error;statusNode.dataset.error=String(!['ok','duplicate'].includes(code));}}
function collection(){
 const tt=k=>HubAssistantLocales.t(lang(),k);
 const top=el('div','haCollection');statusNode=el('div','haStatus');statusNode.setAttribute('role','status');
 if(kind==='clip'){const imp=button(strings.import,()=>{const code=bridge('importClipboard');refresh();status(code);},'haPrimary','import');imp.id='haImport';top.append(imp,el('p','haHint',strings.privacy));}
 else top.append(button(strings.addNote,()=>editForm(null),'haPrimary','plus'));
 searchNode=el('input','haSearch');searchNode.type='search';searchNode.placeholder=kind==='clip'?strings.search:strings.searchNotes;searchNode.value=query;searchNode.maxLength=200;searchNode.id='haSearch';searchNode.oninput=()=>{query=searchNode.value;clearTimeout(searchDebounce);searchDebounce=setTimeout(()=>{expanded.clear();refresh();},180);};
 const tabs=el('div','haTabs');const all=button(strings.all,()=>{onlyPinned=false;all.setAttribute('aria-pressed','true');pinned.setAttribute('aria-pressed','false');refresh();},'');const pinned=button(strings.pinned,()=>{onlyPinned=true;all.setAttribute('aria-pressed','false');pinned.setAttribute('aria-pressed','true');refresh();},'');all.setAttribute('aria-pressed',String(!onlyPinned));pinned.setAttribute('aria-pressed',String(onlyPinned));tabs.append(all,pinned);
 countNode=el('span','haCount');const summary=el('div','haSummary');summary.append(tabs,countNode);
 listNode=el('div','haList');listNode.id='haList';moreNode=button(strings.more,()=>load(false),'haSecondary');moreNode.id='haMore';
 top.append(searchNode);
 if(kind==='note'){const folders=el('select','haSearch');folders.setAttribute('aria-label',tt('Folder'));const allFolders=el('option','',tt('All folders'));allFolders.value='';folders.append(allFolders);let names=[];try{names=JSON.parse(bridge('folders')||'[]');}catch{}for(const name of names){const o=el('option','',name);o.value=name;folders.append(o);}folders.value=folderFilter;folders.onchange=()=>{folderFilter=folders.value;refresh();};top.append(folders);}
 const backups=el('details','haBackups');backups.append(el('summary','',tt('Backup')),el('p','haHint',tt('Existing entries will be kept.')),button(tt('Export backup'),()=>bridge('backup',false),'haSecondary'),button(tt('Import backup'),()=>bridge('backup',true),'haSecondary'));
 top.append(summary,statusNode,listNode,moreNode,backups);page.append(top);refresh();
}
function refresh(){offset=0;entries=[];if(statusNode)statusNode.textContent='';load(true);}
function load(reset){
 let result;try{result=JSON.parse(bridge('listEntries',kind,query,onlyPinned,offset,folderFilter)||'null');}catch(e){}
 if(!result||result.error||!Array.isArray(result.rows)){status('error');moreNode.hidden=true;return;}
 if(reset)listNode.replaceChildren();
 entries=entries.concat(result.rows);offset+=result.rows.length;countNode.textContent=String(result.total);moreNode.hidden=!result.more;
 if(!entries.length)listNode.append(el('div','haEmpty',query?strings.noMatch:strings.emptyList));
 for(const row of result.rows)listNode.append(card(row));
}
function full(id){try{return JSON.parse(bridge('getEntry',id)||'null');}catch(e){return null;}}
function card(row){
 const c=el('article','haEntry'+(kind==='note'?' haNote':''));c.dataset.id=row.id;if(kind==='note')c.dataset.color=String(row.color||0);
 const header=el('div','haMeta');
 const sources={editor:strings.editor,import:L('Импорт','Import'),note:strings.note,history:strings.clip};
 let date='';try{date=new Intl.DateTimeFormat(HubAssistantLocales.tag(lang()),{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(row.time);}catch{}
 header.append(el('span','',kind==='clip'?(sources[row.source]||strings.clip)+' · '+date:date),el('span','',row.length+' '+strings.units));c.append(header);
 if(kind==='note'&&row.folder)c.append(el('div','haSub',row.folder));if(kind==='note'&&row.title)c.append(el('strong','haNoteTitle',row.title));
 const text=el('div','haEntryText',row.text);const canExpand=row.length>row.text.length||row.text.length>85||row.text.includes('\n');
 let open=false;const exp=button(strings.expand,()=>{
   if(!open){const value=full(row.id);if(!value){status('missing');return;}text.textContent=value.text;text.classList.add('open');exp.querySelector('span').textContent=strings.shrink;open=true;expanded.add(row.id);}
   else{text.textContent=row.text;text.classList.remove('open');exp.querySelector('span').textContent=strings.expand;open=false;expanded.delete(row.id);}
 },'haExpand');exp.setAttribute('aria-expanded','false');
 const original=exp.onclick;exp.onclick=()=>{original();exp.setAttribute('aria-expanded',String(open));};
 c.append(text);if(canExpand)c.append(exp);
 if(expanded.has(row.id)&&canExpand)exp.click();
 const actions=el('div','haActions');
 actions.append(button(strings.copy,()=>{status(bridge('copyEntry',row.id));},'haCopy','copy'));
 actions.append(mini('editor',strings.send,()=>{const e=full(row.id);if(e)transfer(e.text);else status('missing');}));
 actions.append(mini('pin',row.pinned?strings.unpin:strings.pin,()=>{if(bridge('pinEntry',row.id,!row.pinned)){refresh();}else status('error');},row.pinned));
 actions.append(mini('edit',strings.edit,()=>{const e=full(row.id);if(e)editForm(e);else status('missing');}));
 actions.append(mini('remove',strings.remove,()=>{pendingDelete=row.id;showDelete();}));
 c.append(actions);
 function showDelete(){const old=c.querySelector('.haConfirm');if(old)old.remove();const box=el('div','haConfirm');box.append(el('p','',strings.confirmDelete),button(strings.cancel,()=>{pendingDelete=0;box.remove();},'haSecondary'),button(strings.remove,()=>{if(bridge('deleteEntry',row.id)){pendingDelete=0;expanded.delete(row.id);refresh();}else status('error');},'haDanger'));c.append(box);}
 return c;
}
function returnCollection(){page.replaceChildren();bar.replaceChildren(button(strings.back,()=>go('home'),'haBack','arrow'),el('strong','',strings[kind]));collection();}
function editForm(row){
 page.replaceChildren();const box=el('div','haForm');const title=el('input','');title.maxLength=100;title.placeholder=strings.title;title.value=row?.title||'';
 const folder=el('input','');folder.maxLength=80;folder.value=row?.folder||folderFilter;const colors=el('div','haNoteColors');let color=Number(row?.color||0);['#293b4b','#3c3553','#25463f','#4b4031'].forEach((c,i)=>{const b=button(String(i+1),()=>{color=i;for(const x of colors.children)x.setAttribute('aria-pressed',String(Number(x.dataset.color)===i));},'haColorSwatch');b.style.background=c;b.dataset.color=i;b.setAttribute('aria-pressed',String(i===color));colors.append(b);});
 const body=el('textarea','');body.maxLength=100000;body.rows=6;body.placeholder=strings.body;body.value=row?.text||'';
 const result=el('p','haStatus');const label=el('label','',strings.body);label.append(body);
 if(kind==='note'){const t=el('label','',strings.title);t.append(title);const f=el('label','',HubAssistantLocales.t(lang(),'Folder'));f.append(folder);const col=el('div','');col.append(el('label','',HubAssistantLocales.t(lang(),'Color')),colors);box.append(t,f,col);}
 box.append(label,result,button(strings.save,()=>{const code=kind==='note'?bridge('saveNote',row?.id||0,title.value,body.value,folder.value,color):bridge('editClip',row.id,body.value);if(code==='ok'){returnCollection();status('ok');}else result.textContent=statuses[code]||statuses.error;},'haPrimary'),button(strings.cancel,returnCollection,'haSecondary'));
 page.append(box);window.scrollTo(0,0);
}
function transfer(value){
 const field=$('edText');function apply(append){go('editor');field.value=append?field.value+'\n'+value:value;field.dispatchEvent(new Event('input',{bubbles:true}));field.focus();}
 if(!field.value){apply(false);return;}
 const box=el('div','haTransfer');box.append(el('p','',strings.draft),button(strings.replace,()=>apply(false),'haPrimary'),button(strings.append,()=>apply(true),'haSecondary'),button(strings.cancel,()=>box.remove(),'haSecondary'));
 page.prepend(box);box.scrollIntoView({block:'nearest'});
}
window.hubAssistantGo=go;window.hubAssistantRefresh=()=>{if((screen==='clip'||screen==='note')&&document.getElementById('haList'))returnCollection();};go('home');
})();
