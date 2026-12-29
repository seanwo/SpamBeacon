import {until} from '../chrome.mjs';
import {tabCloseButton} from '../frame.mjs';
import {pause} from '../motion.mjs';
import * as gmail from './gmail.mjs';

export const id='paste';
export const name='Paste source';
export const background=gmail.id;
export const startTab=gmail.originalPath;
export const instructions='Original Message → Copy to clipboard → close Original Message to return to Inbox → SpamBeacon Demo toolbar icon → Paste source → ⌘V. Leave the message pending.';

export async function beforePlayback({chrome,url}){
  const original=await chrome.page(new URL(startTab,url).href);
  await original.call('Page.bringToFront');
  await until(()=>original.evaluate(`
    document.visibilityState==='visible' && document.hasFocus() &&
    document.readyState==='complete' && !!document.querySelector('#raw_message_text')?.textContent
  `),'Gmail original in front');
  // Let Chrome finish painting the selected tab before the recorder starts.
  await pause(450);
}

async function copyOriginal(original,cursor){
  // Keep playback isolated from the Mac clipboard, including its existing contents.
  await original.evaluate('navigator.clipboard.writeText=async text=>{window.demoCopy=text};true');
  await cursor.click(original,'#copy');
  return until(()=>original.evaluate(`
    document.querySelector('#copy').textContent==='Copied!' &&
    window.demoCopy===document.querySelector('#raw_message_text').textContent && window.demoCopy
  `),'complete fictional original copied');
}

async function pasteOriginal(page,cursor,text,mark){
  await until(()=>page.evaluate(`
    document.querySelector('#count')?.textContent==='0' &&
    document.querySelector('#pasteToggle')?.onclick!=null
  `),'empty review queue');
  await pause(1850);
  mark('open-paste');
  await cursor.click(page,'#pasteToggle');
  await until(()=>page.evaluate('document.activeElement.id==="paste"'),'focused Paste source field');
  await pause(2200);
  mark('paste');
  await page.evaluate(`(()=>{
    const clipboardData=new DataTransfer();
    clipboardData.setData('text/plain',${JSON.stringify(text)});
    document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
  })()`);
}

export async function acquire({mark,chrome,inbox,url,cursor,capture,tree,frame}){
  const original=await chrome.page(new URL(startTab,url).href);
  mark('copy');
  const text=await copyOriginal(original,cursor);
  await pause(1400);
  mark('close-original');
  await cursor.move(tabCloseButton(tree,frame,'Original Message'));
  await pause(220);
  await original.call('Page.close');
  await until(()=>inbox.evaluate('document.hasFocus()'),'Gmail inbox in front');
  await pause(1550);
  mark('open-extension');
  const page=await capture(url);
  await pasteOriginal(page,cursor,text,mark);
  return page;
}

export async function afterOpen(page,cursor,{mark}){
  await until(()=>page.evaluate(`
    document.querySelector('#pastePanel').hidden &&
    document.querySelector('#notice').textContent.includes('Message added') &&
    document.querySelector('#count').textContent==='1' &&
    document.querySelector('#pending').textContent==='1'
  `),'one pasted message pending');
  mark('queued');
  await pause(5000);
}
