import {until} from '../chrome.mjs';
import {pause} from '../motion.mjs';

export const id='outlook';
export const name='Outlook';
export const originalPath='/index.html?source';
export const pathPattern='^/index[.]html$';
export const instructions='Junk Email → Rewards Desk → … → View → View message source → SpamBeacon Demo toolbar icon';

export async function acquire({mark,cursor,inbox,source,capture}){
  mark('open-spam');
  await cursor.click(inbox,'#junk');
  await pause(1300);
  mark('open-message');
  await cursor.click(inbox,'#featured .subject');
  await pause(2650);
  mark('open-menu');
  await cursor.click(inbox,'#more');
  await pause(1000);
  mark('show-original');
  await cursor.click(inbox,'#view');
  await pause(800);
  await cursor.click(inbox,'#showSource');
  await until(()=>inbox.evaluate('document.querySelector("dialog").open && location.search==="?source"'),'Outlook message source');
  mark('source-visible');
  await pause(1950);
  mark('capture');
  return capture(source);
}
