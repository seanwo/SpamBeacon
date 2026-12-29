import {clean,cleanupArgs} from './clean.mjs';
import {chapters,renderChapter} from './compositions/chapters.mjs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromeExecutable,connect,until} from './chrome.mjs';
import {exportMessage} from './scenarios/proton.mjs';
import {prepareDemo} from './prepare.mjs';

const output=fileURLToPath(new URL('./screenshots/',import.meta.url));
const sample=fileURLToPath(new URL('../sample.eml',import.meta.url));

async function viewport(page,width,height,deviceScaleFactor=1){
  await page.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile:false});
}

async function screenshot(page,width,height){
  await page.call('Runtime.evaluate',{expression:`(async()=>{
    await document.fonts.ready;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  })()`,awaitPromise:true});
  const {data}=await page.call('Page.captureScreenshot',{format:'png'});
  const png=Buffer.from(data,'base64');
  if(png.readUInt32BE(16)!==width||png.readUInt32BE(20)!==height)
    throw Error('Unexpected screenshot dimensions. Expected '+width+' × '+height);
  return png;
}

async function openReview(chrome,url){
  await chrome.page(url);
  const worker=await chrome.target('service_worker',u=>u.endsWith('/worker.js'));
  const page=await chrome.openPage(new URL('report.html',worker.url).href);
  // Match the content area of the 520 × 775 Mac popup without its title bar.
  await viewport(page,520,743,2);
  await until(()=>page.evaluate('typeof document.querySelector("#files")?.onchange==="function"'),'file import');
  return page;
}

async function capturePaste(page){
  await page.evaluate("document.querySelector('#pasteToggle').click();true");
  await until(()=>page.evaluate(`
    document.querySelector('#pasteToggle').getAttribute('aria-expanded')==='true' &&
    document.querySelector('#paste').getBoundingClientRect().height>0 &&
    !document.getAnimations().length
  `),'expanded paste panel');
  const capture=await screenshot(page,1040,1486);
  await page.evaluate("document.querySelector('#pasteToggle').click();document.activeElement.blur();true");
  return capture;
}

async function importFiles(page,files){
  const {root}=await page.call('DOM.getDocument');
  const {nodeId}=await page.call('DOM.querySelector',{nodeId:root.nodeId,selector:'#files'});
  await page.call('DOM.setFileInputFiles',{nodeId,files});
}

async function captureQueue(page,file,count){
  await importFiles(page,[file]);
  await until(()=>page.evaluate(`
    document.querySelector('#count').textContent==='${count}' &&
    document.querySelector('#pending').textContent==='${count}' &&
    !document.querySelector('#notice').textContent &&
    !document.querySelector('#list [data-capture]') &&
    !document.querySelector('#send').disabled &&
    document.querySelector('.manualButton')?.disabled===false
  `),`${count} pending and cleared import feedback`);
  return screenshot(page,1040,1486);
}

async function captureConfirmation(page){
  await page.evaluate(`
    document.querySelector('#list .choice input[aria-label*="Spam.org"]').click();
    document.querySelector('#send').click();
    true
  `);
  await until(()=>page.evaluate(`
    document.querySelector('#confirm').open &&
    document.querySelector('#hausTotal').textContent==='2' &&
    document.querySelector('#orgTotal').textContent==='1' &&
    !document.querySelector('#orgWarning').hidden
  `),'confirmation with both destinations and the privacy warning');
  return screenshot(page,1040,1486);
}

async function captureResults(page){
  // Only confirm inside the isolated demo with external connections blocked.
  const isolated=await page.evaluate(`
    chrome.runtime.getManifest().name==='SpamBeacon Demo' &&
    chrome.runtime.getManifest().content_security_policy.extension_pages.includes("connect-src 'none';")
  `);
  if(!isolated)throw Error('Submission results require the offline demo.');
  await page.evaluate("document.querySelector('#confirmSend').click();true");
  await until(()=>page.evaluate(`
    document.querySelector('#submitted').textContent==='2' &&
    document.querySelector('#failed').textContent==='0' &&
    document.querySelector('#send').textContent.trim()==='All Reports Submitted' &&
    [...document.querySelectorAll('#list .badge')].filter(el=>el.textContent==='Submitted').length===3
  `),'two submitted messages and three simulated service receipts');
  return screenshot(page,1040,1486);
}

async function compose(chrome,name,capture){
  const overlay=new URL(`./compositions/${name}.html`,import.meta.url);
  const page=await chrome.openPage(overlay.href);
  await viewport(page,1280,800);
  await page.evaluate(`document.querySelector('.sb-window').src='data:image/png;base64,${capture.toString('base64')}';true`);
  await until(()=>page.evaluate('Array.from(document.images).every(img=>img.complete && img.naturalWidth)'),'overlay images');
  const fits=await page.evaluate(`document.body.scrollWidth===1280 && document.body.scrollHeight===800 &&
    document.querySelector('section').getBoundingClientRect().right<=document.querySelector('.sb-window').getBoundingClientRect().left`);
  if(!fits)throw Error('Check the store composition for overflow or overlap.');
  return screenshot(page,1280,800);
}

const tilesSpec=[['small',440,280],['marquee',1400,560]];
const videos=['tutorial','store'];
const storeNames=['review','add','batch','confirm','results'];
const storePaths=(name,index)=>['raw/'+name+'.png','store/'+String(index+1).padStart(2,'0')+'-'+name+'.png'];
const titlePath=(video,kind)=>'video/'+video+'-'+kind+'.png';
const tilePath=name=>'promo/'+name+'-tile.png';
const chapterPath=asset=>'video/'+asset.file+'.png';

const groups=new Map([
  ['--store',storeNames.flatMap(storePaths)],
  ['--promo',tilesSpec.map(([name])=>tilePath(name))],
  ['--opening',videos.map(video=>titlePath(video,'opening'))],
  ['--closing',videos.map(video=>titlePath(video,'closing'))],
  ['--chapters',[...chapters.map(chapterPath),'video/tutorial-preview.png','video/store-preview.png','video/information-preview.png']]
]);

async function cleanGraphics(args){
  const {scope,dryRun}=cleanupArgs(args);
  if(scope.length>1||scope.length&&!groups.has(scope[0]))throw Error('Choose one graphics group or omit it for all.');
  const names=scope.length?groups.get(scope[0]):[...groups.values()].flat();
  await clean(names.map(name=>'screenshots/'+name),dryRun);
}

async function promoTiles(chrome){
  const page=await chrome.openPage(new URL('./compositions/promo.html',import.meta.url).href);
  if(!await page.evaluate('document.images[0]?.naturalWidth'))throw Error('Missing promotional tile logo.');
  const tiles=[];
  for(const [name,width,height] of tilesSpec){
    await viewport(page,width,height);
    tiles.push([tilePath(name),await screenshot(page,width,height)]);
  }
  return tiles;
}

async function storeScreenshots(chrome,demo){
  const page=await openReview(chrome,demo.url);
  const add=await capturePaste(page);
  const review=await captureQueue(page,sample,1);
  const voucher=join(dirname(demo.profile),'voucher.eml');
  writeFileSync(voucher,exportMessage);
  const batch=await captureQueue(page,voucher,2);
  const confirm=await captureConfirmation(page);
  const results=await captureResults(page);
  const images=[];
  const captures={review,add,batch,confirm,results};
  for(const [index,name] of storeNames.entries()){
    const [raw,store]=storePaths(name,index);
    images.push([raw,captures[name]],[store,await compose(chrome,name,captures[name])]);
  }
  return images;
}

async function titleCards(chrome,kind){
  const page=await chrome.openPage(new URL('./compositions/opening.html',import.meta.url).href);
  await viewport(page,1920,1080);
  if(!await page.evaluate('document.images[0]?.naturalWidth'))throw Error('Missing title card logo.');
  const images=[];
  for(const video of videos){
    const hash=kind==='closing'?video+'-closing':video;
    await page.evaluate(`location.hash='${hash}'`);
    images.push([titlePath(video,kind),await screenshot(page,1920,1080)]);
  }
  return images;
}

async function chapterArt(chrome){
  const page=await chrome.openPage(new URL('./compositions/chapters.html',import.meta.url).href);
  await viewport(page,1920,1080);
  await page.call('Emulation.setDefaultBackgroundColorOverride',{color:{r:0,g:0,b:0,a:0}});
  if(!await page.evaluate('document.images[0]?.naturalWidth'))throw Error('Missing chapter logo.');
  const images=[];
  for(const asset of chapters){
    if(!await page.evaluate(`(${renderChapter})(${JSON.stringify(asset)})`))
      throw Error('Check text fit for '+asset.file);
    const png=await screenshot(page,1920,1080);
    if(asset.overlay && png[25]!==6)throw Error('Missing alpha channel for '+asset.file);
    images.push([chapterPath(asset),png]);
  }
  return images;
}

async function generate(mode){
  const executable=chromeExecutable();
  const demo=await prepareDemo({id:'review',background:'setup'},{marketing:true});
  try{
    const browser=spawn(executable,[...demo.args,'--headless=new','--remote-debugging-pipe',
      '--user-data-dir='+demo.profile,demo.url],
      {stdio:['ignore','ignore','ignore','pipe','pipe']});
    const closed=once(browser,'close');
    try{
      const chrome=connect(browser);
      const images=[];
      if(mode==='--store')images.push(...await storeScreenshots(chrome,demo));
      if(mode==='--opening'||mode==='--closing')images.push(...await titleCards(chrome,mode.slice(2)));
      else if(mode==='--chapters')images.push(...await chapterArt(chrome));
      else images.push(...await promoTiles(chrome));
      for(const [name,data] of images){
        const file=join(output,name);
        mkdirSync(dirname(file),{recursive:true});
        writeFileSync(file,data);
        console.log('Saved',file);
      }
    }finally{
      browser.kill();
      await closed;
    }
  }finally{demo.close()}
}

const args=process.argv.slice(2);
if(args.includes('--clean')){
  try{await cleanGraphics(args)}
  catch(error){console.error(error.message);process.exitCode=1}
}else if(args.length<=1&&groups.has(args[0]??'--store'))await generate(args[0]??'--store');
else{
  console.log(`Usage: node demo/screenshots.mjs [--store | --promo | --opening | --closing | --chapters] [--clean [--dry-run]]
  --clean  Remove only the selected group, or all generated graphics if omitted.
           Store cleanup includes raw captures and leaves promotional tiles intact.
  --dry-run  Preview cleanup without deleting files.
  --store  Render five store screenshots, clean captures, and both promotional tiles (default).
  --promo  Render only the small (440 × 280) and marquee (1400 × 560) tiles.
  --opening  Render the tutorial and store opening cards (1920 × 1080).
  --closing  Render the tutorial and store closing cards (1920 × 1080).
  --chapters  Render 12 tutorial cards, one store card, and seven transparent overlays.`);
  if(args.length!==1||!['--help','-h'].includes(args[0]))process.exitCode=1;
}
