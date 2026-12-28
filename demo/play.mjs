import {recordTake} from './record.mjs';
import {connect,until} from './chrome.mjs';
import {recordingFrame,toolbarIcon} from './frame.mjs';
import {pointer,pause} from './motion.mjs';

async function reviewAndSubmit(page,cursor){
  await until(()=>page.evaluate('document.querySelector(".manualButton")?.disabled===false'),'enabled SpamCop button');
  await until(()=>page.evaluate('document.querySelector("#count")?.textContent==="1"'),'one captured message');
  await pause(2300);
  await cursor.click(page,'#list summary');
  await pause(1750);
  await cursor.click(page,'#list summary');
  await pause(850);
  await cursor.click(page,'#list input[type=checkbox]');
  await pause(1650);
  await cursor.click(page,'#send');
  await pause(4100);
  await cursor.click(page,'#confirmSend');
  await until(()=>page.evaluate('document.querySelector("#send").textContent==="All Reports Submitted" && document.querySelectorAll("#list .submitted").length>=2'),'both simulated submissions');
  await pause(3200);
}

export async function play(browser,demo,helper,recording){
  const chrome=connect(browser);
  const cursor=pointer(helper);
  browser.once('exit',cursor.close);
  try{
    const inbox=await chrome.page(demo.url);
    const worker=await chrome.target('service_worker',url=>url.endsWith('/worker.js'));
    const frame=await recordingFrame(inbox);
    const icon=toolbarIcon(await chrome.toolbarTree(),frame);
    if(icon.y>=frame.contentTop||icon.y<frame.contentTop-50||icon.x<frame.left||icon.x>frame.left+frame.width)
      throw Error('Unexpected toolbar location.');
    console.log('Keep the mouse still. Ctrl+C stops the demo.');
    await cursor.move({x:frame.left+390,y:frame.contentTop+235});
    async function capture(source){
      await cursor.move(icon);
      return chrome.capture(source,new URL(worker.url).hostname);
    }
    const context={chrome,cursor,inbox,url:demo.url,source:demo.originalURL,capture};
    const initialReview=await demo.scenario.beforePlayback?.(context);
    async function walkthrough(){
      await pause(2100);
      const review=initialReview??await demo.scenario.acquire(context);
      await demo.scenario.importFile?.(review,cursor);
      const finish=demo.scenario.afterOpen??reviewAndSubmit;
      await finish(review,cursor,context);
    }
    if(recording)await recordTake(browser,frame,demo.scenario,walkthrough);
    else await walkthrough();
    console.log(demo.scenario.name+' playback complete. Closing the demo.');
  }finally{cursor.close()}
}
