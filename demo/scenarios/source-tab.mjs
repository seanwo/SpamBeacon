import {until} from '../chrome.mjs';
import {pause} from '../motion.mjs';

export async function acquire({mark,chrome,cursor,inbox,source,capture}){
  mark('open-spam');
  await cursor.click(inbox,'button[aria-label="Spam"]');
  await pause(1300);
  mark('open-message');
  await cursor.click(inbox,'.featured .subject');
  await pause(2900);
  mark('open-menu');
  await cursor.click(inbox,'#more');
  await pause(1000);
  mark('show-original');
  await cursor.click(inbox,'#original');
  const original=await chrome.page(source);
  await until(()=>original.evaluate('!!document.querySelector("#raw_message_text")?.textContent'),'original');
  mark('source-visible');
  await pause(1950);
  mark('capture');
  return capture(source);
}
