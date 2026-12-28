import {until} from '../chrome.mjs';
import {pause} from '../motion.mjs';

export const id='spamcop';
export const name='SpamCop';
export const background='setup';
export const instructions='Click the SpamBeacon Demo toolbar icon → Prepare SpamCop → Process Spam → review the recipient → Send Spam Report(s) Now. All steps are local.';

export async function beforePlayback({capture,url}){
  const review=await capture(url);
  await until(()=>review.evaluate('document.querySelector(".manualButton")?.disabled===false && document.querySelector("#count").textContent==="1"'),'queued SpamCop demo message');
  await pause(3300);
  return review;
}

export async function afterOpen(review,cursor,{chrome}){
  const url=await review.evaluate('chrome.runtime.getURL("spamcop/spamcop.html")');
  await cursor.click(review,'.manualButton');
  const page=await chrome.page(url);
  await until(()=>page.evaluate('!!document.querySelector("#spam")?.value'),'prefilled message');
  await pause(2800);
  await cursor.click(page,'#process');
  await until(()=>page.evaluate('!document.querySelector("#delay").hidden'),'processing delay');
  await until(()=>page.evaluate('!document.querySelector("#review").hidden'),'recipient review',12000);
  await pause(5200);
  await cursor.click(page,'#send');
  await until(()=>page.evaluate('!document.querySelector("#result").hidden && !document.querySelector("#spam").value'),'simulated receipt');
  await pause(3700);
}
