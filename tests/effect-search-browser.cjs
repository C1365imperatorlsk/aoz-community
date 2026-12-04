const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.AOZ_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 const origin='https://aoz.test', root=path.resolve(__dirname,'..');
 const page=await browser.newPage({viewport:{width:390,height:840},isMobile:true,hasTouch:true});
 page.setDefaultTimeout(5000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{const url=new URL(route.request().url());if(url.origin!==origin)return route.abort();
 const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
 return route.fulfill({path:file});});
 await page.addInitScript(()=>localStorage.setItem('aozHubManualLang','ru'));
 await page.goto(origin);await page.evaluate(()=>window.aozFinishSplash?.());
 const input=page.locator('.at-searchline input'),result=page.locator('.at-result-item');
 const find=async(q,label)=>{await input.fill(q);return result.filter({hasText:label}).first()};
 await input.fill('фиолетовый щит с сотами');
 assert.match(await result.first().textContent(),/Мини-бар у воды/);
 assert.match(await result.first().textContent(),/Внешний вид не подтверждён/);
 assert.equal(await result.filter({hasText:/Кровавое пиршество|Псионический щит/}).count(),0);
 await result.first().click();
 await page.getByRole('heading',{name:'Мини-бар у воды'}).waitFor();
 assert(await page.locator('#hubIsland').getByText(/Энергетический щит/).first().isVisible());
 const force=await find('защитное силовое поле',/Силовое поле|силовое поле/i);
 await force.click();
 await page.locator('#hubOfficer').waitFor(); assert.match(await page.locator('#hubOfficer').innerText(),/Защитное силовое поле/i);
 const talent=await find('Кровавое пиршество',/Кровавое пиршество/);await talent.click();
 assert(await page.locator('#etPanel [data-talent-index="6"]').evaluate(x=>x.open));
 const bio=await find('псионический щит',/Псионический щит/);await bio.click();
 assert(await page.locator('#hubBiolab').isVisible());
 const rocket=await find('ракеты самолёта',/Тактическая ракета/);await rocket.click();
 assert.equal(await page.locator('#hubPlane .epJump select').inputValue(),'101449731');
 const prev=await find('мэрия',/Мэрия/);assert(await prev.isVisible());
 assert.deepEqual(errors,[]);
 console.log('Appearance qualification, Island, gear, Titan, Bio, aircraft, and existing search passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
