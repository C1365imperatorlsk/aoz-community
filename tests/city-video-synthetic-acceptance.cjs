'use strict';
// Synthetic fixture only. Never put actual recordings or player reference values in CI.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');
const context=vm.createContext({});
for(const file of ['city-import-details.js','city-import-core.js'])vm.runInContext(fs.readFileSync(path.join(root,'data',file),'utf8'),context);
const parser=vm.runInContext('CitySmartImport',context);
const details=vm.runInContext('CityImportDetails',context);
const language=process.env.AOZ_FIXTURE_LANGUAGE||'en';
if(!details.languages.includes(language)||details.profile(language).direction!=='ltr')throw Error('Unsupported LTR fixture language');
const mixed=process.env.AOZ_FIXTURE_FORMATS==='mixed';
const full=process.env.AOZ_FIXTURE_FORMATS==='full';
const sampleIds=['march.speed','training.speed','troop.melee.attack','troop.melee.defense','troop.melee.hp','troop.mid.attack'];
const examples=full?Object.fromEntries(details.stats.map((s,i)=>[s.id,({split:()=>`${100+i}+${200+i}`,integer:()=>`+${1200+i*17}`,percent:()=>`${i%3===0?'-':'+'}${100+i*3}.${i%10}%`,ratio:()=>`+${20+i} (${i%40}.5%)`,hourly:()=>`${300+i}/h+${60+i}.75/h`,interval:()=>'+2/90s'})[s.unit]()])):mixed?{'march.count':'1+7','march.crossServerCapacity':'+12345','march.speed':'-42.75%',
  'troop.block':'+43 (9.5%)','production.oil':'300/h+67.75/h','mobility.recovery':'+2/90s'}:
  Object.fromEntries(sampleIds.map((id,i)=>[id,'+'+(24+i*7)+'.5%']));
const expected=Object.fromEntries(Object.entries(examples).map(([id,raw])=>{
  const stat=details.stats.find(s=>s.id===id);
  const entry=parser.readValue(raw,stat.unit,'en').entry;
  return [id,parser.format(entry,language)];
}));
const rows=Object.entries(expected).map(([id,value])=>({label:details.stats.find(s=>s.id===id).labels[language],value}));
// Isolated probe of generated public pixels only. Never accepts a player
// manifest, arbitrary path, or external screenshot. Runs only after a failed
// full acceptance case and must not turn that failure into a pass.
async function probeSyntheticFailure(dir){
  const id={ru:'steadfastness.increase',es:'troop.mid.enemyDefenseReduction',
    pt:'troop.mid.enemyDefenseReduction',zh:'biochemical.trainingSpeed'}[language];
  if(!id||!full)return;
  const index=details.stats.findIndex(stat=>stat.id===id);
  if(index<0)return;
  const {createWorker}=require('tesseract.js');
  const workers=new Map();
  const getWorker=async model=>{
    if(!workers.has(model)){
      const langPath=model.includes('+')?combinedModels:path.join(root,'node_modules','@tesseract.js-data',model,'4.0.0_best_int');
      workers.set(model,await createWorker(model,1,{langPath,cacheMethod:'none'}));
    }
    return workers.get(model);
  };
  const model=details.profile(language).model;
  // Both pinned language packages are available locally. No network model
  // request is needed for the bilingual diagnostic worker.
  const combinedModels=path.join(dir,'probe-models');
  fs.mkdirSync(combinedModels);
  for(const code of new Set([model,'eng'])){
    const source=path.join(root,'node_modules','@tesseract.js-data',code,'4.0.0_best_int',code+'.traineddata.gz');
    fs.copyFileSync(source,path.join(combinedModels,code+'.traineddata.gz'));
  }
  console.log('SYNTHETIC_PROBE_TARGET '+JSON.stringify({language,id,expected:expected[id]}));
  try{
    let pageIndex=0;
    for(let start=0;start<rows.length;start+=8){
      pageIndex++;
      if(index>=start&&index<start+12){
        const y=185+(index-start)*110;
        // Compare the original generated PNG with a decoded video frame at
        // the same stationary page. No reference data from a player is used.
        const decoded=path.join(dir,'probe-frame.png');
        execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-ss',String(pageIndex*2+.8),'-i',path.join(dir,'recording.webm'),'-frames:v','1',decoded]);
        for(const [source,input] of [['png',path.join(dir,pageIndex+'.png')],['video',decoded]]){
          for(const region of (language==='zh'?['label','number','row']:['number','row'])){
            const [x,w]=region==='number'?[430,280]:region==='label'?[10,410]:[10,700];
            const crop=path.join(dir,'probe-crop.png');
            execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',input,'-vf',
              'crop='+w+':65:'+x+':'+(y-42)+',scale=iw*3:ih*3:flags=lanczos,pad=iw+36:ih+36:18:18:white',
              '-frames:v','1',crop]);
            const worker=await getWorker(region==='number'?'eng':model);
            if(source==='video'&&region==='number'){
              // Strong luminance contrast isolates the dark foreground from
              // the light synthetic row background. Compare without using the
              // expected value to tune or select the production result.
              for(const scale of [2,3]){
                for(const threshold of [100,140,170]){
                  const binary=path.join(dir,'probe-binary.png');
                  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',input,'-vf',
                    'crop='+w+':65:'+x+':'+(y-42)+',scale=iw*'+scale+':ih*'+scale+':flags=lanczos,format=gray,lut=y=if(lt(val\\,'+threshold+')\\,0\\,255),pad=iw+36:ih+36:18:18:white',
                    '-frames:v','1',binary]);
                  for(const mode of ['7','8']){
                    await worker.setParameters({tessedit_pageseg_mode:mode,tessedit_char_whitelist:'',user_defined_dpi:'180'});
                    const {data}=await worker.recognize(binary);
                    console.log('SYNTHETIC_BINARY_PROBE '+JSON.stringify({language,id,pageIndex,scale,threshold,mode,confidence:data.confidence,text:String(data.text||'').trim().slice(0,180)}));
                  }
                }
              }
            }
            if(source==='video'&&region==='row'&&model!=='eng'){
              const bilingual=await getWorker(model+'+eng');
              await bilingual.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'',user_defined_dpi:'180'});
              const {data}=await bilingual.recognize(crop);
              console.log('SYNTHETIC_BILINGUAL_PROBE '+JSON.stringify({language,id,pageIndex,confidence:data.confidence,text:String(data.text||'').trim().slice(0,180)}));
            }
            // Compare a restricted numeric alphabet with the unrestricted
            // English model. A whitelist can affect reported confidence.
            const variants=region==='number'?[['7',true],['7',false],['8',false],['13',true]]:[['7',false],['13',false]];
            for(const [mode,restricted] of variants){
              await worker.setParameters({tessedit_pageseg_mode:mode,
                tessedit_char_whitelist:restricted?'0123456789+-.%,()':'',user_defined_dpi:'180'});
              const {data}=await worker.recognize(crop);
              // These strings originate exclusively from the public generated
              // fixture above, not from the private acceptance harness.
              console.log('SYNTHETIC_PROBE '+JSON.stringify({language,id,pageIndex,source,region,mode,restricted,
                confidence:data.confidence,text:String(data.text||'').trim().slice(0,180)}));
            }
          }
        }
      }
      if(start+12>=rows.length)break;
    }
  }finally{for(const worker of workers.values())await worker.terminate().catch(()=>{});}
}
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aoz-video-synthetic-'));
  let browser;
  try{
    browser=await chromium.launch();
    const page=await browser.newPage();
    const files=await page.evaluate(({rows,title,mixed,full})=>{
      // Overlapping stationary pages, not a claim of real scrolling acceptance.
      const pages=[];
      if(full){for(let i=0;i<rows.length;i+=8){pages.push(rows.slice(i,i+12));if(i+12>=rows.length)break;}}
      else pages.push(rows.slice(0,5),rows.slice(1));
      return [null,...pages,null].map((subset,index)=>{
        const canvas=document.createElement('canvas');canvas.width=720;canvas.height=1600;
        const ctx=canvas.getContext('2d');ctx.fillStyle=subset?'#d7d4cb':'#233f59';ctx.fillRect(0,0,720,1600);
        ctx.fillStyle='#111';ctx.font='bold 32px sans-serif';ctx.fillText(subset?title:'Inventory',30,75);
        ctx.font='26px sans-serif';
        if(subset)subset.forEach((row,i)=>{
          const y=full?185+i*110:180+i*170;
          ctx.fillStyle=full&&i%2?'#d7d4cb':'#c8c5ba';ctx.fillRect(0,y-(full?40:42),720,full?85:80);
          ctx.fillStyle='#151515';
          // Keep long localized labels in the label column, without squeezing values.
          ctx.font='26px sans-serif';
          const labelWidth=full?380:mixed?360:450;
          let size=26;while(ctx.measureText(row.label).width>labelWidth&&size>16)ctx.font=(--size)+'px sans-serif';
          ctx.fillText(row.label,28,y,labelWidth);
          ctx.font='26px sans-serif';
          ctx.fillStyle='#184f26';ctx.fillText(row.value,full||mixed?450:500,y,full||mixed?250:210);
        });else{ctx.fillStyle='#fff';ctx.fillText('Coins   987654',40,270);}
        // A tiny non-value change distinguishes two otherwise identical screenshots.
        ctx.fillStyle='#607080';ctx.fillRect(5,1550,24+index,8);
        return canvas.toDataURL('image/png').split(',')[1];
      });
    },{rows,title:details.title[language],mixed,full});
    await browser.close();browser=null;
    files.forEach((bytes,i)=>fs.writeFileSync(path.join(dir,i+'.png'),Buffer.from(bytes,'base64')));
    fs.writeFileSync(path.join(dir,'concat.txt'),files.map((_,i)=>"file '"+i+".png'\nduration 2\n").join('')+"file '"+(files.length-1)+".png'\n");
    execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','concat','-safe','0','-i','concat.txt','-c:v','libvpx','-b:v','0','-crf','15','-r','10','-pix_fmt','yuv420p','recording.webm'],{cwd:dir});
    const manifest=path.join(dir,'manifest.json');
    fs.writeFileSync(manifest,JSON.stringify({language,video:'recording.webm',complete:full,expected}));
    try{
      execFileSync(process.execPath,[path.join(__dirname,'city-ocr-image-acceptance.cjs'),manifest],{stdio:'inherit',env:{...process.env,AOZ_TEST_ENGINE:'chromium'}});
    }catch(error){
      try{await probeSyntheticFailure(dir);}
      catch(probeError){console.error('SYNTHETIC_PROBE_FAILED '+probeError.message);}
      throw error;
    }
  }finally{if(browser)await browser.close();fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
