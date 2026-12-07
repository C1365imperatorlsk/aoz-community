(()=>{'use strict';
 let config=null,frame=0,last='',observer;
 const body=document.body,main=document.querySelector('main'),footer=document.getElementById('quick');
 function schedule(){if(frame)return;frame=requestAnimationFrame(update);}
 function editing(){const e=document.activeElement;if(!e)return false;return e.isContentEditable||e.tagName==='TEXTAREA'||(e.tagName==='INPUT'&&!['button','submit','checkbox','radio','range','color','file'].includes(e.type));}
 function update(){
   frame=0;const w=Math.max(1,innerWidth),cap=config?config.cap:Math.max(1,innerHeight);
   const mode=w<245||cap<260?'list':w<340||cap<390?'medium':'large';
   body.dataset.fitMode=mode;body.dataset.fitShort=String(cap<=325);body.dataset.fitKeypad=cap<=360?'compact':'normal';
   body.style.setProperty('--ha-limit',cap+'px');
   if(footer){const h=footer.hidden?0:Math.ceil(footer.getBoundingClientRect().height);body.style.setProperty('--ha-copy-height',h+'px');}
   const height=Math.max(1,Math.ceil(main.getBoundingClientRect().height));
   if(!config)return;
   const busy=editing(),key=[config.generation,w,height,busy].join(':');
   if(key===last)return;last=key;
   try{window.HubAndroid.reportContentSize(height,w,config.generation,busy);}catch{}
 }
 window.hubFitConfigure=(width,cap,generation)=>{
   if(!Number.isFinite(width)||!Number.isFinite(cap)||!Number.isSafeInteger(generation)||cap<1)return;
   config={width,cap,generation};last='';schedule();
 };
 window.addEventListener('resize',schedule,{passive:true});
 document.addEventListener('focusin',schedule);document.addEventListener('focusout',schedule);
 if(typeof ResizeObserver==='function'){observer=new ResizeObserver(schedule);observer.observe(main);if(footer)observer.observe(footer);}
 new MutationObserver(schedule).observe(body,{attributes:true,attributeFilter:['data-screen']});
 if(document.fonts?.ready)document.fonts.ready.then(schedule);
 schedule();
})();