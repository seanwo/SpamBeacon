import {until} from '../chrome.mjs';
import {pause} from '../motion.mjs';
import {demoKeys} from '../overrides/fixtures.mjs';

export const id='setup';
export const name='API key setup';
export const firstUse=true;
export const instructions=`Click the SpamBeacon Demo toolbar icon, accept the disclosure, and open Settings.
Use only these fictional keys:
Spamhaus  ${demoKeys.spamhaus}
Spam.org  ${demoKeys.spamorg}`;

export function acquire({capture,url,mark}){
  mark('open-extension');
  return capture(url);
}

async function configure(page,cursor,service,prefix){
  const field=name=>'#'+(prefix?prefix+name[0].toUpperCase()+name.slice(1):name);
  await cursor.click(page,field('key'));
  await pause(450);
  // Insert the entire fictional key without touching the system clipboard.
  await page.insertText(demoKeys[service]);
  await pause(850);
  await cursor.click(page,field('remember'));
  await pause(700);
  await cursor.click(page,field('save'));
  await until(()=>page.evaluate(`document.querySelector('${field('keyText')}').textContent==='Saved on this device'`),service+' saved');
  await pause(1650);
  await cursor.click(page,field('ok'));
  await pause(1550);
}

export async function afterOpen(page,cursor,{mark}){
  await until(()=>page.evaluate('document.querySelector("#firstUse").open'),'first-use disclosure');
  mark('first-use');
  await pause(3250);
  mark('accept');
  await cursor.click(page,'#agreePrivacy');
  await pause(1800);
  mark('settings');
  await cursor.click(page,'#keyToggle');
  await pause(1800);
  mark('spamhaus');
  await configure(page,cursor,'spamhaus','');
  mark('spamorg');
  await configure(page,cursor,'spamorg','org');
  await until(()=>page.evaluate(`document.querySelectorAll('#keyPanels input:checked').length===4 &&
    document.querySelectorAll('#accessChoices input').length>0 &&
    !document.querySelector('#accessChoices input:checked')`),'saved preferences');
  await pause(1700);
  mark('done');
  await cursor.click(page,'#done');
  await until(()=>page.evaluate(`!document.querySelector('#review').hidden &&
    document.querySelector('#count').textContent==='0'`),'empty review queue');
  mark('ready');
  await pause(3200);
}
