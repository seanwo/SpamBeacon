import {apiServices,optionalServices,primary,dashboards} from './services.mjs';
import {renderServices} from './service-ui.mjs';
import {sendBatch} from './delivery.mjs';
import {createCard} from './cards.mjs';
import {feedback} from './feedback.mjs';
import {createRow,findDuplicate,optionalChoice,plan,total,status as messageStatus,submitButton} from './queue.mjs';
import {keyPanel} from './settings.mjs';
import {requireConsent} from './consent.mjs';
import {ingestionControls} from './ingestion.mjs';
import {confirmBatch,confirmClear} from './confirmation.mjs';
import {deliveryProgress} from './progress.mjs';
import {setupAbout,views} from './views.mjs';

const $ = id => document.getElementById(id);
// Install no capture, paste, drop, or settings handlers until the user agrees.
const tab=Number(location.hash.slice(1));
history.replaceState(null,'',location.pathname);
await requireConsent($);
setupAbout($);

const rows = [];
const cards=new WeakMap();
let busy=true,sending=false,blockedCheck;
const fields=renderServices($);
const controls={};
for(const service of apiServices)controls[service.slot]=keyPanel(service,fields[service.slot],run);
const panels=Object.values(controls);
const primaryPanel=controls[primary.slot];
const ui=views($,()=>panels.forEach(panel=>panel.resetInput()),refresh);
const available=({slot,requires})=>controls[requires.slot].ready()&&controls[slot].ready();
const messages=feedback($);
const {notice}=messages;
const progress=deliveryProgress($);
const ingestion=ingestionControls($,{ui,add,messages,onImportChange:()=>refresh([])});

chrome.permissions.onRemoved.addListener(({origins=[]})=>{
  for(const {slot,access,optionalAccess} of apiServices){
    if(!optionalAccess||!access.origins.some(origin=>origins.includes(origin)))continue;
    controls[slot].invalidate('access');
    if(!busy)refreshAvailability();
  }
});

async function run(task){
  if(busy)return;
  busy=true;
  refresh();
  try{await task()}finally{
    busy=false;
    refreshAvailability();
  }
}
function refreshAvailability(){
  // Losing access clears only uncommitted choices. Accepted rows keep their retries.
  for(const service of optionalServices){
    if(available(service))continue;
    // Keep confirmed choices during key recovery unless consent, access, or a key is lost.
    if(blockedCheck&&[service,service.requires].includes(blockedCheck)&&
      controls[service.slot].configured()&&controls[service.requires.slot].configured())continue;
    for(const row of rows)if(row.reports[service.requires.slot]!=='submitted')row.reports[service.slot]=null;
  }
  refresh();
}
function optionalAvailability(){
  const availability={};
  for(const service of optionalServices){
    const hasKeys=controls[service.requires.slot].hasKey()&&controls[service.slot].hasKey();
    availability[service.slot]={ready:available(service),hasKeys};
  }
  return availability;
}
function refresh(changed=rows){
  const availability=optionalAvailability();
  for(const row of changed)cards.get(row).draw({busy,availability});
  const batch=plan(rows,availability);
  if(blockedCheck){
    const {slot,requires}=blockedCheck;
    const calls=batch.calls[slot];
    const outstanding=requires?total(calls)+calls.paused:batch.work.length+batch.paused;
    if(!outstanding||(!$('settings').hidden&&controls[slot].ready()))blockedCheck=null;
  }
  messages.update(batch,slot=>controls[slot].ready(),blockedCheck);
  $('count').textContent=String(rows.length);
  for(const [name,n] of Object.entries(batch.counts))$(name).textContent=String(n);
  $('empty').hidden=!!rows.length;
  $('keyToggle').disabled=busy;
  $('done').disabled=busy&&!$('settings').hidden;
  $('clear').disabled=busy||ingestion.importing||!rows.length;
  for(const panel of panels)panel.update(busy);
  const button=submitButton(batch,primaryPanel.ready()&&!blockedCheck,sending);
  const paused=optionalServices.filter(({slot})=>batch.calls[slot].paused);
  if(paused.length)$('reviewTerms').textContent='Review '+paused.map(service=>service.name).join(' and ')+' Settings to resume paused reports';
  $('reviewTerms').hidden=busy||!$('settings').hidden||!batch.paused||!!button.settings;
  $('send').textContent=button.label;
  $('send').disabled=busy||ingestion.importing||button.disabled;
  $('send').onclick=button.settings?configure:submitReports;
}

function configure(){
  if(busy)return;
  const target=blockedCheck?controls[blockedCheck.slot]:panels.find(panel=>!panel.ready());
  if($('settings').hidden)ui.settings();
  target?.focus();
}
$('reviewTerms').onclick=configure;

function dispose(row){
  cards.get(row).dispose();
  cards.delete(row);
}

function focusCard(row){
  const {card}=cards.get(row);
  card.focus({preventScroll:true});
  card.scrollIntoView({block:'nearest'});
}

function onRemove(row){
  const index=rows.indexOf(row);
  if(busy||index<0)return;
  dispose(row);
  rows.splice(index,1);
  messages.removed(row);
  refresh([]);
  const target=rows[index]??rows[index-1];
  if(target)focusCard(target);
  else ($('capture').disabled?$('pasteToggle'):$('capture')).focus();
}
function onChoose(row,slot,checked){
  const service=optionalServices.find(item=>item.slot===slot);
  if(service&&!busy&&optionalChoice(row,service,available(service)).canChoose){
    row.reports[slot]=checked?'pending':null;
  }
  refresh([row]);
}

function add(raw,input){
  const row=createRow(raw,input);
  const prior=findDuplicate(rows,raw,input);
  if(prior){
    prior.inputs.add(input);
    const view=cards.get(prior);
    if(!$('review').hidden)$('list').scrollTop=view.card.offsetTop;
    view.highlight('duplicate');
    return 'duplicate';
  }
  const view=createCard(row,{ui,configure,onChoose,onRemove,showsError:messages.showsError});
  cards.set(row,view);
  rows.unshift(row);
  $('list').prepend(view.card);
  if(!$('review').hidden)$('list').scrollTop=0;
  refresh([row]);
  view.highlight('added');
  return 'added';
}

for(const state of ['pending','submitted','failed']){
  $('jump'+state).onclick=()=>{
    const row=rows.find(item=>messageStatus(item)===state);
    if(row)focusCard(row);
  };
}
$('clear').onclick=()=>{
  if(busy||ingestion.importing||!rows.length)return;
  confirmClear($,rows.length,clearQueue);
};
function clearQueue(clearCount){
  if(busy||ingestion.importing)return;
  if(clearCount!==rows.length){notice('Queue changed. Review before clearing.');return}
  for(const row of rows)dispose(row);
  rows.length=0;
  ingestion.clearPaste();
  messages.reset();
  refresh();
}

async function deliver(batch){
  const {blocked,reason,label,detail,issues}=await sendBatch(batch,{
    start(){
      sending=true;
      messages.reset();
      refresh([]);
    },
    onAuthorizationDenied:service=>controls[service.slot].rejectKey(),
    onAccessLost:service=>controls[service.slot].invalidate('access'),
    onChange:row=>refresh([row]),onPrepare:progress.prepare,progress:progress.update
  });
  if(blocked){
    if(reason!=='unverified')controls[blocked.slot].invalidate(reason);
    if(reason==='denied'||reason==='unverified'){
      blockedCheck=blocked;
      return messages.checkFailed(blocked,reason==='denied'?'Invalid key. Review Settings.':label,detail);
    }
    const message=reason==='access'?blocked.name+' · Check site access.':
      'Enter your '+blocked.name+' key again.';
    notice(message+' No email sent.','error');
    return;
  }
  messages.finish(issues);
}

const submitReports=()=>run(async()=>{
  // Freeze the exact destinations before confirmation. Later additions are
  // visible immediately, but cannot join an already reviewed batch.
  const batch=plan(rows,optionalAvailability());
  if(ingestion.importing||blockedCheck||!primaryPanel.ready()||!batch.work.length)return;
  try{
    if(!await confirmBatch($,batch))return;
    await deliver(batch);
  }catch{
    if(sending){
      const affected=new Set(batch.work.map(item=>item.row).filter(row=>messageStatus(row)!=='submitted'));
      const text='Interrupted. Check '+dashboards(batch.destinations)+' before retrying.';
      messages.finish([{text,affected}]);
    }else notice('Could not prepare submission. No email sent.','error');
  }finally{
    sending=false;
    progress.reset();
  }
});
refresh();
await Promise.all(panels.map(panel=>panel.init()));
busy=false;
refresh();
if(tab)void ingestion.capture(tab);
