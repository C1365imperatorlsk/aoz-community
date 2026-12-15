import {nextBonus} from './artifact-global.mjs?v=2';

// The lowest whole star count determines the next threshold.
export function renderPlanner(set,bonuses,{el,nf,t,copy,title,lookup,stars,starMark,artwork,ui,tiers}){
 const panel=el('section',null,'set-planner');
 const status=el('strong',null,'set-next');
 status.setAttribute('role','status');
 const active=el('div',null,'set-active');
 active.setAttribute('aria-live','polite');
 const now=el('div',t.from+' · ','set-now');
 const range=el('bdi',nf.format(0)+'–'+nf.format(set.stars.at(-1))+' '+starMark);
 range.dir='ltr';now.append(range);
 panel.append(active,status,now);
 const outputs=[];
 function update(){
  const {next,missing,reached}=nextBonus(set,stars);
  const current=tiers.find(([n])=>n===reached.at(-1));
  active.replaceChildren();
  if(current){
   active.append(el('strong',ui.active+' · '+nf.format(current[0])+' '+starMark));
   const values=new Map(current[1]);
   const effects=el('dl');
   for(const group of copy.groups){
    effects.append(el('dt',group.label),el('dd',(group.negative?'−':'+')+nf.format(values.get(group.ids[0])/10)+'%'));
   }
   active.append(effects);
  }
  status.textContent=next===null?copy.complete:copy.next+' · '+nf.format(next)+' '+starMark;
  outputs.forEach((out,i)=>{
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
  input.inputMode='numeric';input.value=stars[i];input.id='stars-'+id;
  const name=el('label',label);name.htmlFor=input.id;
  const buttons=[];
  function adjust(n){
   stars[i]=n;
   buttons[0].disabled=n===0;
   buttons[1].disabled=n===Number(input.max);
   update();
  }
  for(const step of [-1,1]){
   const sign=step<0?'−':'+',button=el('button',sign);
   button.type='button';button.setAttribute('aria-label',label+' '+sign+'1 '+starMark);
   button.onclick=()=>{input.value=stars[i]+step;adjust(input.valueAsNumber)};
   buttons.push(button);
  }
  input.onfocus=()=>input.select();
  input.oninput=()=>{
   if(input.value===''){adjust(0);return}
   if(!input.validity.valid){input.value=stars[i];return}
   adjust(input.valueAsNumber);
  };
  input.onblur=()=>{input.value=stars[i]};
  controls.append(buttons[0],input,buttons[1]);
  row.dataset.member=id;
  const item=lookup.get(id);
  if(item.image)row.append(artwork(item,'set'));
  else name.append(el('small',ui.unavailable,'art-missing'));
  row.append(name,controls,out);panel.append(row);
  buttons[0].disabled=stars[i]===0;buttons[1].disabled=stars[i]===Number(input.max);
 });
 update();
 return panel;
}
