import {nextBonus} from './artifact-global.mjs?v=3070.1';

// The lowest whole star count determines the next threshold.
export function renderPlanner(set,bonuses,{el,nf,t,copy,title,lookup,stars,starMark,artwork,ui,itemNotes,mobile}){
 // A zero-star threshold requires every item to be owned. Empty is distinct from zero.
 const zeroTier=set.stars[0]===0;
 const empty=zeroTier?null:0;
 const panel=el('section',null,'set-planner');
 const status=el('strong',null,'set-next');
 status.setAttribute('role','status');
 const active=el('div',null,'set-active');
 active.setAttribute('aria-live','polite');
 const now=el('div',null,'set-now');
 const summary=el('div',null,'set-summary');
 summary.append(active,status,now);
 panel.append(summary);
 const outputs=[];
 function update(){
  const {next,missing,reached}=nextBonus(set,stars);
  const current=set.tiers.find(([n])=>n===reached.at(-1));
  active.replaceChildren();
  if(current){
   active.append(el('strong',ui.active+' · '+nf.format(current[0])+' '+starMark));
   const values=new Map(current[1]);
   const effects=el('dl');
   for(const group of set.groups){
    const value=values.get(group.ids[0]);
    const display=group.unit==='ratio'?nf.format(value/10)+'%':nf.format(value);
    effects.append(el('dt',group.label),el('dd',(group.negative?'−':'+')+display));
   }
   active.append(effects);
  }
  status.textContent=next===null?copy.complete:copy.next+' · '+nf.format(next)+' '+starMark;
  const locked=stars.filter(n=>n===null).length;
  const required=missing.reduce((n,value)=>n+value,0);
  now.hidden=next===null||!mobile;
  if(mobile)now.textContent=locked?t.unowned+' — '+nf.format(locked):
   t.missing+' '+nf.format(required)+' '+starMark+'. '+mobile.count+' — '+nf.format(missing.filter(Boolean).length);
  outputs.forEach((out,i)=>{
   if(stars[i]===null){
    out.textContent='—';
    out.classList.remove('reached');
    return;
   }
   out.textContent=missing[i]?'+'+nf.format(missing[i])+' '+starMark:'✓';
   out.classList.toggle('reached',!missing[i]);
  });
  for(const cell of bonuses.querySelectorAll('[data-stars]')){
   const count=Number(cell.dataset.stars);
   cell.classList.toggle('next',count===next);
   cell.classList.toggle('reached',reached.includes(count));
  }
 }
 set.items.forEach((id,i)=>{
  const label=title(lookup.get(id)),row=el('div',null,'set-member');
  const controls=el('div',null,'set-stars');
  const out=el('output');outputs.push(out);
  const input=el('input');
  input.type='number';input.min='0';input.max=String(set.stars.at(-1));input.step='1';
  input.inputMode='numeric';input.value=stars[i]??'';input.placeholder='—';input.id='stars-'+id;
  const name=el('label',label);name.htmlFor=input.id;
  const ownership=el('small',null,'art-missing');
  if(zeroTier)name.append(ownership);
  const buttons=[];
  function adjust(n){
   stars[i]=n;
   buttons[0].disabled=n===empty;
   ownership.textContent=n===null?t.unowned:'';
   buttons[1].disabled=n===Number(input.max);
   update();
  }
  for(const step of [-1,1]){
   const sign=step<0?'−':'+',button=el('button',sign);
   button.type='button';button.setAttribute('aria-label',label+' '+sign+'1 '+starMark);
   button.onclick=()=>{
    const n=(stars[i]??-1)+step;
    input.value=n<0?'':String(n);
    adjust(n<0?empty:n);
   };
   buttons.push(button);
  }
  input.onfocus=()=>input.select();
  input.oninput=()=>{
   if(input.value===''){adjust(empty);return}
   if(!input.validity.valid){input.value=stars[i]??'';return}
   adjust(input.valueAsNumber);
  };
  input.onblur=()=>{input.value=stars[i]??''};
  controls.append(buttons[0],input,buttons[1]);
  row.dataset.member=id;
  const item=lookup.get(id);
  if(zeroTier&&!item.image)row.classList.add('set-text-only');
  itemNotes(item,name,false);
  if(item.image)row.append(artwork(item,'set'));
  else name.append(el('small',ui.unavailable,'art-missing'));
  row.append(name,controls,out);panel.append(row);
  ownership.textContent=stars[i]===null?t.unowned:'';
  buttons[0].disabled=stars[i]===empty;buttons[1].disabled=stars[i]===Number(input.max);
 });
 update();
 return panel;
}
