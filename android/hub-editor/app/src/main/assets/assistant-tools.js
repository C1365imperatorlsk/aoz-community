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

/* Decimal arithmetic with exact integer intermediates, no eval or floating-point rounding. */
function gcd(a,b){a=a<0n?-a:a;b=b<0n?-b:b;while(b){const m=a%b;a=b;b=m;}return a||1n;}
function ratio(n,d=1n){if(d===0n)throw Error('zero');if(d<0n){n=-n;d=-d;}const g=gcd(n,d);n/=g;d/=g;if(n.toString().length>200||d.toString().length>200)throw Error('range');return {n,d};}
function arithmetic(a,b,op){return op==='+'?ratio(a.n*b.d+b.n*a.d,a.d*b.d):op==='−'?ratio(a.n*b.d-b.n*a.d,a.d*b.d):op==='×'?ratio(a.n*b.n,a.d*b.d):ratio(a.n*b.d,a.d*b.n);}
function decimal(v){const bits=v.split('.');const raw=(bits[0]||'0')+(bits[1]||'');return ratio(BigInt(raw),10n**BigInt((bits[1]||'').length));}
function evaluateExpression(expr){
 if(typeof expr!=='string'||expr.length>120||!expr.trim())return null;
 const tokens=expr.match(/\d+(?:\.\d*)?|\.\d+|[+−×÷%]/g)||[];if(tokens.join('')!==expr)return null;let i=0;
 function value(){let sign=1n;if(tokens[i]==='−'||tokens[i]==='+'){if(tokens[i++]==='−')sign=-1n;}
 const tok=tokens[i++];if(!tok||!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(tok)||tok.replace('.','').length>80)throw Error('value');
 let a=decimal(tok);a=ratio(a.n*sign,a.d);let percent=false;if(tokens[i]==='%'){i++;percent=true;a=ratio(a.n,a.d*100n);}return {a,percent};}
 function product(){let x=value();while(tokens[i]==='×'||tokens[i]==='÷'){const op=tokens[i++],y=value();x={a:arithmetic(x.a,y.a,op),percent:false};}return x;}
 function sum(){let a=product().a;while(tokens[i]==='+'||tokens[i]==='−'){const op=tokens[i++],x=product();a=arithmetic(a,x.percent?arithmetic(a,x.a,'×'):x.a,op);}return a;}
 try{const a=sum();if(i!==tokens.length)return null;const sign=a.n<0n?'-':'',abs=a.n<0n?-a.n:a.n,scale=10n**12n;let rounded=(abs*scale*2n+a.d)/(2n*a.d);const whole=rounded/scale,frac=(rounded%scale).toString().padStart(12,'0').replace(/0+$/,'');if(whole.toString().length>80)return null;return (rounded===0n?'':sign)+whole.toString()+(frac?'.'+frac:'');}catch{return null;}
}
function keypad(api,root){
 const {el,button,bridge}=api,box=el('div','haKeyCalc');box.dir='ltr';box.id='haKeyCalc';
 const display=el('div','haCalcDisplay'),expression=el('div','haCalcExpression',''),result=el('div','haCalcValue','0');result.setAttribute('aria-live','polite');display.append(expression,result);
 const grid=el('div','haKeypad');let expr='',last='',completed=false,invalid=false;
 let history=[];try{const saved=JSON.parse(localStorage.getItem('assistantCalcHistory')||'[]');if(Array.isArray(saved))history=saved.filter(x=>x&&typeof x.expr==='string'&&typeof x.result==='string'&&x.expr.length<=120&&x.result.length<=100).slice(0,10);}catch{}
 const feedback=message(api),actions=el('div','haCalcActions');
 const copy=button(t('Copy result'),()=>{const v=completed&&!invalid?last:evaluateExpression(expr);if(v!==null&&v!=='')feedback.textContent=statusText(bridge('copyCalculation',v));},'haSecondary','copy');copy.id='haCalcCopy';copy.disabled=true;
 const hist=el('details','haCalcHistory');hist.dir=document.documentElement.dir;hist.append(el('summary','',t('Text history')));const historyRows=el('div','haCalcHistoryRows');hist.append(historyRows);
 function renderHistory(){historyRows.replaceChildren();for(const item of history){const b=button('',()=>{expr=item.result.replace('-','−');last=item.result;completed=true;invalid=false;render();hist.open=false;},'haCalcHistoryItem');b.append(el('span','',item.expr),el('strong','',item.result));historyRows.append(b);}if(!history.length)historyRows.append(el('div','haSub',t('Nothing here yet')));}
 function render(){
  const v=completed&&!invalid?last:evaluateExpression(expr);
  expression.textContent=expr||' ';result.textContent=invalid?t('Invalid value'):v===null?(expr||'0'):v.replace('-','−');
  result.classList.toggle('haCalcError',invalid);result.classList.toggle('haCalcLong',result.textContent.length>15);
  copy.disabled=invalid||v===null||v==='';feedback.textContent='';
 }
 function key(k){
  const op=/^[+−×÷]$/.test(k);
  if(k==='AC'){expr='';last='';completed=false;invalid=false;render();return;}
  if(k==='⌫'){if(completed&&!invalid)expr=last.replace('-','−');expr=expr.slice(0,-1);completed=false;invalid=false;render();return;}
  if(k==='='){const v=evaluateExpression(expr);if(v===null){invalid=true;completed=false;render();return;}if(!completed){history=[{expr,result:v},...history.filter(x=>x.expr!==expr||x.result!==v)].slice(0,10);try{localStorage.setItem('assistantCalcHistory',JSON.stringify(history));}catch{}renderHistory();}last=v;completed=true;invalid=false;render();return;}
  if(completed||invalid){if(completed&&!invalid&&(op||k==='%'||k==='±'))expr=last.replace('-','−');else expr='';completed=false;invalid=false;}
  if(expr.length>=120){render();return;}
  if(op){if(!expr){if(k==='−')expr=k;}else if(/[+−×÷]$/.test(expr)){if(expr==='−'){if(k!== '−')expr='';}else if(k==='−'&&/[×÷+]$/.test(expr))expr+=k;else expr=expr.replace(/[+−×÷]+$/,'')+k;}else expr+=k;}
  else if(k==='±'){const m=expr.match(/(?:\d+(?:\.\d*)?|\.\d+)%?$/);if(m){const at=m.index,pre=expr.slice(0,at);if(pre.endsWith('−')&&(pre.length===1||/[+−×÷]/.test(pre[pre.length-2])))expr=pre.slice(0,-1)+m[0];else expr=pre+'−'+m[0];}else if(!expr)expr='−';}
  else if(k==='%'){if(/\d$/.test(expr))expr+='%';}
  else if(k==='.'){const m=expr.match(/[\d.]+$/);if(expr.endsWith('%'))return;if(!m)expr+='0.';else if(!m[0].includes('.'))expr+='.';}
  else if(/^\d$/.test(k)){if(expr.endsWith('%'))return;const m=expr.match(/[\d.]+$/);if(!m||m[0].length<80){if(m&&m[0]==='0')expr=expr.slice(0,-1)+k;else expr+=k;}}
  render();
 }
 const keys=['AC','⌫','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','±','0','.','='];
 for(const k of keys){const b=button(k,()=>key(k),'haCalcKey');b.dataset.key=k;if(k==='=')b.classList.add('haEquals');else if(/[+−×÷%±]/.test(k))b.classList.add('haOperator');else if(k==='AC'||k==='⌫')b.classList.add('haUtility');if(k==='AC')b.setAttribute('aria-label',t('Clear'));if(k==='⌫')b.setAttribute('aria-label',t('Backspace'));if(k==='±')b.setAttribute('aria-label',t('Change sign'));grid.append(b);}
 box.tabIndex=0;box.addEventListener('keydown',e=>{if(e.altKey||e.ctrlKey||e.metaKey)return;const m={'Enter':'=','Escape':'AC','Backspace':'⌫','Delete':'AC','*':'×','/':'÷','-':'−',',':'.'};const k=m[e.key]||e.key;if(keys.includes(k)){e.preventDefault();key(k);}});
 actions.append(copy);box.append(display,grid,actions,feedback);root.append(box,hist);renderHistory();render();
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
  if(key==='Basic calculator'){keypad(api,root);return;}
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
return Object.freeze({timers,calculators,leave,number,integer,calculate,percentage,duration,formatDuration,serverOffset,serverToLocal,evaluateExpression});
})();