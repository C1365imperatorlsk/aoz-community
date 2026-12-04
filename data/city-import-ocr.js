/* OCR stays inside a browser worker. Only public model files are downloaded. */
const CityImportOCR = (() => {
  'use strict';
  const script = document.currentScript;
  const bundled = script.hasAttribute('data-local-ocr');
  const vendor = new URL('../assets/city-import-ocr/', script.src).href;
  const cdn = 'https://cdn.jsdelivr.net/npm/';
  const tesseract = cdn + 'tesseract.js@6.0.1/dist/';
  const scriptIntegrity = 'sha384-r1ru3tcf6FhnCFR4B7pIFG+BhFF9LlFtz/P1y4pblWn3AGs9y3lBx5SKLNf4+rED';
  const limits = {files: 8, fileBytes: 12 * 1024 * 1024, batchBytes: 48 * 1024 * 1024, pixels: 10_000_000};
  function checkAbort(signal) {
    if (signal.aborted) throw new DOMException('Image recognition cancelled', 'AbortError');
  }
  let library;
  function loadLibrary() {
    if (!library) library = new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = (bundled ? vendor : tesseract) + 'tesseract.min.js';
      tag.integrity = scriptIntegrity;
      tag.crossOrigin = 'anonymous';
      const timer = setTimeout(() => {
        tag.remove();
        reject(new Error('ocr-load'));
      }, 15000);
      tag.onload = () => { clearTimeout(timer); resolve(window.Tesseract); };
      tag.onerror = () => { clearTimeout(timer); tag.remove(); reject(new Error('ocr-load')); };
      document.head.append(tag);
    }).catch(error => { library = null; throw error; });
    return library;
  }
  function dimensions(buffer) {
    const bytes = new Uint8Array(buffer), view = new DataView(buffer);
    if (bytes.length < 30) return null;
    const ascii = (offset, count) => String.fromCharCode(...bytes.subarray(offset, offset + count));
    if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a &&
        ascii(12, 4) === 'IHDR' && view.getUint32(8) === 13) {
      for (let i = 8; i + 8 <= bytes.length;) {
        const type = ascii(i + 4, 4);
        if (type === 'acTL') return null;
        if (type === 'IDAT') return [view.getUint32(16), view.getUint32(20), 'image/png'];
        i += view.getUint32(i) + 12;
      }
    }
    if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
      const type = ascii(12, 4), u24 = i => bytes[i] + 256 * bytes[i + 1] + 65536 * bytes[i + 2];
      if (type === 'VP8X' && !(bytes[20] & 2)) return [1 + u24(24), 1 + u24(27), 'image/webp'];
      if (type === 'VP8L' && bytes[20] === 0x2f) {
        const size = view.getUint32(21, true);
        return [(size & 0x3fff) + 1, ((size >>> 14) & 0x3fff) + 1, 'image/webp'];
      }
      if (type === 'VP8 ' && ascii(23, 3) === '\x9d\x01\x2a') return [view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff, 'image/webp'];
    }
    if (view.getUint16(0) === 0xffd8) {
      for (let offset = 2; offset + 9 < bytes.length && bytes[offset++] === 0xff;) {
        while (bytes[offset] === 0xff) offset++;
        const marker = bytes[offset++];
        if (marker === 0xda || marker === 0xd9 || offset + 8 > bytes.length) break;
        const length = view.getUint16(offset);
        if (length < 2 || offset + length > bytes.length) break;
        if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) && length >= 8) {
          return [view.getUint16(offset + 5), view.getUint16(offset + 3), 'image/jpeg'];
        }
        offset += length;
      }
    }
    return null;
  }
  async function decode(file, signal, identify = false) {
    if (!file.size || file.size > limits.fileBytes) throw new Error('ocr-image');
    const bytes = await file.arrayBuffer();
    checkAbort(signal);
    const size = dimensions(bytes);
    if (!size || Math.min(size[0], size[1]) < 80 || Math.max(size[0], size[1]) > 8500 || size[0] * size[1] > limits.pixels) throw new Error('ocr-image');
    let fingerprint;
    if (identify && globalThis.crypto?.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', bytes).catch(() => null);
      if (digest) fingerprint = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      checkAbort(signal);
    }
    const blob = new Blob([bytes], {type: size[2]});
    if (typeof createImageBitmap === 'function') {
      try { return {picture: await createImageBitmap(blob), fingerprint}; } catch {}
    }
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return {picture: image, fingerprint};
    } finally { URL.revokeObjectURL(url); }
  }
  // Pack small separated row regions into one OCR canvas, with white gutters.
  function focusBands(focus, height, pad = 18) {
    if (!Array.isArray(focus) || !focus.length || !Number.isFinite(height) || height < 1 ||
        focus.some(y => !Number.isFinite(y) || y < 0 || y > 1)) return null;
    const bands = [];
    for (const y of [...new Set(focus)].sort((a,b) => a-b)) {
      const top = Math.max(0, Math.floor((y - .045) * height));
      const bottom = Math.min(height, Math.ceil((y + .065) * height));
      const prev = bands.at(-1);
      if (prev && top <= prev.bottom + pad) prev.bottom = Math.max(prev.bottom, bottom);
      else bands.push({top,bottom});
    }
    let cursor = pad;
    for (const band of bands) { band.dest = cursor; cursor += band.bottom - band.top + 2 * pad; }
    const atlasHeight = cursor - pad;
    if (bands.length > 4 || atlasHeight >= (height + 2 * pad) * .70) return null;
    return {bands, atlasHeight};
  }
  function mapBandLine(line, frame) {
    const top = line.bbox.y0, bottom = line.bbox.y1;
    if (!Number.isFinite(top) || !Number.isFinite(bottom) || bottom <= top) return null;
    const band = frame.bands.find(b => top >= b.dest && bottom <= b.dest + b.bottom - b.top);
    return band ? top - band.dest + band.top + frame.pad : null;
  }
  function enhanceRows(ctx, width, from, count, pad, imageHeight, portrait, originalTop = 0) {
    const pixels = ctx.getImageData(pad, from, width, count);
    const data = pixels.data;
    const lum = index => (data[index] * 2 + data[index + 1] * 5 + data[index + 2]) / 8;
    for (let y = 0; y < count; y++) {
      const start = y * width;
      const samples = Array.from({length: 21}, (_, i) => lum((start + Math.round(width * (.12 + i * .037))) * 4)).sort((a, b) => a - b);
      const background = samples[10], lightText = background < 91;
      for (let x = 0; x < width; x++) {
        const index = (start + x) * 4;
        const value = lum(index);
        const green = data[index + 1] - Math.max(data[index], data[index + 2]);
        const difference = lightText ? value - background : Math.max(background - value, green * 2.2);
        const margin = portrait && (x < width * .048 || (x > width * .95 && y + originalTop < imageHeight * .12));
        const colour = margin || background < 16 ? 255 : 255 - Math.min(255, Math.max(0, (difference - 14) * 5.5));
        data[index] = data[index + 1] = data[index + 2] = colour;
      }
    }
    ctx.putImageData(pixels, pad, from);
  }
  function prepare(image, contrast, focus, bottomRetry = false, sparse = false) {
    const scale = Math.min(1.23, 850 / image.width, 2300 / image.height);
    const width = Math.round(image.width * scale), height = Math.round(image.height * scale), pad = 18;
    const canvas = document.createElement('canvas');
    const atlas = sparse && !bottomRetry ? focusBands(focus, height, pad) : null;
    canvas.width = width + 2 * pad; canvas.height = atlas ? atlas.atlasHeight : height + 2 * pad;
    const ctx = canvas.getContext('2d', {willReadFrequently: contrast});
    if (!ctx) throw new Error('ocr-image');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const portrait = image.height > image.width * 1.6;
    if (atlas) {
      for (const band of atlas.bands) {
        const count = band.bottom - band.top;
        ctx.drawImage(image, 0, band.top * image.height / height, image.width,
          count * image.height / height, pad, band.dest, width, count);
        if (contrast) enhanceRows(ctx, width, band.dest, count, pad, height, portrait, band.top);
      }
      return {canvas, pad, width, height, yOffset: 0, bands: atlas.bands};
    }
    ctx.drawImage(image, pad, pad, width, height);
    if (focus?.length && Math.max(...focus) - Math.min(...focus) < .15) {
      const top = Math.max(0, Math.floor((Math.min(...focus) - .045) * height));
      const bottom = Math.min(height, Math.ceil((Math.max(...focus) + .065) * height));
      // Contrast is row-local. Only process the visible crop plus a small guard
      // for canvas interpolation; retain the exact original scaling and offsets.
      if (contrast) {
        const from = Math.max(0, top - 2), to = Math.min(height, bottom + 2);
        if (to > from) enhanceRows(ctx, width, pad + from, to - from, pad, height, portrait, from);
      }
      const cropped = document.createElement('canvas');
      const zoom = bottomRetry ? 1.7 : 1;
      cropped.width = Math.round(canvas.width * zoom);
      cropped.height = Math.round((bottom - top + 2 * pad) * zoom);
      const preview = cropped.getContext('2d');
      preview.fillStyle = '#fff'; preview.fillRect(0, 0, cropped.width, cropped.height);
      preview.drawImage(canvas, 0, pad + top, canvas.width, bottom - top, 0, pad * zoom,
        canvas.width * zoom, (bottom - top) * zoom);
      canvas.width = canvas.height = 0;
      return {canvas: cropped, pad: pad * zoom, width: width * zoom,
        height: height * zoom, yOffset: top * zoom};
    }
    if (contrast) enhanceRows(ctx, width, pad, height, pad, height, portrait);
    return {canvas, pad, width, height, yOffset: 0};
  }
  const linesIn = data => (data.blocks || []).flatMap(block => block.paragraphs.flatMap(paragraph => paragraph.lines));
  const leftToRight = words => [...words].sort((a, b) => a.bbox.x0 - b.bbox.x0);
  function readRows(data, frame) {
    const {width, height, pad, yOffset} = frame;
    const rows = [];
    for (const line of linesIn(data)) {
      const {words} = line;
      if (!words.length) continue;
      const top = frame.bands ? mapBandLine(line, frame) : line.bbox.y0 + yOffset;
      if (top === null) continue;
      const header = top < pad + height * .091;
      const xRatio = word => (word.bbox.x0 - pad) / width;
      // OCR may include whitespace inside the first word of a numeric box.
      const numeric = word => /^[+＋\-−–(%٪\p{Nd}]/u.test(word.text.trimStart());
      // OCR order can follow RTL reading order. Use the edge of the row and keep numeric components together.
      const ordered = leftToRight(words);
      const right = ordered.findIndex(w => xRatio(w) >= .59 && numeric(w));
      const mirrored = right === -1 && xRatio(ordered[0]) < .43 && numeric(ordered[0]);
      let valueWords = [], valueBox;
      // A value on the left may have been decoded as letters. A gap and a right-hand Arabic label
      // identify the column without relying on the decoded characters in the value.
      const arabic = right === -1 && !header ? ordered.findIndex(w =>
        xRatio(w) >= .43 && /\p{Script=Arabic}/u.test(w.text) && /\p{L}/u.test(w.text)) : -1;
      if (arabic > 0 && xRatio(ordered[arabic - 1]) < .43) {
        const labelStart = ordered[arabic].bbox.x0;
        const left = ordered.slice(0, arabic);
        const valueRight = Math.max(...left.map(w => w.bbox.x1));
        if (labelStart - valueRight >= width * .06) {
          valueWords = left;
          valueBox = {x1: valueRight, labelStart, y0: line.bbox.y0, y1: line.bbox.y1};
        }
      }
      if (right !== -1) valueWords = ordered.slice(right);
      else if (!valueBox && mirrored) {
        const firstLabel = ordered.findIndex(w => xRatio(w) > .28 && /\p{L}/u.test(w.text));
        if (firstLabel > 0) valueWords = ordered.slice(0, firstLabel);
      }
      const value = valueWords.map(w => w.text).join(' ');
      const label = words.filter(w => !valueWords.includes(w)).map(w => w.text).join(' ');
      const numberWords = valueWords.filter(w => /\p{Nd}/u.test(w.text));
      const confidence = numberWords.length ? Math.min(...numberWords.map(w => w.confidence)) : line.confidence;
      rows.push({label, value, confidence, header, y: (top - pad) / height, valueBox});
    }
    return rows;
  }
  // Only pair an exact, unique label and complete number on an already
  // verified screen. A recovered reading never supplies corroborating evidence.
  function recoverSeparatedColumns(data, frame, result) {
    const {width,height,pad,yOffset} = frame;
    if (!result || CityImportDetails.profile(result.lang)?.videoRowRecovery !== 'separated-columns' ||
        frame.bands || yOffset || !result.title ||
        new Set(result.found.filter(r => r.score === 1 && CitySmartImport.completeEntry(r.entry)).map(r => r.stat.id)).size < 2)
      return result;
    const lines = linesIn(data).flatMap(line => {
      const box = line.bbox;
      if (!box || ![box.y0,box.y1,line.confidence].every(Number.isFinite) ||
          box.y0 < pad + height * .091 || box.y1 > pad + height ||
          box.y1 <= box.y0 || box.y1 - box.y0 > height * .05 || !line.words?.length ||
          !line.words.every(w => [w.bbox?.x0,w.bbox?.x1].every(Number.isFinite) && w.bbox.x1 > w.bbox.x0)) return [];
      const words = leftToRight(line.words);
      return [{left:Math.min(...words.map(w=>w.bbox.x0)),right:Math.max(...words.map(w=>w.bbox.x1)),
        top:box.y0,bottom:box.y1,raw:words.map(w=>w.text).join(' '),
        confidence:Math.min(line.confidence,...words.map(w=>Number.isFinite(w.confidence)?w.confidence:0))}];
    });
    const overlaps=(a,b)=>Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
    const aligned=(a,b)=>overlaps(a,b)>=.65*Math.max(a.bottom-a.top,b.bottom-b.top);
    const existing=new Set(result.found.filter(r=>r.entry).map(r=>r.stat.id));
    const candidates=[];
    for (const label of lines) {
      if(label.left<pad||label.right>pad+width*.58||label.confidence<65)continue;
      const key=CitySmartImport.normalized(label.raw);
      const stats=CityImportDetails.stats.filter(s=>CitySmartImport.normalized(s.labels[result.lang])===key);
      if(stats.length!==1||existing.has(stats[0].id))continue;
      const stat=stats[0];
      const nearby=lines.filter(other=>other!==label&&overlaps(label,other)>0);
      if(nearby.length!==1)continue;
      const number=nearby[0];
      if(number.left<pad+width*.59||number.right>pad+width+1||
         number.left-label.right<width*.06||number.confidence<65||!aligned(label,number)||
         lines.some(other=>other!==label&&other!==number&&overlaps(number,other)>0))continue;
      const parsed=CitySmartImport.readValue(number.raw,stat.unit,result.lang,true);
      if(!parsed||parsed.correction||!CitySmartImport.completeEntry(parsed.entry))continue;
      const y=(label.top-pad)/height;
      if(result.found.some(row=>row.entry&&Math.abs(row.y-y)<.014))continue;
      candidates.push({stat,raw:number.raw,entry:parsed.entry,score:1,y,
        confidence:Math.min(label.confidence,number.confidence),uncertain:true,numericRetry:true,videoEvidence:false});
    }
    const extra=candidates.filter(row=>candidates.filter(other=>other.stat.id===row.stat.id).length===1);
    if(!extra.length)return result;
    const replaced=new Set(extra.map(row=>row.stat.id));
    return {...result,found:[...result.found.filter(row=>row.entry||!replaced.has(row.stat.id)),...extra]};
  }
  // An exact visible label can survive a failed numeric read. Keep the
  // position for a bounded retry, never manufacture a value or evidence.
  function retainUnreadableVideoLabels(rows,result) {
    if(!result?.title||CityImportDetails.profile(result.lang)?.direction!=='ltr'||
      new Set(result.found.filter(row=>row.score===1&&CitySmartImport.completeEntry(row.entry)).map(row=>row.stat.id)).size<2)
      return result;
    const candidates=[];
    for(const row of rows){
      if(row.header||row.value!==''||!Number.isFinite(row.y)||row.y<.091||row.y>1||
        !Number.isFinite(row.confidence)||row.confidence<65)continue;
      const label=CitySmartImport.normalized(row.label);
      const matches=CityImportDetails.stats.filter(stat=>CitySmartImport.normalized(stat.labels[result.lang])===label);
      if(matches.length!==1||result.found.some(old=>old.stat.id===matches[0].id||Math.abs(old.y-row.y)<.014))continue;
      if(rows.some(other=>other!==row&&!other.header&&Math.abs(other.y-row.y)<.014))continue;
      candidates.push({stat:matches[0],raw:'',entry:null,score:1,y:row.y,confidence:row.confidence,
        uncertain:true,videoEvidence:false,labelOnlyRetry:true});
    }
    const extra=candidates.filter(row=>candidates.filter(other=>other.stat.id===row.stat.id).length===1);
    return extra.length?{...result,found:[...result.found,...extra]}:result;
  }
  // Isolate neutral light labels while preserving the original coordinate system.
  // A recovery pass is not evidence for automatic confirmation of a value.
  function mirroredLabelCanvas(frame) {
    const canvas = document.createElement('canvas');
    canvas.width = frame.canvas.width; canvas.height = frame.canvas.height;
    try {
      const ctx = canvas.getContext('2d', {willReadFrequently:true});
      if (!ctx) throw Error('ocr-image');
      ctx.drawImage(frame.canvas,0,0);
      const pixels = ctx.getImageData(0,0,canvas.width,canvas.height), data=pixels.data;
      const {width,height,pad}=frame;
      const start=Math.floor(pad+width*.28), end=Math.min(canvas.width,Math.ceil(pad+width));
      let ink=0;
      for(let y=Math.ceil(pad+height*.091);y<Math.min(canvas.height,Math.floor(pad+height));y++){
        const samples=[];
        for(let j=0;j<21;j++){
          const x=Math.min(end-1,start+Math.floor((end-start-1)*j/20)),i=(y*canvas.width+x)*4;
          samples.push(Math.min(data[i],data[i+1],data[i+2]));
        }
        samples.sort((a,b)=>a-b);
        const background=samples[10];
        for(let x=0;x<canvas.width;x++){
          const i=(y*canvas.width+x)*4,low=Math.min(data[i],data[i+1],data[i+2]),high=Math.max(data[i],data[i+1],data[i+2]);
          const contrast=x>=start&&x<end&&low>=145&&high-low<=45?Math.max(0,low-background-12):0;
          const v=255-Math.min(255,contrast*7);
          if(v<160)ink++;
          data[i]=data[i+1]=data[i+2]=v;data[i+3]=255;
        }
      }
      if(ink<60)throw Error('ocr-label-mask');
      ctx.putImageData(pixels,0,0);
      return canvas;
    } catch {canvas.width=canvas.height=0;return null;}
  }
  function mirroredLabelRows(data,frame) {
    const {pad,width,height}=frame;
    const result=[];
    for(const line of linesIn(data)){
      const box=line.bbox;
      if(!box||![box.y0,box.y1].every(Number.isFinite)||box.y1<=box.y0||
        box.y0<0||box.y1>frame.canvas.height||!line.words?.length)continue;
      const header=box.y0<pad+height*.091;
      const label=line.words.map(w=>w.text).join(' ');
      if(header){result.push({label,value:'',header:true,confidence:line.confidence});continue;}
      if(!Number.isFinite(line.confidence)||line.confidence<55||
        box.y1>pad+height||box.y1-box.y0>height*.045)continue;
      if(!line.words.every(w=>Number.isFinite(w.bbox?.x0)&&Number.isFinite(w.bbox?.x1)&&w.bbox.x1>w.bbox.x0))continue;
      const left=Math.min(...line.words.map(w=>w.bbox.x0)),right=Math.max(...line.words.map(w=>w.bbox.x1));
      if(left<pad+width*.28||right<pad+width*.59||right>pad+width+1)continue;
      const limit=Math.min(pad+width*.43,left-width*.06);
      if(limit<=pad+width*.09)continue;
      result.push({label,value:'?',header:false,confidence:line.confidence,y:(box.y0-pad)/height,
        valueBox:{x1:limit,labelStart:left,y0:box.y0,y1:box.y1}});
    }
    return result.filter(row=>row.header||!result.some(other=>other!==row&&!other.header&&
      Math.min(row.valueBox.y1,other.valueBox.y1)>Math.max(row.valueBox.y0,other.valueBox.y0)));
  }
  function mergeMirroredRecovery(original,recovered) {
    if(!recovered)return original;
    const extra=recovered.found.filter(row=>row.score===1).map(row=>({...row,uncertain:true,numericRetry:true}));
    if(!original)return {...recovered,found:extra};
    if(original.lang!==recovered.lang||original.screen!==recovered.screen)return original;
    const existing=new Set(original.found.filter(row=>row.entry).map(row=>row.stat.id));
    const added=extra.filter(row=>!existing.has(row.stat.id)&&
      (row.entry||!original.found.some(old=>old.stat.id===row.stat.id)));
    const replaced=new Set(added.filter(row=>row.entry).map(row=>row.stat.id));
    return {...original,mirroredRatioCandidates:[...(original.mirroredRatioCandidates||[]),...(recovered.mirroredRatioCandidates||[])],
      found:[...original.found.filter(row=>row.entry||!replaced.has(row.stat.id)),...added]};
  }
  // A masked ratio read alone cannot populate the result. Multiple distinct
  // frames must agree, with no competing complete read. All remain unchecked.
  function mirroredRatioCandidate(row,line) {
    if(row.stat.unit!=='ratio'||row.score!==1||row.entry||!line||
      !Number.isFinite(line.confidence)||line.confidence<35)return null;
    const raw=leftToRight(line.words).map(word=>word.text).join(' ').trim();
    if(!/^[+＋\-−–]|[+＋\-−–]$/u.test(raw))return null;
    const parsed=CitySmartImport.readValue(raw,'ratio','ar',true);
    if(!parsed||!CitySmartImport.completeEntry(parsed.entry))return null;
    return {...row,raw,entry:parsed.entry,confidence:line.confidence,uncertain:true,numericRetry:true,videoEvidence:false};
  }
  function recoverMirroredRatioConsensus(observations) {
    const existing=new Set(),candidates=new Map();
    for(const observation of observations){
      if(observation?.lang!=='ar')continue;
      for(const row of observation.found)if(row.entry)existing.add(row.stat.id);
      for(const row of observation.mirroredRatioCandidates||[]){
        if(!observation.frameFingerprint||row.score!==1||row.stat.unit!=='ratio'||
          !CitySmartImport.completeEntry(row.entry)||!Number.isFinite(row.confidence)||row.confidence<35)continue;
        if(!candidates.has(row.stat.id))candidates.set(row.stat.id,[]);
        candidates.get(row.stat.id).push({observation,row});
      }
    }
    for(const [id,items] of candidates){
      if(existing.has(id))continue;
      const first=items[0].row.entry;
      if(items.some(item=>!CitySmartImport.sameValue(item.row.entry,first)))continue;
      const strong=items.filter(item=>item.row.confidence>=65);
      if(new Set(strong.map(item=>item.observation.frameFingerprint)).size<2)continue;
      const best=strong.reduce((a,b)=>b.row.confidence>a.row.confidence?b:a);
      best.observation.found.push({...best.row,uncertain:true,numericRetry:true,videoEvidence:false});
    }
  }
  // A bounded single-line recovery is available only for verified mirrored
  // video rows. Multiple renderings of one frame are correlated evidence.
  function mirroredLineBounds(frame,row,anchors) {
    const b=row.valueBox;
    if(row.score!==1||row.entry||row.bottomRetry||!b||frame.bands||frame.yOffset||
       ![b.x1,b.labelStart,b.y0,b.y1,row.y].every(Number.isFinite)||
       Math.abs(row.y-(b.y0-frame.pad)/frame.height)>.002||
       b.y0<frame.pad+frame.height*.091||b.y1>frame.pad+frame.height||b.y1<=b.y0)return null;
    const others=anchors.filter(a=>a!==row&&a.valueBox&&[a.valueBox.y0,a.valueBox.y1].every(Number.isFinite));
    if(others.some(a=>a.valueBox.y0<b.y1&&a.valueBox.y1>b.y0))return null;
    const gap=Math.min(6,Math.ceil(frame.height*.003));
    const top=Math.ceil(Math.max(frame.pad,b.y0-gap,...others.filter(a=>a.valueBox.y1<=b.y0).map(a=>a.valueBox.y1+1)));
    const bottom=Math.floor(Math.min(frame.pad+frame.height,b.y1+gap,...others.filter(a=>a.valueBox.y0>=b.y1).map(a=>a.valueBox.y0-1)));
    const left=Math.floor(frame.pad+frame.width*.025),right=Math.floor(Math.min(frame.pad+frame.width*.43,b.labelStart-frame.width*.06));
    return bottom-top>=8&&bottom-top<=frame.height*.055&&right-left>=20?{left,top,right,bottom}:null;
  }
  function mirroredLineCanvas(frame,bounds,variant) {
    const {left,top,right,bottom}=bounds,scale=2,pad=16;
    const canvas=document.createElement('canvas');
    canvas.width=(right-left)*scale+2*pad;canvas.height=(bottom-top)*scale+2*pad;
    try{
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(frame.canvas,left,top,right-left,bottom-top,pad,pad,(right-left)*scale,(bottom-top)*scale);
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),d=pixels.data;
      let ink=0;
      for(let y=pad;y<canvas.height-pad;y++){
        const samples=[];
        for(let x=pad;x<canvas.width-pad;x+=4){const i=(y*canvas.width+x)*4;samples.push((d[i]+d[i+1]+d[i+2])/3);}
        samples.sort((a,b)=>a-b);const bg=samples[Math.floor(samples.length*.65)];
        for(let x=pad;x<canvas.width-pad;x++){
          const i=(y*canvas.width+x)*4,gray=(d[i]+d[i+1]+d[i+2])/3,green=d[i+1]-Math.max(d[i],d[i+2]);
          const strength=Math.max(0,(bg-gray-(variant?10:15))*(variant?5:7),(green-(variant?10:18))*(variant?3.2:4));
          const v=255-Math.min(255,strength);if(v<160)ink++;d[i]=d[i+1]=d[i+2]=v;
        }
      }
      if(ink<20)throw Error('ocr-line-mask');
      ctx.putImageData(pixels,0,0);return canvas;
    }catch{canvas.width=canvas.height=0;return null;}
  }
  function mirroredLineCandidate(row,line) {
    if(row.score!==1||row.entry||!['split','hourly','ratio','percent','integer'].includes(row.stat.unit)||
       !line||!Number.isFinite(line.confidence)||line.confidence<35||!line.words?.length)return null;
    const raw=leftToRight(line.words).map(w=>w.text).join(' ').trim();
    if(!/[+＋−–-]/u.test(raw))return null;
    const parsed=CitySmartImport.readValue(raw,row.stat.unit,'ar',true);
    return parsed&&CitySmartImport.completeEntry(parsed.entry)?{...row,raw,entry:parsed.entry,confidence:line.confidence,uncertain:true,numericRetry:true,videoEvidence:false}:null;
  }
  function mirroredLineConsensus(samples) {
    const all=samples.flatMap(sample=>sample.readings.filter(Boolean).map(row=>({row,frame:sample.frame})));
    if(!all.length||all.some(x=>!CitySmartImport.sameValue(x.row.entry,all[0].row.entry)))return null;
    const strong=samples.find(sample=>sample.frame&&sample.readings.length===2&&sample.readings.every(r=>r&&r.confidence>=65));
    if(!strong||!all.some(x=>x.frame&&x.frame!==strong.frame&&x.row.confidence>=35))return null;
    return {...strong.readings[0],uncertain:true,numericRetry:true,videoEvidence:false};
  }
  // A second rendering can corroborate a low-confidence original numeric read.
  // This is not independent evidence and never permits automatic confirmation.
  function mirroredNumericAgreement(row, original, enhanced) {
    if (!['percent','integer'].includes(row.stat.unit) || row.score !== 1 || row.entry ||
      !original || !enhanced || !Number.isFinite(original.confidence) || !Number.isFinite(enhanced.confidence) ||
      original.confidence < 35 || original.confidence >= 65 || enhanced.confidence < 65) return null;
    const raw = leftToRight(original.words).map(word=>word.text).join(' ');
    const other = leftToRight(enhanced.words).map(word=>word.text).join(' ');
    const a=CitySmartImport.readValue(raw,row.stat.unit,'ar',true), b=CitySmartImport.readValue(other,row.stat.unit,'ar',true);
    if(!a||!b||!CitySmartImport.completeEntry(a.entry)||!CitySmartImport.sameValue(a.entry,b.entry))return null;
    return {...row,raw,entry:a.entry,confidence:original.confidence,numericRetry:true,uncertain:true};
  }
  function mirroredGreenMask(canvas) {
    const context=canvas.getContext('2d',{willReadFrequently:true});
    if(!context)return false;
    const pixels=context.getImageData(0,0,canvas.width,canvas.height),d=pixels.data;
    let ink=0;
    for(let i=0;i<d.length;i+=4){
      const delta=d[i+1]-Math.max(d[i],d[i+2]);
      const v=255-Math.min(255,Math.max(0,(delta-12)*2.4));
      if(v<160)ink++;
      d[i]=d[i+1]=d[i+2]=v;
    }
    if(ink<60)return false;
    context.putImageData(pixels,0,0);return true;
  }
  // An explicit sign read from a separate crop can resolve a signless value,
  // but never replace a different magnitude or an already explicit signed value.
  function signedPercentRecovery(row, raw, confidence, lang) {
    if (row.stat.unit !== 'percent' || row.score !== 1 || !row.uncertain ||
        !Number.isFinite(confidence) || confidence < 20 || typeof raw !== 'string' ||
        !/^[+−-]\s*\d+(?:[.,]\d+)?\s*%$/.test(raw.trim())) return null;
    const parsed = CitySmartImport.readValue(raw.trim(), 'percent', lang);
    if (!parsed) return null;
    if (row.entry && (/^[+−-]/.test(row.raw.trim()) ||
        row.entry.value.replace(/^-/,'') !== parsed.entry.value.replace(/^-/,'') )) return null;
    return {...row, originalRaw: row.raw, raw: raw.trim(), entry: parsed.entry,
      confidence, uncertain: true, numericRetry: true};
  }
  function percentCrop(image, y, nextY, {video=false,prevY=0,unmasked=false}={}) {
    const x = Math.floor(image.width * (video?.59:.63));
    const top = Math.max(0, Math.floor(image.height * (video?Math.max(y-.009,prevY+.025):y-.005)));
    const end = Math.min(1, y + (video?.026:.022), nextY - .004), bottom = Math.ceil(image.height * end);
    if (bottom <= top || image.width <= x || end - y < .012) return null;
    const crop = document.createElement('canvas'), scale = Math.min(3, 1300 / (image.width - x)), pad = 18;
    crop.width = Math.round((image.width - x) * scale) + 2 * pad;
    crop.height = Math.round((bottom - top) * scale) + 2 * pad;
    const ctx = crop.getContext('2d', {willReadFrequently: true});
    if (!ctx) { crop.width = crop.height = 0; return null; }
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, crop.width, crop.height);
    ctx.drawImage(image, x, top, image.width-x, bottom-top, pad, pad, crop.width-2*pad, crop.height-2*pad);
    // The unmasked video variant retains thin punctuation and sign strokes.
    if(video&&unmasked)return crop;
    // Isolate the green numeric text; other colour schemes keep the original reading.
    const pixels = ctx.getImageData(0,0,crop.width,crop.height), d = pixels.data;
    let ink = 0;
    for (let k=0;k<d.length;k+=4) {
      const value = Math.max(0,255-Math.max(0,d[k+1]-Math.max(d[k],d[k+2])-7)*12);
      if (value < 160) ink++;
      d[k]=d[k+1]=d[k+2]=value;
    }
    if (ink < 15) { crop.width=crop.height=0; return null; }
    ctx.putImageData(pixels,0,0);
    return crop;
  }
  // Work only on exact labels with missing ratios or missing/signless percent values.
  // Do not spend the optional budget on a value already corroborated by a
  // strong original or on a missing value that has a complete alternative.
  function videoNumericTargets(observations) {
    const all=observations.flatMap((observation,index)=>
      CityImportDetails.profile(observation?.lang)?.direction==='ltr'?
        observation.found.map(row=>({observation,index,row})):[]);
    const candidates=all.filter(({row})=>{
      if(!['percent','ratio'].includes(row.stat.unit)||(row.stat.unit==='ratio'&&row.entry)||row.score!==1||!row.uncertain||row.numericRetry||
        row.bottomRetry||!Number.isFinite(row.y)||row.y<=.091||row.y>=.97||
        typeof row.raw!=='string'||(row.entry&&/^[+＋−–-]/u.test(row.raw.trim())))return false;
      const others=all.filter(other=>other.row.stat.id===row.stat.id);
      if(others.some(other=>other.row.videoEvidence===true&&CitySmartImport.completeEntry(other.row.entry)))return false;
      if(!row.entry&&others.some(other=>CitySmartImport.completeEntry(other.row.entry)))return false;
      return true;
    });
    return candidates.sort((a,b)=>Number(Boolean(a.row.entry))-Number(Boolean(b.row.entry))||
      Number(b.row.confidence||0)-Number(a.row.confidence||0)||a.index-b.index);
  }
  function videoRatioRecovery(row,raw,confidence,lang) {
    if(row.stat.unit!=='ratio'||row.entry||row.score!==1||!row.uncertain||
      typeof raw!=='string'||!Number.isFinite(confidence)||confidence<65||
      !/^[+−-]\s*\d+(?:[.,]\d+)?\s*\(\s*\d+(?:[.,]\d+)?\s*%\s*\)$/u.test(raw.trim()))return null;
    const parsed=CitySmartImport.readValue(raw.trim(),'ratio',lang);
    if(!parsed||!CitySmartImport.completeEntry(parsed.entry))return null;
    return {...row,originalRaw:row.raw,raw:raw.trim(),entry:parsed.entry,
      confidence,uncertain:true,numericRetry:true,videoEvidence:false};
  }
  // Re-read one complete row with its language model. The signed suffix
  // must belong to the exact same public dictionary label.
  function videoFullRowRecovery(row,text,confidence,lang){
    if(typeof text!=='string'||!Number.isFinite(confidence)||confidence<85)return null;
    const line=text.trim();
    if(!line||/[\r\n]/.test(line))return null;
    const suffix=row.stat.unit==='ratio'
      ? /([+−-]\s*\d+(?:[.,]\d+)?\s*\(\s*\d+(?:[.,]\d+)?\s*%\s*\))$/u
      : /([+−-]\s*\d+(?:[.,]\d+)?\s*%)$/u;
    const match=line.match(suffix);
    if(!match)return null;
    const key=CitySmartImport.normalized(line.slice(0,match.index));
    const exact=CityImportDetails.stats.filter(stat=>[stat.labels[lang],...(CityImportDetails.aliases[stat.id]?.[lang]||[])]
      .some(label=>typeof label==='string'&&CitySmartImport.normalized(label)===key));
    if(exact.length!==1||exact[0].id!==row.stat.id)return null;
    const recovered=row.stat.unit==='ratio'?videoRatioRecovery(row,match[1],confidence,lang):
      signedPercentRecovery(row,match[1],confidence,lang);
    return recovered?{...recovered,videoEvidence:false,fullRowRetry:true}:null;
  }
  function videoFullRowBounds(y,prevY,nextY){
    if(![y,prevY,nextY].every(Number.isFinite)||y<=.091||y>=.97||prevY>=y||nextY<=y)return null;
    const top=Math.max(.091,y-.018,(prevY+y)/2+.006);
    const bottom=Math.min(1,y+.036,(y+nextY)/2+.006);
    return bottom-top>=.025&&top<=y&&bottom>=y+.015?{top,bottom}:null;
  }
  function videoFullRowCrop(image,y,prevY,nextY){
    const bounds=videoFullRowBounds(y,prevY,nextY);
    if(!bounds)return null;
    const x=Math.floor(image.width*.014),width=image.width-2*x;
    const top=Math.floor(bounds.top*image.height),height=Math.ceil(bounds.bottom*image.height)-top;
    if(width<1||height<1)return null;
    const crop=document.createElement('canvas'),scale=Math.min(3,2400/width),pad=18;
    crop.width=Math.round(width*scale)+2*pad;crop.height=Math.round(height*scale)+2*pad;
    const ctx=crop.getContext('2d');
    if(!ctx){crop.width=crop.height=0;return null;}
    ctx.fillStyle='#fff';ctx.fillRect(0,0,crop.width,crop.height);
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,x,top,width,height,pad,pad,crop.width-2*pad,crop.height-2*pad);
    return crop;
  }
  // A gap is only a location hint, not proof of the missing characteristic.
  // Both neighboring dictionary entries must be present on the same screen.
  function binaryVideoTargets(observations){
    const combined=CitySmartImport.combineVideo(observations);
    const found=new Set(combined.filter(r=>!r.incomplete).map(r=>r.stat.id));
    const conflicts=new Map(combined.filter(r=>r.conflict&&!r.corroboratedFrames&&r.stat.unit==='percent')
      .map(r=>[r.stat.id,r.readings.filter(v=>CitySmartImport.completeEntry(v.entry)).map(v=>v.entry)]));
    const dictionary=CityImportDetails.stats;
    const targets=[];
    observations.forEach((observation,index)=>{
      if(!observation||CityImportDetails.profile(observation.lang)?.direction!=='ltr')return;
      const exact=observation.found.filter(row=>row.score===1&&Number.isFinite(row.y)&&row.y>.091&&row.y<.97);
      if(CityImportDetails.profile(observation.lang)?.videoRowRecovery==='separated-columns'&&observation.title){
        for(let j=1;j<dictionary.length-1;j++){
          const stat=dictionary[j];
          if(stat.unit!=='percent'||found.has(stat.id))continue;
          const before=exact.filter(row=>row.stat.id===dictionary[j-1].id&&CitySmartImport.completeEntry(row.entry));
          const after=exact.filter(row=>row.stat.id===dictionary[j+1].id&&CitySmartImport.completeEntry(row.entry));
          if(before.length!==1||after.length!==1)continue;
          const prevY=before[0].y,nextY=after[0].y,gap=nextY-prevY,y=(prevY+nextY)/2;
          if(gap<.075||gap>.19||observation.found.some(row=>Math.abs(row.y-y)<.024))continue;
          targets.push({observation,index,stat,y,prevY,nextY,gap:true});
        }
      }
      for(const row of exact){
        if(!conflicts.has(row.stat.id)||row.numericRetry||row.bottomRetry)continue;
        const prevY=Math.max(0,...exact.filter(other=>other.y<row.y-.008).map(other=>other.y));
        const nextY=Math.min(1,...exact.filter(other=>other.y>row.y+.008).map(other=>other.y));
        targets.push({observation,index,stat:row.stat,y:row.y,prevY,nextY,
          alternatives:conflicts.get(row.stat.id),confidence:row.confidence||0});
      }
    });
    return targets.sort((a,b)=>Number(Boolean(b.gap))-Number(Boolean(a.gap))||
      (b.confidence||0)-(a.confidence||0)||a.index-b.index);
  }
  function binaryPercentConsensus(reads,stat,lang,alternatives){
    if(stat.unit!=='percent'||reads.length!==2)return null;
    const parsed=reads.map(({text,confidence})=>{
      if(typeof text!=='string'||!Number.isFinite(confidence)||confidence<75||
        !/^[+−-]\s*\d+(?:[.,]\d+)?\s*%$/u.test(text.trim()))return null;
      const result=CitySmartImport.readValue(text.trim(),'percent',lang);
      return result&&!result.correction&&CitySmartImport.completeEntry(result.entry)?result.entry:null;
    });
    if(!parsed[0]||!parsed[1]||!CitySmartImport.sameValue(parsed[0],parsed[1])||
      (alternatives&&!alternatives.some(entry=>CitySmartImport.sameValue(entry,parsed[0]))))return null;
    return parsed[0];
  }
  function binaryVideoCrop(image,target,region,threshold){
    const {y,prevY,nextY}=target;
    const top=Math.max(.091,y-.012,(prevY+y)/2+.003);
    const bottom=Math.min(1,y+.029,(y+nextY)/2+.005);
    if(bottom-top<.025||top>y||bottom<y+.014)return null;
    const x=Math.floor(image.width*(region==='label'?.014:.597));
    const end=Math.ceil(image.width*(region==='label'?.583:.986));
    const width=end-x,height=Math.ceil(bottom*image.height)-Math.floor(top*image.height);
    if(width<1||height<1)return null;
    const scale=Math.min(3,1500/width),pad=18,crop=document.createElement('canvas');
    crop.width=Math.round(width*scale)+2*pad;crop.height=Math.round(height*scale)+2*pad;
    const ctx=crop.getContext('2d',{willReadFrequently:region!=='label'});
    if(!ctx){crop.width=crop.height=0;return null;}
    ctx.fillStyle='#fff';ctx.fillRect(0,0,crop.width,crop.height);
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,x,Math.floor(top*image.height),width,height,pad,pad,crop.width-2*pad,crop.height-2*pad);
    if(region!=='label'){
      const pixels=ctx.getImageData(0,0,crop.width,crop.height),d=pixels.data;
      let ink=0;
      for(let k=0;k<d.length;k+=4){
        const value=(.299*d[k]+.587*d[k+1]+.114*d[k+2])<threshold?0:255;
        if(!value)ink++;
        d[k]=d[k+1]=d[k+2]=value;d[k+3]=255;
      }
      if(ink<15||ink>crop.width*crop.height*.4){crop.width=crop.height=0;return null;}
      ctx.putImageData(pixels,0,0);
    }
    return crop;
  }
  function limited(start, signal, waitMs = 30000) {
    checkAbort(signal);
    return new Promise((resolve, reject) => {
      const abort = () => finish(reject, signal.reason);
      const timer = setTimeout(() => finish(reject, new Error('ocr-timeout')), waitMs);
      function finish(done, value) {
        clearTimeout(timer); signal.removeEventListener('abort', abort); done(value);
      }
      signal.addEventListener('abort', abort, {once: true});
      Promise.resolve().then(start).then(value => finish(resolve, value), error => finish(reject, error));
    });
  }
  function modelsFor(lang) { return CityImportDetails.modelsFor(lang); }
  async function workerFor(models, signal, stock = false) {
    const Tesseract = await limited(loadLibrary, signal);
    // Tesseract.js 6.0.1 accepts prefetched {code,data} models when loading,
    // but initialize incorrectly joins their binary data as language names.
    // Use the supported string-code path for both bundled and CDN workers.
    // The CDN worker resolves its standard language-data URLs itself.
    let abandoned = false, worker, failWorker;
    const failure = new Promise((_, reject) => { failWorker = reject; });
    try {
      worker = await limited(() => Promise.race([Tesseract.createWorker(models, 1, {
        workerPath: (bundled ? vendor : tesseract) + 'worker.min.js',
        workerBlobURL: !bundled,
        corePath: stock ? cdn + 'tesseract.js-core@6.0.0/tesseract-core-lstm.wasm.js' : bundled ? vendor : cdn + 'tesseract.js-core@6.1.2',
        langPath: bundled ? vendor + 'models' : undefined,
        cacheMethod: 'none',
        errorHandler: () => failWorker(new Error('ocr-worker'))
      }).then(async created => {
        if (abandoned) await created.terminate();
        return created;
      }), failure]), signal, 120000);
      await limited(() => Promise.race([
        worker.setParameters(stock ? {tessedit_pageseg_mode: '7'} : {tessedit_pageseg_mode: '6', user_defined_dpi: '180'}), failure
      ]), signal);
      return worker;
    } catch (error) {
      abandoned = true;
      if (worker) await worker.terminate();
      throw error;
    }
  }
  async function scan(files, {preferred = 'en', game, signal, onProgress = () => {}, nextVideoFrames, parallelWorkers = 1, experimentalLineRecovery = false} = {}) {
    const videoMode = typeof nextVideoFrames === 'function';
    const maxFiles = videoMode ? 24 : limits.files;
    files = [...files];
    let bytes = files.reduce((total, f) => total + f.size, 0), retryError = false;
    if (!files.length || files.length > maxFiles || bytes > limits.batchBytes) throw new Error('ocr-batch');
    const observations = [], rejected = [], recognitionLanguages = [];
    const originalByFingerprint = new Map();
    let worker, activeLanguage, secondary, ahead, videoNumberWorker, screenshotNumericBudget = 8;
    async function stopVideoNumberWorker() {
      if (!videoNumberWorker) return;
      const saved = videoNumberWorker; videoNumberWorker = null;
      await saved.terminate().catch(() => {});
    }
    let parallelEnabled = videoMode && parallelWorkers === 2;
    // A screen recording is expected to use one game language. Do not initialize
    // four unrelated OCR models for every menu, transition or blurred video frame.
    let videoLanguageDiscovery = false, verifiedVideoScreen = false;
    const metrics = {recognitionPasses: 0, workerStarts: 0, discoveryPasses: 0, fingerprints: 0,
      focusedPasses: 0, focusPixels: 0, fullEquivalentPixels: 0, prefetchedFrames: 0, parallelFallbacks: 0};
    async function retryMirrored(frame, rows, result) {
      const anchored = CitySmartImport.observation(rows, 'ar', undefined, {mirrored: true});
      if (!anchored || (result && result.lang !== 'ar')) return result;
      // A verified screen with exact labels is still useful if every number is unreadable.
      // Keep these rows unchecked for explicit manual entry; never guess numeric values.
      const base = result || {...anchored, found: anchored.found
        .filter(row => row.score === 1).map(row => ({...row, entry: null, uncertain: true}))};
      const pending = anchored.found.filter(row => row.score === 1 && !row.entry &&
        !result?.found.some(existing => existing.stat.id === row.stat.id && existing.entry));
      if (!pending.length) return base;
      const crop = document.createElement('canvas');
      crop.width = Math.floor(Math.min(
        Math.max(...pending.map(row => row.valueBox.x1)) + frame.pad,
        Math.min(...anchored.found.map(row => row.valueBox.labelStart)) - frame.pad / 2
      ));
      crop.height = frame.canvas.height;
      const context = crop.getContext('2d');
      if (!context || !crop.width) { crop.width = crop.height = 0; return base; }
      context.drawImage(frame.canvas, 0, 0, crop.width, crop.height, 0, 0, crop.width, crop.height);
      let numberWorker;
      try {
        // Retain the label worker so its usable readings survive a failed optional numeric pass.
        // A recording uses one numeric model across its frames. Retain it only
        // for this scan, so screenshots keep their existing memory lifecycle.
        numberWorker = videoMode ? videoNumberWorker : null;
        if (!numberWorker) {
          metrics.workerStarts++;
          numberWorker = await workerFor(modelsFor('en'), signal);
          if (videoMode) videoNumberWorker = numberWorker;
        }
        metrics.recognitionPasses++;
        const {data} = await limited(() => numberWorker.recognize(crop, {}, {blocks: true, text: false}), signal, 45000);
        const allLines = linesIn(data);
        const lines = allLines.filter(line => line.confidence >= 65);
        const matches = (line, row) => {
          const {y0, y1} = row.valueBox;
          const center = (line.bbox.y0 + line.bbox.y1) / 2;
          return center >= y0 && center <= y1;
        };
        const recovered = [];
        for (const row of pending) {
          const candidates = lines.filter(line => matches(line, row));
          if (candidates.length !== 1 || anchored.found.filter(other => matches(candidates[0], other)).length !== 1) continue;
          const raw = leftToRight(candidates[0].words).map(word => word.text).join(' ');
          const value = CitySmartImport.readValue(raw, row.stat.unit, 'ar', true);
          if (value) recovered.push({...row, raw, entry: value.entry, confidence: candidates[0].confidence,
            numericRetry: true, uncertain: true});
        }
        // Revisit only a complete, low-confidence original reading; the colour
        // pass alone cannot add a number. A failed retry keeps original results.
        const uniqueLine=(list,row)=>{
          const candidates=list.filter(line=>matches(line,row));
          return candidates.length===1&&anchored.found.filter(other=>matches(candidates[0],other)).length===1?candidates[0]:null;
        };
        const agreementTargets=pending.flatMap(row=>{
          if(recovered.some(found=>found.stat.id===row.stat.id)||!['percent','integer'].includes(row.stat.unit))return [];
          const original=uniqueLine(allLines,row);
          if(!original||!Number.isFinite(original.confidence)||original.confidence<35||original.confidence>=65)return [];
          const value=CitySmartImport.readValue(leftToRight(original.words).map(w=>w.text).join(' '),row.stat.unit,'ar',true);
          return value&&CitySmartImport.completeEntry(value.entry)?[{row,original}]:[];
        });
        const ratioTargets=videoMode?pending.filter(row=>row.stat.unit==='ratio'&&!recovered.some(found=>found.stat.id===row.stat.id)):[];
        const ratioCandidates=[];
        if(agreementTargets.length||ratioTargets.length){
          try {
            if(mirroredGreenMask(crop)){
              metrics.recognitionPasses++;
              const {data:second}=await limited(()=>numberWorker.recognize(crop,{}, {blocks:true,text:false}),signal,45000);
              const enhanced=linesIn(second);
              for(const row of ratioTargets){
                const candidate=mirroredRatioCandidate(row,uniqueLine(enhanced,row));
                const original=mirroredRatioCandidate(row,uniqueLine(allLines,row));
                if(candidate)ratioCandidates.push(candidate);
                // A parseable conflicting original is retained as a veto, not a new primary value.
                if(original)ratioCandidates.push({...original,confidence:Math.min(original.confidence,64)});
              }
              for(const {row,original} of agreementTargets){
                const value=mirroredNumericAgreement(row,original,uniqueLine(enhanced,row));
                if(value)recovered.push(value);
              }
            }
          } catch {if(videoMode)await stopVideoNumberWorker();checkAbort(signal);}
        }
        if (!recovered.length&&!ratioCandidates.length) return base;
        return {...base,mirroredRatioCandidates:[...(base.mirroredRatioCandidates||[]),...ratioCandidates], found: [
          ...base.found.filter(row => !recovered.some(found => found.stat.id === row.stat.id && found.y === row.y)), ...recovered
        ]};
      } catch {
        // A failed optional pass must not poison the next frame or discard
        // the original label worker's observations.
        if (videoMode) await stopVideoNumberWorker();
        checkAbort(signal);
        return base;
      } finally {
        crop.width = crop.height = 0;
        if (!videoMode && numberWorker) await numberWorker.terminate().catch(() => {});
      }
    }
    async function recoverMirroredLabels(frame, rows, result, recognitionWorker) {
      if (result && result.lang !== 'ar') return result;
      const canvas = mirroredLabelCanvas(frame);
      if (!canvas) return result;
      let labels;
      try {
        metrics.recognitionPasses++;
        const {data}=await limited(()=>recognitionWorker.recognize(canvas,{}, {blocks:true,text:false}),signal,45000);
        labels=mirroredLabelRows(data,frame);
      } catch {checkAbort(signal);return result;}
      finally {canvas.width=canvas.height=0;}
      const headers=rows.filter(row=>row.header);
      const recovered=await retryMirrored(frame,[...headers,...labels],null);
      return mergeMirroredRecovery(result,recovered);
    }
    async function recoverScreenshotPercents(picture, observation) {
      if (videoMode || CityImportDetails.profile(observation.lang)?.screenshotRecovery !== 'green-percent' || !screenshotNumericBudget || picture.height <= picture.width*1.6) return;
      const candidates = observation.found.filter(row => row.stat.unit === 'percent' && row.score === 1 &&
        row.uncertain && Number.isFinite(row.y) && row.y > .091 && row.y < 1 &&
        (!row.entry || !/^[+−-]/.test(row.raw.trim()))).slice(0, Math.min(4,screenshotNumericBudget));
      if (!candidates.length) return;
      let numberWorker;
      try {
        for (const row of candidates) {
          const nextY = Math.min(1,...observation.found.filter(other => other.y > row.y+.008).map(other=>other.y));
          const crop = percentCrop(picture,row.y,nextY);
          if (!crop) continue;
          try {
            screenshotNumericBudget--;
            if (!numberWorker) {
              numberWorker = await workerFor(modelsFor('en'),signal);
              await limited(()=>numberWorker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789+-.%,',user_defined_dpi:'180'}),signal);
            }
            const {data} = await limited(()=>numberWorker.recognize(crop,{}, {text:true}),signal,45000);
            const recovered = signedPercentRecovery(row,data.text,data.confidence,observation.lang);
            if (recovered) {
              Object.assign(row,recovered);
              observation.unresolved=observation.unresolved.filter(y=>Math.abs(y-row.y)>=.014);
            }
          } finally { crop.width=crop.height=0; }
        }
      } catch { checkAbort(signal); }
      finally { if (numberWorker) await numberWorker.terminate().catch(()=>{}); }
    }
    async function recoverVideoNumbers() {
      // At most six single-row OCR attempts per recording, one temporary
      // numeric worker. Recovery cannot manufacture automatic evidence.
      const candidates=videoNumericTargets(observations);
      if(!candidates.length)return 6;
      let budget=6,numberWorker,numberModel;
      const stats={attempts:0,fullRow:0,masked:0,unmasked:0,lowConfidence:0,unreadable:0,recovered:0};
      metrics.videoNumericRecovery=stats;
      const recoveredIds=new Set();
      try {
        for(const {observation,index,row} of candidates){
          if(!budget)break;
          if(recoveredIds.has(row.stat.id))continue;
          let picture,crop;
          try{
            ({picture}=await limited(()=>decode(files[index],signal),signal,12000));
            if(picture.height<=picture.width*1.6)continue;
            const nextY=Math.min(1,...observation.found.filter(other=>other.y>row.y+.008).map(other=>other.y));
            const prevY=Math.max(0,...observation.found.filter(other=>other.y<row.y-.008).map(other=>other.y));
            // All variants share the same six-attempt budget. The exact
            // full-row reading is tried first, using its own language model.
            for(const mode of ['fullRow','masked','unmasked']){
              if(!budget)break;
              const fullRow=mode==='fullRow',unmasked=mode==='unmasked';
              crop=fullRow?videoFullRowCrop(picture,row.y,prevY,nextY):
                percentCrop(picture,row.y,nextY,{video:true,prevY,unmasked});
              if(!crop)continue;
              try{
                budget--;stats.attempts++;stats[mode]++;
                const model=fullRow?CityImportDetails.profile(observation.lang).model:'eng';
                if(numberWorker&&numberModel!==model){await numberWorker.terminate();numberWorker=null;}
                if(!numberWorker){
                  metrics.workerStarts++;
                  numberWorker=await workerFor(model,signal);
                  numberModel=model;
                }
                await limited(()=>numberWorker.setParameters({tessedit_pageseg_mode:unmasked?'13':'7',tessedit_char_whitelist:fullRow?'':'0123456789+-.%,()',user_defined_dpi:'180'}),signal);
                metrics.recognitionPasses++;
                const {data}=await limited(()=>numberWorker.recognize(crop,{}, {text:true}),signal,45000);
                if(!Number.isFinite(data.confidence)||data.confidence<65){stats.lowConfidence++;continue;}
                const recovered=fullRow?videoFullRowRecovery(row,data.text,data.confidence,observation.lang):
                  row.stat.unit==='ratio'?videoRatioRecovery(row,data.text,data.confidence,observation.lang):
                  signedPercentRecovery(row,data.text,data.confidence,observation.lang);
                if(!recovered){stats.unreadable++;continue;}
                Object.assign(row,recovered,{videoEvidence:false});
                recoveredIds.add(row.stat.id);stats.recovered++;
                observation.unresolved=observation.unresolved.filter(y=>Math.abs(y-row.y)>=.014);
                break;
              }finally{crop.width=crop.height=0;crop=null;}
            }
          }finally{
            if(crop)crop.width=crop.height=0;
            picture?.close?.();
          }
        }
      }catch{checkAbort(signal);}
      finally{if(numberWorker)await numberWorker.terminate().catch(()=>{});}
      return budget;
    }
    async function recoverBinaryVideoRows(budget){
      // Share the existing six-pass optional video recovery allowance.
      if(budget<2)return;
      const targets=binaryVideoTargets(observations);
      if(!targets.length)return;
      const stats={attempts:0,recovered:0,labelRejected:0,consensusRejected:0};
      metrics.binaryVideoRecovery=stats;
      let localWorker,model;
      const done=new Set();
      const read=async(crop,langModel)=>{
        try{
          budget--;stats.attempts++;metrics.recognitionPasses++;
          if(localWorker&&model!==langModel){await localWorker.terminate();localWorker=null;}
          if(!localWorker){metrics.workerStarts++;localWorker=await workerFor(langModel,signal);model=langModel;}
          await limited(()=>localWorker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'',user_defined_dpi:'180'}),signal);
          const {data}=await limited(()=>localWorker.recognize(crop,{}, {text:true}),signal,45000);
          return data;
        }finally{crop.width=crop.height=0;}
      };
      try{
        for(const target of targets){
          if(budget<2)break;
          if(done.has(target.stat.id)||budget<(target.gap?3:2))continue;
          const {observation,index,stat,y}=target;
          let picture;
          try{
            ({picture}=await limited(()=>decode(files[index],signal),signal,12000));
            if(picture.height<=picture.width*1.6)continue;
            if(target.gap){
              const crop=binaryVideoCrop(picture,target,'label');
              if(!crop)continue;
              const label=await read(crop,CityImportDetails.profile(observation.lang).model);
              const key=typeof label.text==='string'?CitySmartImport.normalized(label.text):'';
              const matches=CityImportDetails.stats.filter(item=>CitySmartImport.normalized(item.labels[observation.lang])===key);
              if(!Number.isFinite(label.confidence)||label.confidence<75||matches.length!==1||matches[0].id!==stat.id){
                stats.labelRejected++;continue;
              }
            }
            const reads=[];
            for(const threshold of [140,170]){
              const crop=binaryVideoCrop(picture,target,'number',threshold);
              if(!crop)break;
              reads.push(await read(crop,'eng'));
            }
            const entry=binaryPercentConsensus(reads,stat,observation.lang,target.alternatives);
            if(!entry){stats.consensusRejected++;continue;}
            observation.found.push({stat,entry,raw:reads[0].text.trim(),score:1,y,
              confidence:Math.min(...reads.map(r=>r.confidence)),uncertain:true,
              numericRetry:true,binaryReview:true,videoEvidence:false});
            done.add(stat.id);stats.recovered++;
          }finally{picture?.close?.();}
        }
      }catch{checkAbort(signal);}
      finally{if(localWorker)await localWorker.terminate().catch(()=>{});}
    }
    async function recognize(image, language, contrast, hint) {
      if (activeLanguage !== language) {
        if (worker) await worker.terminate();
        worker = null; activeLanguage = null;
        metrics.workerStarts++;
        worker = await workerFor(modelsFor(language), signal);
        activeLanguage = language;
      }
      return recognizeWith(worker, image, language, contrast, hint);
    }
    async function recognizeWith(recognitionWorker, image, language, contrast, hint) {
      // Keep native geometry for unvalidated RTL numeric boxes.
      const frame = prepare(image, contrast, hint?.unresolved, hint?.bottomRetry,
        videoMode && CityImportDetails.profile(language)?.numericAdapter !== 'arabic-mirrored' && Boolean(hint));
      try {
        metrics.recognitionPasses++;
        if (frame.bands) {
          metrics.focusedPasses++;
          metrics.focusPixels += frame.canvas.width * frame.canvas.height;
          metrics.fullEquivalentPixels += (frame.width + 2 * frame.pad) * (frame.height + 2 * frame.pad);
        }
        const {data} = await limited(() => recognitionWorker.recognize(frame.canvas, {}, {blocks: true, text: false}), signal, 45000);
        const rows = readRows(data, frame);
        let result = CitySmartImport.observation(rows, language, hint);
        if (videoMode && !hint && !contrast) {
          result = recoverSeparatedColumns(data,frame,result);
          result = retainUnreadableVideoLabels(rows,result);
        }
        if (!hint && !contrast && CityImportDetails.profile(language)?.numericAdapter === 'arabic-mirrored') {
          result = await retryMirrored(frame, rows, result);
          if(image.height>image.width*1.6)result=await recoverMirroredLabels(frame,rows,result,recognitionWorker);
        }
        // The title can be legible only on the contrast rendering. Combine
        // same-frame header evidence with exact labels from the original
        // rendering, without treating the extra pass as original evidence.
        if (!hint && contrast && !result && image.height>image.width*1.6 &&
            CityImportDetails.profile(language)?.numericAdapter === 'arabic-mirrored') {
          const originalFrame=prepare(image,false);
          try {
            result=await recoverMirroredLabels(originalFrame,rows,null,recognitionWorker);
            if(result) for(const row of result.found) {
              if(!CitySmartImport.completeEntry(row.entry))row.entry=null;
              row.uncertain=true;row.numericRetry=true;
            }
          } finally {originalFrame.canvas.width=originalFrame.canvas.height=0;}
        }
        if (result) {
          for (const row of result.found) row.contrast = contrast;
          result.unresolved = [
            ...rows.filter(row => row.value && !row.header && !result.found.some(found => found.y === row.y)).map(row => row.y),
            ...result.found.filter(row => !row.entry).map(row => row.y)
          ];
        }
        return result;
      } finally { frame.canvas.width = frame.canvas.height = 0; }
    }
    // Only one speculative first-pass read can be in flight. The main worker
    // still owns language discovery, recovery, ordering and reconciliation.
    // RTL stays serial because it can itself use an extra numeric worker.
    function startAhead(index, language) {
      if (!parallelEnabled || !verifiedVideoScreen || CityImportDetails.profile(language)?.parallelAllowed !== true || ahead || index >= files.length) return;
      ahead = {index, language, promise: (async () => {
        let picture;
        try {
          if (!secondary) { metrics.workerStarts++; secondary = await workerFor(modelsFor(language), signal); }
          ({picture} = await limited(() => decode(files[index], signal), signal, 12000));
          const result = await recognizeWith(secondary, picture, language, false);
          return {ok: true, result};
        } catch {
          parallelEnabled = false; metrics.parallelFallbacks++;
          return {ok: false};
        } finally { picture?.close?.(); }
      })()};
    }
    async function stopAhead() {
      if (ahead) { await ahead.promise; ahead = null; }
      if (secondary) { const saved = secondary; secondary = null; await saved.terminate().catch(() => {}); }
    }
    async function firstRead(index, picture, language) {
      if (ahead && ahead.index === index && ahead.language === language) {
        const result = await ahead.promise; ahead = null;
        checkAbort(signal);
        if (result.ok) { metrics.prefetchedFrames++; return result.result; }
        await stopAhead();
      } else if (ahead) { await stopAhead(); }
      startAhead(index + 1, language);
      return recognize(picture, language, false);
    }
    async function recoverMirroredVideoLines() {
      // Only missing values, at most 12 row crops (24 recognition passes).
      // Run after the normal and reserve-frame passes to avoid redundant work.
      const present=new Set(observations.flatMap(o=>o?.found.filter(r=>r.entry).map(r=>r.stat.id)||[]));
      const groups=new Map();
      for(const [index,observation] of observations.entries()){
        if(observation?.lang!=='ar'||!observation.frameFingerprint)continue;
        for(const row of observation.found){
          if(present.has(row.stat.id)||row.score!==1||row.entry||row.bottomRetry||!row.valueBox||
            !['split','hourly','ratio','percent','integer'].includes(row.stat.unit))continue;
          if(!groups.has(row.stat.id))groups.set(row.stat.id,[]);
          const group=groups.get(row.stat.id);
          if(!group.some(x=>x.observation.frameFingerprint===observation.frameFingerprint))group.push({index,observation,row});
        }
      }
      let budget=12;
      for(const group of groups.values()){
        if(budget<2)break;
        if(group.length<2)continue;
        const samples=[];
        for(const {index,observation,row} of group){
          if(!budget)break;
          let picture,frame;
          const canvases=[];
          try{
            ({picture}=await limited(()=>decode(files[index],signal),signal,12000));
            frame=prepare(picture,false);
            const bounds=mirroredLineBounds(frame,row,observation.found);
            if(!bounds)continue;
            for(const variant of [0,1])canvases.push(mirroredLineCanvas(frame,bounds,variant));
            if(canvases.some(c=>!c))continue;
            budget--;
            if(!videoNumberWorker){metrics.workerStarts++;videoNumberWorker=await workerFor(modelsFor('en'),signal);}
            const numeric=videoNumberWorker;
            await limited(()=>numeric.setParameters({tessedit_pageseg_mode:'7'}),signal);
            const readings=[];
            for(const canvas of canvases){
              metrics.recognitionPasses++;
              const {data}=await limited(()=>numeric.recognize(canvas,{}, {blocks:true,text:false}),signal,45000);
              const lines=linesIn(data);
              readings.push(lines.length===1?mirroredLineCandidate(row,lines[0]):null);
            }
            samples.push({frame:observation.frameFingerprint,readings,observation});
          }catch{await stopVideoNumberWorker();checkAbort(signal);break;}
          finally{
            for(const canvas of canvases)if(canvas)canvas.width=canvas.height=0;
            if(frame)frame.canvas.width=frame.canvas.height=0;
            picture?.close?.();
          }
        }
        // Do not infer agreement from an incomplete attempt at the group.
        if(samples.length!==group.length)continue;
        const value=mirroredLineConsensus(samples);
        if(value){
          const target=samples.find(sample=>sample.readings.some(r=>r&&CitySmartImport.sameValue(r.entry,value.entry)));
          target.observation.found.push(value);
        }
      }
    }
    async function recheckReadings() {
      const reviews = new Map(CitySmartImport.combine(observations)
        .filter(row => row.review).map(row => [row.stat.id, row]));
      const videoReviews = videoMode ? new Map(CitySmartImport.combineVideo(observations).map(row => [row.stat.id, row])) : null;
      for (const [index, observation] of observations.entries()) {
        if (!observation) continue;
        const targets = observation.found.filter(row => {
          if (!row.entry || row.numericRetry || row.bottomRetry || !Number.isFinite(row.y) || !reviews.has(row.stat.id)) return false;
          const ranked = videoReviews?.get(row.stat.id);
          // Do not spend another OCR pass on an already corroborated leading reading.
          // Conflicting alternatives are retained and the row remains under review.
          if (ranked?.conflict && ranked.corroboratedFrames >= 2 && row.videoEvidence === true &&
              row.score === 1 && row.confidence >= 80 && !row.uncertain &&
              CitySmartImport.sameValue(row.entry, ranked.readings[0].entry)) return false;
          return true;
        });
        if (!targets.length) continue;
        let picture;
        try { ({picture} = await limited(() => decode(files[index], signal), signal, 12000)); }
        catch { checkAbort(signal); continue; }
        try {
          for (const contrast of [false, true]) {
            const group = targets.filter(row => row.contrast !== contrast);
            if (!group.length) continue;
            const retry = await recognize(picture, recognitionLanguages[index], contrast,
              {...observation, unresolved: group.map(row => row.y)});
            if (!retry) continue;
            for (const row of group) {
              const candidates = retry.found.filter(candidate => candidate.stat.id === row.stat.id &&
                !candidate.uncertain && candidate.score >= .91 && Math.abs(candidate.y - row.y) < .014);
              for (const candidate of candidates) {
                const strong = candidate.score === 1 && candidate.confidence >= 80;
                if (CitySmartImport.sameValue(candidate.entry, row.entry)) {
                  if (strong) row.uncertain = false;
                } else if (strong || reviews.get(row.stat.id).conflict) {
                  // Keep both readings for explicit review. This image can support a value only once.
                  observation.found.push({...candidate, uncertain: true});
                }
              }
            }
          }
        } catch {
          checkAbort(signal);
          // A failed optional retry leaves the original observations available for review.
          break;
        } finally { picture.close?.(); }
      }
    }
    try {
      for (let index = 0; ; index++) {
        checkAbort(signal);
        if (index === files.length) {
          if (videoMode && !verifiedVideoScreen && !videoLanguageDiscovery &&
              rejected.some(item => item.reason === 'screen')) {
            // The chosen language did not identify any screen. Replay once using
            // the existing language discovery behavior, stopping model switches
            // as soon as a valid screen has been found.
            videoLanguageDiscovery = true; metrics.discoveryPasses++;
            observations.length = rejected.length = recognitionLanguages.length = 0;
            index = 0;
          } else {
          if (!videoMode || files.length >= maxFiles) break;
          let extra;
          try {
            extra = await nextVideoFrames({
              observations, rows: CitySmartImport.combineVideo(observations),
              remaining: maxFiles - files.length
            });
          } catch (error) { checkAbort(signal); retryError = true; break; }
          checkAbort(signal);
          if (!Array.isArray(extra) || !extra.length) break;
          const additionalBytes = extra.reduce((total, f) => total + (f?.size || 0), 0);
          if (extra.length > maxFiles - files.length || bytes + additionalBytes > limits.batchBytes ||
              extra.some(f => !f?.size || f.size > limits.fileBytes)) { retryError = true; break; }
          files.push(...extra); bytes += additionalBytes;
          }
        }
        onProgress(index, files.length);
        let decoded;
        try {
          const identify = videoMode || files.length > 1;
          if (identify) metrics.fingerprints++;
          decoded = await limited(() => decode(files[index], signal, identify), signal, 12000);
        }
        catch (error) {
          checkAbort(signal);
          rejected.push({index, reason: 'image'}); observations.push(null); continue;
        }
        const {picture, fingerprint} = decoded;
        try {
          const initial = activeLanguage || preferred;
          let best = await firstRead(index, picture, initial);
          let fromContrast = false;
          if (!best) {
            best = await recognize(picture, initial, true);
            fromContrast = Boolean(best);
          }
          if (!best && (!videoMode || (videoLanguageDiscovery && !verifiedVideoScreen))) {
            // Latin labels are also compared across languages. Change recognition models for other scripts.
            const fallbacks = CityImportDetails.discoveryLanguages(game);
            for (const language of fallbacks) {
              if (language === initial) continue;
              best = await recognize(picture, language, false);
              if (best) break;
            }
          }
          // Only an original, complete and exact reading can corroborate a
          // second distinct frame. Recovery passes cannot inflate evidence.
          if (videoMode && best && !fromContrast) for (const row of best.found) {
            row.videoEvidence = !row.uncertain && row.score === 1 && row.confidence >= 80 &&
              CitySmartImport.completeEntry(row.entry);
          }
          if (fromContrast) best.found.forEach(row => { row.uncertain = true; });
          else if (best?.unresolved.length) {
            const enhanced = await recognize(picture, activeLanguage, true, best);
            if (enhanced && enhanced.screen === best.screen && enhanced.lang === best.lang) {
              // Keep the original read for complete rows. The second pass can repair a missing row at the same height.
              for (const row of enhanced.found) {
                if (!row.entry || row.score < .91) continue;
                const current = best.found.find(item => item.stat.id === row.stat.id);
                if (current?.entry) continue;
                const match = best.unresolved.find(y => Math.abs(row.y - y) < .014);
                if (match === undefined) continue;
                const labelAnchor=best.found.find(item=>item.labelOnlyRetry&&Math.abs(item.y-match)<.014);
                if(labelAnchor&&(labelAnchor.stat.id!==row.stat.id||row.score!==1))continue;
                if (current) Object.assign(current, {...row, uncertain: true});
                else best.found.push({...row, uncertain: true});
                best.unresolved = best.unresolved.filter(y => y !== match);
              }
            }
          }
          // The last full row can disappear into a low-contrast screen edge. Recover only
          // exact labels on an already verified Details screen; keep all recovered rows unchecked.
          if (best && best.found.some(row => row.y >= .83) &&
              (!best.found.some(row => row.entry && row.y >= .955) || best.unresolved.some(y => y >= .9))) {
            try {
              const bottom = await recognize(picture, activeLanguage, true,
                {...best, unresolved: [.91, .98], bottomRetry: true});
              if (bottom?.screen === best.screen && bottom.lang === best.lang) {
                for (const row of bottom.found) {
                  if (row.score !== 1 || row.y < .865 || row.y > 1 ||
                      best.found.some(item => item.entry &&
                        (item.stat.id === row.stat.id || Math.abs(item.y - row.y) < .012))) continue;
                  // Keep a verified unreadable percent label for a separate numeric crop.
                  if (!row.entry && (videoMode || CityImportDetails.profile(best.lang)?.screenshotRecovery !== 'green-percent' || row.stat.unit !== 'percent')) continue;
                  const existing = best.found.find(item => item.stat.id === row.stat.id && !item.entry);
                  const recovered = {...row, uncertain: true, bottomRetry: true};
                  if (existing) Object.assign(existing, recovered);
                  else best.found.push(recovered);
                  if (row.entry) best.unresolved = best.unresolved.filter(y => Math.abs(row.y - y) >= .014);
                  else if (!best.unresolved.some(y => Math.abs(row.y-y)<.014)) best.unresolved.push(row.y);
                }
              }
            } catch { checkAbort(signal); }
          }
          if (best) await recoverScreenshotPercents(picture,best);
          if (!best) rejected.push({index, reason: 'screen'});
          else {
            recognitionLanguages[index] = activeLanguage;
            // Frames from the same recording are correlated evidence, not independent votes.
            if (videoMode) { best.sourceIndex = 0; best.frameFingerprint = fingerprint; verifiedVideoScreen = true; }
            else if (fingerprint) {
              if (!originalByFingerprint.has(fingerprint)) originalByFingerprint.set(fingerprint, index);
              best.sourceIndex = originalByFingerprint.get(fingerprint);
            }
          }
          observations.push(best);
        } finally { picture.close?.(); }
      }
      await stopAhead();
      // Wait for every initial read so the same rows are retried in either upload order.
      await recheckReadings();
      if(videoMode){
        const remainingNumericBudget=await recoverVideoNumbers();
        await recoverBinaryVideoRows(remainingNumericBudget);
        recoverMirroredRatioConsensus(observations);
        // Opt-in only: the additional row OCR had no accuracy gain in the
        // current acceptance comparison. Keep it available for controlled tests.
        if(experimentalLineRecovery===true)await recoverMirroredVideoLines();
      }
      const rows = videoMode ? CitySmartImport.combineVideo(observations) : CitySmartImport.combine(observations);
      const reliable = new Set(rows.filter(row => !row.review).map(row => row.stat.id));
      for (const image of observations.filter(Boolean)) {
        const recovered = new Set(image.found.filter(row => row.score === 1 && reliable.has(row.stat.id)).map(row => row.y));
        image.unmatched = image.unresolved.filter(y => !recovered.has(y)).length;
      }
      onProgress(files.length, files.length);
      return {observations, rejected, rows, ...(videoMode ? {retryError, metrics} : {})};
    } finally {
      await stopAhead();
      await stopVideoNumberWorker();
      if (worker) await worker.terminate();
    }
  }
  return Object.freeze({limits, scan, createStockWorker: (models, signal) => workerFor(models, signal, true), loadStockImage: decode, runStockOCR: limited, binaryVideoTargets, binaryPercentConsensus, videoFullRowBounds, videoFullRowRecovery, videoNumericTargets, videoRatioRecovery, retainUnreadableVideoLabels, recoverSeparatedColumns, focusBands, mapBandLine, signedPercentRecovery, mirroredLabelRows, mergeMirroredRecovery, mirroredNumericAgreement, mirroredRatioCandidate, recoverMirroredRatioConsensus, mirroredLineBounds, mirroredLineCandidate, mirroredLineConsensus});
})();
