import {until} from '../chrome.mjs';
import {pause} from '../motion.mjs';

export async function acquire({chrome,cursor,inbox,source,capture}){
  await cursor.click(inbox,'button[aria-label="Spam"]');
  await pause(1300);
  await cursor.click(inbox,'.featured .subject');
  await pause(2900);
  await cursor.click(inbox,'#more');
  await pause(1000);
  await cursor.click(inbox,'#original');
  const original=await chrome.page(source);
  await until(()=>original.evaluate('!!document.querySelector("#raw_message_text")?.textContent'),'original');
  await pause(1950);
  return capture(source);
}
