const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
  const server = http.createServer((req,res) => {
    const file=req.url.split('?')[0].slice(1);
    if(!['technology-preview.html','biolab-preview.html'].includes(file) && !/^data\/[a-z-]+\.(js|css)$/.test(file)) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader('Content-Type',file.endsWith('.css')?'text/css':file.endsWith('.js')?'application/javascript':'text/html; charset=utf-8');
    fs.createReadStream(path.resolve(file)).on('error',()=>res.end()).pipe(res);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:'+server.address().port+'/technology-preview.html');
    for (const lang of ['ja','ko','th']) {
      const pack = JSON.parse(fs.readFileSync('localization/packs/'+lang+'/messages.json','utf8'));
      const result = await page.evaluate(({lang,pack}) => {
        const fields=pack['data/technology-locales.js'];
        const maps={techNames,techEffectTranslations,techSkillDescriptions};
        techWords[lang]={};
        for (const [anchor,text] of Object.entries(fields)) {
          const cut=anchor.indexOf('.'), group=anchor.slice(0,cut), key=anchor.slice(cut+1);
          if(group==='techWords') techWords[lang][key]=text;
          else maps[group][key][lang]=text;
        }
        techLanguages.push(lang);
        language.add(new Option(lang,lang));
        language.value=lang;
        language.dispatchEvent(new Event('change'));
        const root=document.querySelector('#technologyRoot');
        const first=root.innerText;
        tech.go('detail',technologyData[0].id);
        const detail=root.innerText;
        tech.go('catalog');
        return {first,detail,lang:document.documentElement.lang};
      },{lang,pack});
      const dict=pack['data/technology-locales.js'];
      assert.equal(result.lang,lang);
      assert.ok(result.first.includes(dict['techWords.academy']),lang+' catalog');
      assert.ok(result.detail.includes(dict['techWords.current']),lang+' detail');
    }
    await page.goto('http://127.0.0.1:'+server.address().port+'/biolab-preview.html');
    for (const lang of ['ja','ko','th']) {
      const fields=JSON.parse(fs.readFileSync('localization/packs/'+lang+'/messages.json'))['biolab-preview.html'];
      const questions=await page.evaluate(({lang,fields})=>{
        D.ui[lang]={};
        for(const [key,text] of Object.entries(fields)){
          if(key.startsWith('D.ui.')) D.ui[lang][key.slice(5)]=text;
          else if(key.startsWith('D.quiz.')) {
            const [, ,row, ,slot]=key.split('.');
            (D.quiz[row].loc[lang]??=[])[slot]=text;
          }
        }
        L.add(new Option(lang,lang));
        window.setHubLanguage(lang);
        if(document.documentElement.lang!==lang || $('title').textContent!==fields['D.ui.title']) throw Error('Biolab language');
        for(const key of tabs){
          document.querySelector('[data-tab="'+key+'"]').click();
          if(tab!==key || !$('panel').textContent.trim())throw Error('Biolab tab '+key);
        }
        let count=0;
        for(const pet of Object.keys(D.pets)){
          if(!window.aozSearchOpen(Number(pet),'quiz',null))throw Error('Biolab search navigation');
          const rows=D.quiz.filter(q=>q.pet===Number(pet));
          const details=[...document.querySelectorAll('[data-question]')];
          if(rows.length!==details.length)throw Error('Quiz length');
          rows.forEach((q,i)=>{
            if(details[i].querySelector('summary').textContent!==q.loc[lang][0] ||
               details[i].querySelector('li.correct').textContent!==q.loc[lang][q.correct])throw Error('Quiz answer '+i);
          });
          count+=rows.length;
        }
        return count;
      },{lang,fields});
      assert.equal(questions,39);
    }
    console.log('Biolab preview: tabs and 39 quiz answers rendered in ja, ko and th.');
    assert.deepEqual(errors,[]);
    console.log('Technology preview: catalog and detail rendered in ja, ko and th.');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
