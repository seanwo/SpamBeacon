import {until} from '../chrome.mjs';
import {pause} from '../motion.mjs';

export const id='batch';
export const name='Batch reporting';
export const background='setup';
export const instructions='Click the SpamBeacon Demo toolbar icon → review the queue → select Spam.org for the first and third messages → Submit Reports → Confirm Submission → Dashboard. All reports are simulated.';

function original(sender,mailbox,subject,body){
  return [
    'From: '+sender+' <'+mailbox+'@example.invalid>',
    'To: Alex Jordan <alex@example.invalid>',
    'Date: Mon, 21 Dec 2026 09:15:00 -0600',
    'Message-ID: <'+mailbox+'-demo@example.invalid>',
    'Subject: '+subject,
    'Content-Type: text/plain; charset=UTF-8',
    '',body,'','Fictional demonstration message. Do not submit.'
  ].join('\n');
}

export const messages=[
  original('Rewards Center','offers','Last chance to claim your $500 gift card',
    'Your reward expires at midnight. Claim your gift card today!'),
  original('Delivery Notifications','dispatch','Your package is awaiting delivery',
    'Pay the redelivery fee today to release your parcel.'),
  original('Vacation Club','travel',"You've won a luxury vacation",
    'Confirm your reservation before midnight to collect your prize.')
];

export async function beforePlayback({capture,url}){
  const page=await capture(url);
  await until(()=>page.evaluate(`
    document.querySelector('#pending').textContent==='3' &&
    document.querySelectorAll('#list .choice input:enabled:not(:checked)').length===3 &&
    !document.querySelector('#send').disabled && !document.querySelector('#list [data-capture]') &&
    !document.querySelector('#notice').textContent
  `),'three pending messages ready for review');
  return page;
}

async function scrollToCard(page,index){
  await page.evaluate(`document.querySelectorAll('#list article')[${index}].scrollIntoView({block:'start',behavior:'smooth'});true`);
  await until(()=>page.evaluate(`(()=>{
    const list=document.querySelector('#list');
    const target=Math.min(list.children[${index}].offsetTop,list.scrollHeight-list.clientHeight);
    return Math.abs(list.scrollTop-target)<2;
  })()`),'scroll to message '+(index+1));
}

async function selectDestinations(page,cursor,mark){
  mark('review');
  await cursor.click(page,'#list article:first-child summary');
  await pause(2800);
  await cursor.click(page,'#list article:first-child summary');
  await pause(850);
  mark('select-services');
  await cursor.click(page,'#list article:first-child .choice input');
  await pause(1450);
  await scrollToCard(page,1);
  await pause(1800);
  await scrollToCard(page,2);
  await pause(900);
  mark('select-last');
  await cursor.click(page,'#list article:last-child .choice input');
  await pause(1400);
}

async function submitBatch(page,cursor,mark){
  mark('confirm');
  await cursor.click(page,'#send');
  await until(()=>page.evaluate(`
    document.querySelector('#confirm').open &&
    document.querySelector('#hausTotal').textContent==='3' &&
    document.querySelector('#orgTotal').textContent==='2' &&
    !document.querySelector('#orgWarning').hidden
  `),'three Spamhaus and two Spam.org reports');
  await pause(6000);
  mark('submit');
  await cursor.click(page,'#confirmSend');
  await until(()=>page.evaluate(`
    document.querySelector('#send').textContent.trim()==='All Reports Submitted' &&
    document.querySelector('#submitted').textContent==='3' &&
    document.querySelector('#pending').textContent==='0' &&
    document.querySelector('#failed').textContent==='0' &&
    [...document.querySelectorAll('#list .badge')].filter(el=>el.textContent==='Submitted').length===5
  `),'five successful simulated reports',16000);
}

async function showResults(page,cursor,mark){
  mark('results');
  await pause(3400);
  await scrollToCard(page,1);
  await pause(1800);
  await scrollToCard(page,2);
  await pause(1700);
  mark('dashboard');
  await cursor.click(page,'#dashToggle');
  for(const link of ['#dashboard','#dashMenu a:last-child']){
    await cursor.hover(page,link);
    await pause(1300);
  }
  await cursor.click(page,'#dashToggle');
  await scrollToCard(page,0);
  mark('overview');
  await pause(3200);
}

export async function afterOpen(page,cursor,{mark}){
  await pause(900);
  await selectDestinations(page,cursor,mark);
  await submitBatch(page,cursor,mark);
  await showResults(page,cursor,mark);
}
