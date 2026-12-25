import { allianceData } from './alliance-data.js';
import { allianceLocale, allianceLocales, allianceTitle } from './alliance-locales.js';
export { allianceTitle };

const coreKeys = ['hall','fort','flag','institute'];
const groupKeys = ['dominance','triangle','polar'];
const ranges = ['melee','mid','long'];
const material = {dominance:['bronze','silver','gold'], triangle:['bronze','silver','gold'], polar:['gold','diamond','master','royalty','glory']};
const englishStatues = {
  dominance:['Bronze Dominance Statue','Silver Dominance Statue','Golden Dominance Statue'],
  triangle:['Bronze Triangle Statue','Silver Triangle Statue','Gold Triangle Statue'],
  polar:['Golden Polar Statue','Diamond Polar Statue','Master Polar Statue','Royalty Polar Statue','Honor Polar Statue']
};
const unlocks = [['flag','fort'],['elite'],['doom'],['institute']];
const levelMax = allianceData.hallLevels.at(-1).level;
const url = (slug) => new URL('./icons/'+slug+'.webp', import.meta.url).href;
const plusInt = /^\d+$/;

export function allianceLevelRange(from, to) {
  if (![from,to].every(x=> Number.isInteger(x) && x>=1 && x<=levelMax) || from>to) throw new RangeError('Invalid hall level range');
  const steps = allianceData.hallLevels.slice(from,to);
  if (steps.some(r=>!Number.isInteger(r.points))) throw new Error('Missing upgrade costs');
  const a = allianceData.hallLevels[from-1], b = allianceData.hallLevels[to-1];
  return {from,to,points:steps.reduce((sum,r)=>sum+r.points,0),membersAtTarget:b.extraMembers,gainedMembers:b.extraMembers-a.extraMembers,steps,unlocks:steps.flatMap(r=>unlocks[r.unlock]??[])};
}
export function allianceStatueBonuses(group,i) {
  if (!groupKeys.includes(group) || !Number.isInteger(i) || i<0 || i>=allianceData.honor[group].length) throw new RangeError('Invalid statue');
  return allianceData.honor[group][i].bonuses.map((percent,j)=>({key:group==='polar'?['attack','defense','hp'][j]:ranges[j],percent}));
}

export function mount(root, options={}) {
  const doc=root.ownerDocument;
  const lang=allianceLocale(typeof options==='string'?options:(options.lang??doc.documentElement.lang));
  const t=allianceLocales[lang];
  const intlLang=lang==='zh'?'zh-Hant':lang;
  const f=new Intl.NumberFormat(intlLang);
  const percent=new Intl.NumberFormat(intlLang,{style:'percent',signDisplay:'always',maximumFractionDigits:1});
  const unit={minute:new Intl.NumberFormat(intlLang,{style:'unit',unit:'minute',unitDisplay:'short'}),day:new Intl.NumberFormat(intlLang,{style:'unit',unit:'day',unitDisplay:'long'}),hour:new Intl.NumberFormat(intlLang,{style:'unit',unit:'hour',unitDisplay:'short'})};
  const styleURL=new URL('./alliance.css?v=1',import.meta.url).href;
  if(!Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).some(el=>el.href===styleURL)) {
    const css=doc.createElement('link'); css.rel='stylesheet'; css.href=styleURL; doc.head.append(css);
  }
  const view = doc.createElement('section');
  view.className='aoz-alliance'; view.lang=lang; view.dir=lang==='ar'?'rtl':'ltr';
  root.replaceChildren(view);
  let page='hall', group='dominance', statue=0, from=1, to=4, openField='';
  const node = (tag,cls='',txt='')=> {
    const n=doc.createElement(tag); if(cls) n.className=cls;
    if(txt!=='' && txt!==null && txt!==undefined) n.textContent=txt; return n;
  };
  const btn=(label, active, fn, key='')=>{
    const b=node('button','aoz-alliance-button'); b.type='button';
    if(label) b.textContent=label;
    if(typeof active==='boolean') b.setAttribute('aria-pressed',active?'true':'false');
    if(key) b.dataset.focus=key;
    b.addEventListener('click',fn); return b;
  };
  const icon=(slug)=>{
    const im=node('img','aoz-alliance-icon'); im.src=url(slug); im.alt=''; im.decoding='async'; im.loading='lazy'; return im;
  };
  const change=(focus, fn)=>{fn(); draw(); if(focus) view.querySelector('[data-focus="'+focus+'"]')?.focus({preventScroll:true});};
  const textGroup=(dlist,label,value)=>{
    const cell=node('div','aoz-alliance-stat'); cell.append(node('dt','',label),node('dd','',value)); dlist.append(cell);
  };
  const sectionTop=(slug,title,sub='')=>{
    const top=node('div','aoz-alliance-section-top'); if(slug)top.append(icon(slug));
    const copy=node('div',''); copy.append(node('h2','',title)); if(sub) copy.append(node('p','',sub)); top.append(copy);return top;
  };
  const picker=(field)=>{
    const isFrom=field==='from', value=isFrom?from:to;
    const entry=node('div','aoz-alliance-picker');
    const idLabel=t[field];
    const control=btn('',null,event=>{
      change(openField===field?field:field+'-'+value,()=>{openField=openField===field?'':field;});
      if(openField===field){
        const replacement=view.querySelector('[data-focus="'+field+'"]');
        const panel=replacement?.nextElementSibling;
        doc.defaultView?.HubReveal?.opened(event,replacement,panel,reason=>{
          if(openField!==field||!panel.isConnected) return;
          openField='';
          panel.remove();
          replacement.setAttribute('aria-expanded','false');
          if(reason==='escape') replacement.focus({preventScroll:true});
        });
      }
    },field);
    control.classList.add('aoz-alliance-level-toggle');
    control.append(node('span','',idLabel),node('strong','',f.format(value)+' ▾'));
    control.setAttribute('aria-expanded',String(openField===field));
    entry.append(control);
    if(openField!==field) return entry;
    const grid=node('div','aoz-alliance-options'); grid.setAttribute('role','group'); grid.setAttribute('aria-label',idLabel);
    for(let i=isFrom?1:from;i<=levelMax;i++){
      const b=btn(f.format(i),i===value,()=>change(field,()=>{if(isFrom){from=i;if(to<from)to=from;}else to=i;openField='';}),field+'-'+i);
      b.setAttribute('aria-label',t.level+' '+f.format(i)); grid.append(b);
    }
    grid.addEventListener('keydown',(e)=>{if(e.key==='Escape'){e.preventDefault();change(field,()=>{openField='';});}});
    entry.append(grid); return entry;
  };
  const statsFor=(core)=> {
    const stats=node('dl','aoz-alliance-facts');
    textGroup(stats,t.durability,f.format(core.durability));
    if(core.territoryWidth) textGroup(stats,t.territory,[core.territoryWidth,core.territoryWidth].map(x=>f.format(x)).join(' × '));
    // Flag is excluded by the in-game text from the default cooldown.
    if(core.slug!=='flag') textGroup(stats,t.cooldown,unit.hour.format(core.rebuildSeconds/3600));
    return stats;
  };
  const coreView=()=>{
    const pane=node('article','aoz-alliance-panel');
    const core=allianceData.core[page];
    pane.classList.add('aoz-alliance-core','aoz-alliance-core-'+page);
    const top=sectionTop(page,t[page],page==='fort'?t.buildFort:page==='institute'?t.buildInstitute:'');
    top.classList.add('aoz-alliance-feature');
    pane.append(top);
    if(page!=='hall')pane.append(statsFor(core));
    if(page==='flag' && typeof HubUpdateCopy!=='undefined'){
      pane.append(node('p','aoz-alliance-note aoz-flag-rule',HubUpdateCopy.messages[lang].flagRule));
    }
    if(page!=='hall'){
      const req=node('dl','aoz-alliance-stats');
      textGroup(req,t.unlock,t.hall+' · '+t.level+' '+f.format(page==='institute'?4:1));
      pane.append(req,node('p','aoz-alliance-note',t.unavailable));
      return pane;
    }
    const calc=node('section','aoz-alliance-calculation');
    const fields=node('div','aoz-alliance-fields');fields.append(picker('from'),picker('to'));calc.append(fields);
    const result=allianceLevelRange(from,to);
    const stats=node('dl','aoz-alliance-stats aoz-alliance-summary'); stats.setAttribute('aria-live','polite');
    textGroup(stats,t.points,f.format(result.points));
    textGroup(stats,t.memberBonus,'+'+f.format(result.membersAtTarget));
    calc.append(stats);pane.append(calc);
    if(result.unlocks.length){
      const h=node('div','aoz-alliance-unlocks');
      const list=node('ul','');result.unlocks.forEach(u=>list.append(node('li','',t[u])));
      h.append(node('strong','',t.unlock),list);pane.append(h);
    }
    const detail=node('details','aoz-alliance-breakdown');detail.append(node('summary','',t.breakdown));
    const list=node('div','aoz-alliance-breakdown-rows');
    const header=node('div','aoz-alliance-row aoz-alliance-row-label');[t.level,t.points,t.memberBonus].forEach(k=>header.append(node('span','',k)));list.append(header);
    for(const r of allianceData.hallLevels){
      const row=node('div','aoz-alliance-row'); if(r.level>from&&r.level<=to)row.classList.add('aoz-alliance-in-range');
      row.append(node('span','',f.format(r.level)),node('span','',r.points===null?'—':f.format(r.points)),node('span','','+'+f.format(r.extraMembers)));
      list.append(row);
    }
    detail.append(list);pane.append(statsFor(core),detail,node('p','aoz-alliance-note',t.initialUnavailable));return pane;
  };
  const honorView=()=>{
    const pane=node('article','aoz-alliance-panel');
    const gControls=node('div','aoz-alliance-groups');
    gControls.setAttribute('role','group');gControls.setAttribute('aria-label',t.honor);
    for(const g of groupKeys) gControls.append(btn(t[g],g===group,()=>change(g,()=>{group=g;statue=0;}),g));
    pane.append(gControls);
    const cards=node('div','aoz-alliance-statues');
    const list=allianceData.honor[group];
    list.forEach((s,i)=>{
      const b=btn('',statue===i,()=>change(s.slug,()=>{statue=i;}),s.slug);
      b.classList.add('aoz-alliance-statue-button'); b.append(icon(s.slug),node('span','',t[material[group][i]]));cards.append(b);
    });pane.append(cards);
    const selected=list[statue], name=lang==='en'?englishStatues[group][statue]:t.statue+' · '+t[material[group][statue]];
    pane.append(sectionTop(selected.slug,name,t[group]));
    const stats=node('dl','aoz-alliance-stats');stats.setAttribute('aria-live','polite');
    if(selected.stars!==null) {
      const star=selected.stars.split('-').filter(x=>plusInt.test(x)).map(s=>f.format(Number(s))).join('–');
      textGroup(stats,t.stars,star);
    }
    textGroup(stats,t.cooldown,unit.minute.format(5));
    // Plural is handled by Intl, with label supplied by the selected event title.
    textGroup(stats,t.validity,unit.day.format(selected.days));
    pane.append(stats,node('h3','',t.bonus));
    const effects=node('dl','aoz-alliance-stats aoz-alliance-summary');
    for(const b of allianceStatueBonuses(group,statue)){
      const label=group==='polar'?t[b.key]:t[group==='triangle'?'attackVs':'damageVs'].replace('{0}',t[b.key]);
      textGroup(effects,label,percent.format(b.percent/100));
    }
    pane.append(effects);
    return pane;
  };
  const benefitsView=()=>{
    const pane=node('article','aoz-alliance-panel');
    pane.append(sectionTop(null,t.benefits,t.benefitsNote));
    const list=node('div','aoz-alliance-benefits');
    for (const building of allianceData.benefits){
      const card=node('section','aoz-alliance-benefit');
      const head=node('div','aoz-alliance-section-top');
      head.append(icon(building.slug),node('h3','',t[building.slug]));
      const stats=node('dl','aoz-alliance-stats aoz-alliance-summary');
      for(const [k,value] of building.effects)textGroup(stats,t[k],percent.format(value/100));
      card.append(head,stats);list.append(card);
    }
    pane.append(list);
    return pane;
  };
  const draw=()=>{
    const header=node('header','aoz-alliance-heading');
    header.append(node('h1','',t.title));
    const cards=node('div','aoz-alliance-cards');cards.setAttribute('role','group');cards.setAttribute('aria-label',t.title);
    for(const c of [...coreKeys,'honor','benefits']){
      const card=btn('',c===page,()=>change(c,()=>{page=c;openField='';}),c);
      card.append(icon(c==='honor'?'dominance-3':c==='benefits'?'factory':c),node('span','aoz-alliance-card-label',t[c])); cards.append(card);
    }
    view.replaceChildren(header,cards,page==='honor'?honorView():page==='benefits'?benefitsView():coreView());
  };
  draw();
  return () => { if(view.parentNode===root)view.remove(); };
}
