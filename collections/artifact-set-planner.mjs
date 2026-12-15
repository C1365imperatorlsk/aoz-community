import {nextBonus} from './artifact-global.mjs?v=1';

// The lowest whole star count determines the next threshold.
export function renderPlanner(set,bonuses,{el,nf,t,copy,title,lookup,stars,starMark}){
 const panel=el('section',null,'set-planner');
 const status=el('strong',null,'set-next');
 status.setAttribute('role','status');
 panel.append(status,el('div',t.from+' · '+starMark,'set-now'));
 const outputs=[];
 function update(){
  const {next,missing,reached}=nextBonus(set,stars);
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
  row.append(name,controls,out);panel.append(row);
  buttons[0].disabled=stars[i]===0;buttons[1].disabled=stars[i]===Number(input.max);
 });
 update();
 return panel;
}
