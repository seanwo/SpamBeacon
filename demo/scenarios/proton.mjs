import {until} from '../chrome.mjs';
import {pause} from '../motion.mjs';
import {offer} from '../proton/offer.js';

export const id='proton';
export const name='Proton Mail';
export const instructions='Spam → Prize Center → … → Export → Save → SpamBeacon Demo toolbar icon → Import .eml → Choose files → email.eml → Open';
export const exportMessage=[
  'Received: from relay.example.invalid (192.0.2.37) by mail.example.invalid with ESMTP; Wed, 8 Jul 2026 12:10:00 +0000',
  'Date: Wed, 8 Jul 2026 12:10:00 +0000',
  'Message-ID: <award-785@example.invalid>',
  'From: '+offer.sender+' <'+offer.address+'>',
  'To: '+offer.recipient,
  'Subject: '+offer.subject,
  'MIME-Version: 1.0',
  'Content-Type: text/plain; charset=UTF-8',
  '',offer.headline,'',offer.body,'',offer.action,''
].join('\r\n');

export async function acquire({cursor,inbox,capture,url}){
  await cursor.click(inbox,'#spam');
  await pause(1300);
  await cursor.click(inbox,'.featured .subject');
  await pause(2700);
  await cursor.click(inbox,'#more');
  await pause(1100);
  await cursor.click(inbox,'#export');
  await pause(1800);
  await cursor.click(inbox,'#save');
  await until(()=>inbox.evaluate('document.querySelector("#saved").hidden===false'),'saved email.eml');
  await pause(1400);
  return capture(url);
}

export async function importFile(page,cursor){
  await until(()=>page.evaluate('document.querySelector("#count").textContent==="0"'),'empty queue');
  for(const selector of ['#fileToggle','#choose','#emlRow','#openFile']){
    await pause(1000);
    await cursor.click(page,selector);
  }
}
