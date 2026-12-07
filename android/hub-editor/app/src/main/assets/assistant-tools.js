const HubAssistantTools=(()=>{
'use strict';
const t=k=>HubAssistantLocales.t(lang(),k), tag=()=>HubAssistantLocales.tag(lang());
let ticker=null;
function leave(){if(ticker!==null)clearInterval(ticker);ticker=null;}
const numFmt=(value,opts={})=>new Intl.NumberFormat(tag(),{maximumFractionDigits:8,...opts}).format(value);
function number(raw){const s=String(raw).trim().replace(/\s/g,'').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[,٫]/g,'.').replace(/−/g,'-');if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s))return NaN;return Number(s);}
function integer(raw){const s=String(raw).trim().replace(/\s/g,'').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));if(!/^\d{1,30}$/.test(s))return null;try{return BigInt(s);}catch{return null;}}
function calculate(a,b,op){const x=number(a),y=number(b);if(!Number.isFinite(x)||!Number.isFinite(y))return null;const n=op==='+'?x+y:op==='−'?x-y:op==='×'?x*y:op==='÷'&&y!==0?x/y:NaN;return Number.isFinite(n)?Number(n.toPrecision(15)):null;}
function percentage(a,b,op){const x=number(a),y=number(b);if(!Number.isFinite(x)||!Number.isFinite(y))return null;const n=op==='inc'?x*(1+y/100):op==='dec'?x*(1-y/100):op==='part'?x*y/100:NaN;return Number.isFinite(n)?Number(n.toPrecision(15)):null;}
function duration(values){const x=values.map(integer);if(x.some(v=>v===null))return null;return x[0]*86400n+x[1]*3600n+x[2]*60n+x[3];}
function formatDuration(s){let n=typeof s==='bigint'?s:BigInt(Math.max(0,Math.floor(s)));let d=n/86400n;n%=86400n;const h=n/3600n;n%=3600n;const m=n/60n;n%=60n;const pad=v=>v.toString().padStart(2,'0');return (d?d+' · ':'')+pad(h)+':'+pad(m)+':'+pad(n);}
function serverOffset(raw){const v=number(raw);return Number.isFinite(v)&&v>=-12&&v<=14&&Number.isInteger(v*60)?v*60:null;}
function serverToLocal(value,offset){if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)||offset===null)return null;const utc=Date.parse(value+':00Z');return Number.isFinite(utc)?utc-offset*60000:null;}
function statusText(code){return t(code==='ok'?'Done':code==='full'?'Maximum 100 timers':code==='invalid'?'Invalid value':code==='missing'?'Entry not found':code==='no_focus'?'Focus the window and try again.':'Operation failed');}
function field(api,label,value='0',type='text'){
 const l=api.el('label','',t(label));const input=api.el('input','');input.type=type;input.value=value;input.setAttribute('aria-label',t(label));if(type==='text')input.inputMode='decimal';l.append(input);return {l,input};
}
function choice(api,label,options){const l=api.el('label','',t(label)),s=api.el('select','');s.setAttribute('aria-label',t(label));for(const [id,word] of options){const o=api.el('option','',word);o.value=id;s.append(o);}l.append(s);return {l,input:s};}
function message(api){const e=api.el('p','haStatus');e.setAttribute('role','status');return e;}
function notice(api,container,label,action,exact){const box=api.el('div','haNotice');box.append(api.el('p','',t(label)),api.button(t(action),()=>api.bridge('openTimerSettings',exact),'haSecondary'));container.append(box);return box;}
function timers(api){
 leave();const {page,el,button,bridge}=api;
 const root=el('div','haTimerList');page.append(root);let list, notices, msg;
 function read(){try{const x=JSON.parse(bridge('listTimers')||'null');return Array.isArray(x)?x:null;}catch{return null;}}
 function showList(){
  root.replaceChildren();notices=el('div','haToolForm');root.append(notices);
  function perms(){if(!notices)return;notices.replaceChildren();if(bridge('exactTimers')!==true)notice(api,notices,'Exact alarms are disabled. Notifications may be delayed.','Allow exact alarms',true);if(bridge('timerNotifications')!==true)notice(api,notices,'Notifications are disabled.','Enable notifications',false);}
  perms();root.append(button(t('New timer'),showForm,'haPrimary','plus'));msg=message(api);root.append(msg);list=el('div','haTimerList');root.append(list);
  const rows=read();if(rows===null){msg.textContent=t('Operation failed');return;}if(!rows.length)list.append(el('div','haEmpty',t('Nothing here yet')));
  const cards=[];
  for(const row of rows.slice().sort((a,b)=>Number(a.done)-Number(b.done)||a.end-b.end)){
   const card=el('article','haTimerCard');card.dataset.timer=row.id;
   const head=el('div','haTimerTop'),title=el('strong','haTimerTitle',row.title);head.append(title,el('span','haSub',new Intl.DateTimeFormat(tag(),{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(row.end)));
   const clock=el('div','haTimerClock'),track=el('div','haTimerTrack'),fill=el('span','');track.append(fill);const actions=el('div','haTimerActions');
   actions.append(button(t('Restart'),()=>{const result=bridge('restartTimer',row.id);showList();msg.textContent=statusText(result);},'haSecondary'),button(t('Delete'),()=>{if(card.querySelector('.haConfirm'))return;const confirm=el('div','haConfirm');confirm.append(el('p','',t('Delete this entry?')),button(t('Cancel'),()=>confirm.remove(),'haSecondary'),button(t('Delete'),()=>{const result=bridge('removeTimer',row.id);showList();msg.textContent=statusText(result);},'haDanger'));card.append(confirm);},'haSecondary'));
   card.append(head,clock,track,actions);list.append(card);cards.push({row,card,clock,fill});
  }
  let lastPerms=0;
  function tick(){const now=Date.now();for(const {row,card,clock,fill} of cards){const left=Math.max(0,row.end-now);const done=row.done||left===0;clock.textContent=done?t('Timer finished'):formatDuration(Math.ceil(left/1000));card.classList.toggle('haTimerDone',done);fill.style.width=Math.max(0,Math.min(100,100*left/Math.max(1,row.duration)))+'%';}if(now-lastPerms>4000){lastPerms=now;const exact=bridge('exactTimers')===true,notif=bridge('timerNotifications')===true;const state=String(exact)+String(notif);if(notices.dataset.perms!==state){notices.dataset.perms=state;perms();}}}
  leave();tick();ticker=setInterval(tick,1000);
 }
 function showForm(){
  leave();root.replaceChildren();const form=el('div','haToolForm');
  const title=field(api,'Title','');title.input.inputMode='text';title.input.maxLength=100;
  const presets=el('div','haPresetList');for(const key of ['Shield','Alliance rally','Construction','Research','Custom event'])presets.append(button(t(key),()=>{title.input.value=t(key);},'haSecondary'));
  const units=['Days','Hours','Minutes','Seconds'].map((key,i)=>field(api,key,i===2?'5':'0'));const grid=el('div','haTimeFields');units.forEach(x=>grid.append(x.l));
  const warning=field(api,'Advance warning (minutes)','0');
  const checks=el('div','haChecks');function check(key){const l=el('label',''),i=el('input','');i.type='checkbox';i.checked=true;l.append(i,el('span','',t(key)));checks.append(l);return i;}
  const sound=check('Sound'),vibrate=check('Vibration'),result=message(api);
  const submit=button(t('Start timer'),()=>{const total=duration(units.map(x=>x.input.value)),w=integer(warning.input.value);if(!title.input.value.trim()||total===null||total<1n||total>31622400n||w===null||w*60n>=total){result.textContent=t('Invalid value');return;}const response=bridge('createTimer',title.input.value,Number(total*1000n),Number(w*60000n),sound.checked,vibrate.checked,t('Timer finished'),t('Timer warning'));if(response==='ok'){showList();msg.textContent=statusText(response);}else result.textContent=statusText(response);},'haPrimary');
  form.append(presets,title.l,grid,warning.l,checks,result,submit,button(t('Cancel'),showList,'haSecondary'));root.append(form);window.scrollTo(0,0);
 }
 showList();
}
function calculators(api){
 leave();const {page,el,button,bridge}=api;
 const root=el('div','haCalcList');page.append(root);
 function menu(){
  leave();root.replaceChildren();
  for(const key of ['Basic calculator','Speedups','Resources','Percentages','Server time']){const b=button(t(key),()=>open(key),'haCalcLink');b.dataset.calc=key;b.append(el('span','','›'));root.append(b);}
 }
 function open(key){
  root.replaceChildren();leave();const heading=el('div','haToolActions');heading.append(button(t('Back'),menu,'haSecondary'),el('strong','',t(key)));root.append(heading);
  const form=el('div','haToolForm'),result=el('div','haResult'),label=el('span','haSub',t('Result')),val=el('strong','','—'),sub=el('div','haSub'),msg=message(api);
  let output='';const copy=button(t('Copy result'),()=>{msg.textContent=statusText(bridge('copyCalculation',output));},'haPrimary');copy.disabled=true;
  result.append(label,val,sub,copy,msg);
  function set(value,detail='',raw=null){output=value===null?'':raw===null?String(value):raw;val.textContent=value===null?'—':String(value);sub.textContent=value===null?t('Invalid value'):detail;copy.disabled=value===null||!output;msg.textContent='';}
  const pair=(a,b)=>{const row=el('div','haNumberRow');row.append(a.l,b.l);return row;};
  let calc;
  if(key==='Basic calculator'||key==='Percentages'){
   const pct=key==='Percentages',a=field(api,pct?'Base value':'First number',''),b=field(api,pct?'Percentage':'Second number',''),op=choice(api,'Operation',pct?[['inc',t('Increase')],['dec',t('Decrease')],['part',t('Percent of value')]]:[['+','+'],['−','−'],['×','×'],['÷','÷']]);
   form.append(pair(a,b),op.l);calc=()=>{const n=pct?percentage(a.input.value,b.input.value,op.input.value):calculate(a.input.value,b.input.value,op.input.value);set(n===null?null:numFmt(n),'',n===null?null:String(n));};
  }else if(key==='Resources'||key==='Speedups'){
   const speed=key==='Speedups',rows=el('div','haToolForm'),values=[];const add=button(t('Add row'),()=>addRow(),'haSecondary','plus');
   function addRow(){
    if(values.length>=50){add.disabled=true;return;}
    const box=el('div','haRowBox'),qty=field(api,'Number of packs','1');
    const units=speed?['Days','Hours','Minutes','Seconds'].map(k=>field(api,k,k==='Minutes'?'5':'0')):[field(api,'Amount per pack','')];
    const row=el('div','haTimeFields');units.forEach(x=>row.append(x.l));row.append(qty.l);
    const value={box,units,qty};values.push(value);
    const remove=button(t('Remove row'),()=>{if(values.length===1)return;values.splice(values.indexOf(value),1);box.remove();add.disabled=false;calc();},'haSecondary');
    box.append(row,remove);rows.append(box);add.disabled=values.length>=50;
   }
   calc=()=>{let sum=0n;for(const x of values){const n=integer(x.qty.input.value),u=speed?duration(x.units.map(v=>v.input.value)):integer(x.units[0].input.value);if(n===null||u===null){set(null);return;}sum+=n*u;}if(speed){const mins=sum/60n,rem=sum%60n,detail=t('Total minutes')+': '+numFmt(mins)+(rem?' + '+rem+' '+t('Seconds'):'');set(formatDuration(sum),detail,formatDuration(sum)+' · '+detail);}else set(numFmt(sum),'',sum.toString());};
   addRow();form.append(rows,add);
  }else{
   const offset=field(api,'Server UTC offset',''),time=field(api,'Server date and time','','datetime-local');const note=el('p','haHint',t('Enter your game\'s server UTC offset.'));offset.input.placeholder='UTC +0 / +5.5';form.append(note,offset.l,time.l);
   const current=el('div','haSub');form.append(current);
   calc=()=>{const off=serverOffset(offset.input.value);if(off===null){set(null);current.textContent='';return;}
    const fmt=new Intl.DateTimeFormat(tag(),{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'});current.textContent=t('Current server time')+': '+fmt.format(Date.now()+off*60000);
    const when=serverToLocal(time.input.value,off);if(when===null){set(null);return;}
    const out=new Intl.DateTimeFormat(tag(),{dateStyle:'medium',timeStyle:'short'}).format(when);set(out,t('Local date and time'),out);
   };
  }
  form.append(button(t('Calculate'),calc,'haPrimary'),result);root.append(form);
 }
 menu();
}
return Object.freeze({timers,calculators,leave,number,integer,calculate,percentage,duration,formatDuration,serverOffset,serverToLocal});
})();