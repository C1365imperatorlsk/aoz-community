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
const sampleIds=['march.speed','training.speed','troop.melee.attack','troop.melee.defense','troop.melee.hp','troop.mid.attack'];
const examples=mixed?{'march.count':'1+7','march.crossServerCapacity':'+12345','march.speed':'-42.75%',
  'troop.block':'+43 (9.5%)','production.oil':'300/h+67.75/h','mobility.recovery':'+2/90s'}:
  Object.fromEntries(sampleIds.map((id,i)=>[id,'+'+(24+i*7)+'.5%']));
const expected=Object.fromEntries(Object.entries(examples).map(([id,raw])=>{
  const stat=details.stats.find(s=>s.id===id);
  const entry=parser.readValue(raw,stat.unit,'en').entry;
  return [id,parser.format(entry,language)];
}));
const rows=Object.entries(expected).map(([id,value])=>({label:details.stats.find(s=>s.id===id).labels[language],value}));
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aoz-video-synthetic-'));
  let browser;
  try{
    browser=await chromium.launch();
    const page=await browser.newPage();
    const files=await page.evaluate(({rows,title,mixed})=>{
      return [null,rows.slice(0,5),rows.slice(1),null].map((subset,index)=>{
        const canvas=document.createElement('canvas');canvas.width=720;canvas.height=1600;
        const ctx=canvas.getContext('2d');ctx.fillStyle=subset?'#d7d4cb':'#233f59';ctx.fillRect(0,0,720,1600);
        ctx.fillStyle='#111';ctx.font='bold 32px sans-serif';ctx.fillText(subset?title:'Inventory',30,75);
        ctx.font='26px sans-serif';
        if(subset)subset.forEach((row,i)=>{
          const y=180+i*170;
          ctx.fillStyle='#c8c5ba';ctx.fillRect(0,y-42,720,80);
          ctx.fillStyle='#151515';
          // Keep long localized labels in the label column, without squeezing values.
          ctx.font='26px sans-serif';
          const labelWidth=mixed?360:450;
          let size=26;while(ctx.measureText(row.label).width>labelWidth&&size>16)ctx.font=(--size)+'px sans-serif';
          ctx.fillText(row.label,28,y,labelWidth);
          ctx.font='26px sans-serif';
          ctx.fillStyle='#184f26';ctx.fillText(row.value,mixed?450:500,y,mixed?250:210);
        });else{ctx.fillStyle='#fff';ctx.fillText('Coins   987654',40,270);}
        // A tiny non-value change distinguishes two otherwise identical screenshots.
        ctx.fillStyle='#607080';ctx.fillRect(5,1550,24+index,8);
        return canvas.toDataURL('image/png').split(',')[1];
      });
    },{rows,title:details.title[language],mixed});
    await browser.close();browser=null;
    files.forEach((bytes,i)=>fs.writeFileSync(path.join(dir,i+'.png'),Buffer.from(bytes,'base64')));
    fs.writeFileSync(path.join(dir,'concat.txt'),files.map((_,i)=>"file '"+i+".png'\nduration 2\n").join('')+"file '3.png'\n");
    execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','concat','-safe','0','-i','concat.txt','-c:v','libvpx','-b:v','0','-crf','15','-r','10','-pix_fmt','yuv420p','recording.webm'],{cwd:dir});
    const manifest=path.join(dir,'manifest.json');
    fs.writeFileSync(manifest,JSON.stringify({language,video:'recording.webm',expected}));
    execFileSync(process.execPath,[path.join(__dirname,'city-ocr-image-acceptance.cjs'),manifest],{stdio:'inherit',env:{...process.env,AOZ_TEST_ENGINE:'chromium'}});
  }finally{if(browser)await browser.close();fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
