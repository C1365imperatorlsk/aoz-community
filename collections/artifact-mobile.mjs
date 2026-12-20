// Keep navigation in the host. The standalone document uses its own viewport.
const frame=window.frameElement;
const scroller=frame?window.parent:window;
const root=document.documentElement;
export const offset=()=>scroller.scrollY;
export function scrollToY(y){
 frame?.aozArtifactReady?.();
 scroller.scrollTo({top:y,behavior:'instant'});
}
export function reveal(element){
 const top=element.getBoundingClientRect().top+(frame?.getBoundingClientRect().top||0);
 scrollToY(offset()+top-document.querySelector('.art-bar').offsetHeight-8);
}
export function mountBar(bar){
 if(!frame)return;
 frame.aozArtifactReady?.();
 // Host frames grow with the document. Only translate this frame's toolbar.
 const pin=()=>{
  if(!frame.isConnected||!frame.getClientRects().length)return;
  const y=Math.max(0,Math.min(-frame.getBoundingClientRect().top,frame.clientHeight-bar.offsetHeight));
  bar.style.transform=y?'translateY('+y+'px)':'';
 };
 scroller.addEventListener('scroll',pin,{passive:true});
 const observer=new ResizeObserver(pin);
 observer.observe(frame);
 window.addEventListener('pagehide',()=>{
  scroller.removeEventListener('scroll',pin);observer.disconnect();
 },{once:true});
 root.classList.add('embedded');
 pin();
}
export function exit(){
 if(frame?.aozArtifactBack)frame.aozArtifactBack();
 else if(frame){
  // The previous host has a Hub back button, but no per-frame callback.
  const fallback=scroller.document.querySelector('#hubHistoryBack:not([hidden])');
  if(fallback)fallback.click();else scroller.hubShow?.('tools');
 }
 else if(history.length>1)history.back();
 else location.assign('../');
}
export function normalize(text,lang){
 return text.normalize('NFKC').toLocaleLowerCase(lang).replaceAll('ё','е')
  .replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
}
export function matches(text,query){
 return query.split(' ').every(token=>text.includes(token));
}
export function rank(item){
 if(!item.image)return 3;
 if(item.imageStyle==='scene')return 2;
 return item.imageStyle==='icon'?1:0;
}
const paths={
 left:'M20 12H4m7-7-7 7 7 7',right:'m9 5 7 7-7 7',down:'m6 9 6 6 6-6',close:'M6 6l12 12M6 18 18 6',search:'M20.5 20.5 16 16M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
 filter:'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm8 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
 scout:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16.6 7.4l-3 6.2-6.2 3 3-6.2Z',
 gem:'M6 4h12l4 6-10 11L2 10ZM2 10h20M8 10l4-6 4 6-4 11Z',
 star:'M12 2l3.1 6.3 7 1-5 4.9 1.1 7-6.2-3.3-6.2 3.3 1.1-7-5-4.9 7-1Z',
};
export function icon(key){
 const ns='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');
 svg.setAttribute('aria-hidden','true');
 svg.setAttribute('class','art-symbol '+key);
 path.setAttribute('d',paths[key]);svg.append(path);return svg;
}
