// Small line pictograms for the catalog and picker.
const paths={
 570425398:'M3 12h4l2-6 3 12 3-10 2 4h4 M5 6a9 9 0 0 1 14 0 M5 18a9 9 0 0 0 14 0',
 570425399:'M4 7l14-5 M3 7h18v13H3z M6 11h7 M6 14h7 M6 17h7 M19 14a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 570425400:'M2 6h20v4a2 2 0 0 0 0 4v4H2v-4a2 2 0 0 0 0-4z M15 6v2m0 3v2m0 3v2 M6 12h5m-2-2v4',
 570425401:'M4 4h16l-1 4v8l1 4H4l1-4V8z M5 7h14M5 17h14M9 12h6m-3-2v4',
 570425402:'M6 3h12v3H6z M8 6v2l-2 2v10h12V10l-2-2V6 M6 14q3-3 6 0t6 0 M11 11l2-1m0 7h1',
 570425403:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 6l6 6-6 6-6-6z M10 12h4m-2-2v4',
 570425404:'M6 4l4-2 4 2v5l-4 3-4-3z M4 8l6 6 6-6 M10 12v9 M8 19h4 M18 3v4m-2-2h4',
 570425405:'M12 2l9 5v10l-9 5-9-5V7z M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M3 7l4 2m10 6 4 2M12 7V2m0 20v-5m-9 0 4-2m10-6 4-2',
 570425406:'M5 5h14v14H5z M9 9h6v6H9z M9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
 570425407:'M5 4l7-2 7 2-2 15-5 3-5-3z M6 8l6 4 6-4M7 14l5 3 5-3M12 6v2'
};
export function emblem(el,item,css){
 const tile=el('span',null,css);tile.ariaHidden='true';
 if(!Object.hasOwn(paths,item.id)){tile.textContent='◇';return tile}
 tile.classList.add('art-emblem');tile.dataset.quality=item.quality;
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');
 for(const [k,v] of Object.entries({fill:'none',stroke:'currentColor','stroke-width':1.45,'stroke-linecap':'round','stroke-linejoin':'round',d:paths[item.id]}))path.setAttribute(k,v);
 svg.append(path);tile.append(svg);return tile;
}
