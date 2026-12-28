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
const recoveringChoices=new Map();
let busy=true,sending=false,blockedService;
const fields=renderServices($);
const controls={};
for(const service of apiServices)controls[service.slot]=keyPanel(service,fields[service.slot],runExclusive);
const panels=Object.values(controls);
const primaryPanel=controls[primary.slot];
const ui=views($,()=>panels.forEach(panel=>panel.resetInput()),onViewChange);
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

async function runExclusive(task){
  if(busy)return;
  busy=true;
  refresh();
  try{return await task()}finally{
    busy=false;
    refreshAvailability();
  }
}

// Only choices in the confirmed batch survive key rejection. A second key
// can fail while the service that opened Settings is being recovered.
function preserveChoices(batch){
  for(const service of optionalServices){
    if(!batch.destinations.includes(service))continue;
    const selected=new WeakSet();
    for(const {row,steps} of batch.work)if(steps.includes(service))selected.add(row);
    recoveringChoices.set(service,selected);
  }
}

function onViewChange(leavingSettings){
  if(leavingSettings){
    if(blockedService&&controls[blockedService.slot].ready())blockedService=null;
    for(const service of recoveringChoices.keys()){
      if(available(service))recoveringChoices.delete(service);
    }
  }
  refresh();
}

function refreshAvailability(){
  for(const service of optionalServices){
    if(available(service))continue;
    const {slot,requires}=service;
    // Losing a key, consent, or access ends recovery for uncommitted choices.
    if(!controls[slot].configured()||!controls[requires.slot].configured())recoveringChoices.delete(service);
    const preserved=recoveringChoices.get(service);
    for(const row of rows){
      if(row.reports[requires.slot]!=='submitted'&&!preserved?.has(row))row.reports[slot]=null;
    }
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
function hasOutstandingWork(batch,{slot,requires}){
  if(!requires)return batch.work.length+batch.paused>0;
  const calls=batch.calls[slot];
  return total(calls)+calls.paused>0;
}

function refresh(changed=rows){
  const availability=optionalAvailability();
  for(const row of changed)cards.get(row).draw({busy,availability});
  const batch=plan(rows,availability);
  if(blockedService&&!hasOutstandingWork(batch,blockedService))blockedService=null;
  messages.update(batch,slot=>controls[slot].ready(),blockedService);
  updateCounts(batch.counts);
  updateControls();
  updateSubmission(batch);
}

function updateCounts(counts){
  $('count').textContent=String(rows.length);
  for(const [name,n] of Object.entries(counts))$(name).textContent=String(n);
  $('empty').hidden=!!rows.length;
}

function updateControls(){
  $('keyToggle').disabled=busy;
  $('done').disabled=busy&&!$('settings').hidden;
  $('clear').disabled=busy||ingestion.importing||!rows.length;
  for(const panel of panels)panel.update(busy);
}

function updateSubmission(batch){
  const button=submitButton(batch,primaryPanel.ready()&&!blockedService,sending);
  const paused=optionalServices.filter(({slot})=>batch.calls[slot].paused);
  if(paused.length)$('reviewTerms').textContent='Review '+paused.map(service=>service.name).join(' and ')+' Settings to resume paused reports';
  $('reviewTerms').hidden=busy||!$('settings').hidden||!batch.paused||!!button.settings;
  $('send').textContent=button.label;
  $('send').disabled=busy||ingestion.importing||button.disabled;
  $('send').onclick=button.settings?configure:submitReports;
}

function configure(){
  if(busy)return;
  const target=blockedService?controls[blockedService.slot]:panels.find(panel=>!panel.ready());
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

function focusIntake(){
  ($('capture').disabled?$('pasteToggle'):$('capture')).focus();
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
  else focusIntake();
}
function onChoose(row,slot,checked){
  const service=optionalServices.find(item=>item.slot===slot);
  if(service&&!busy&&optionalChoice(row,service,available(service)).canChoose){
    if(!checked)recoveringChoices.get(service)?.delete(row);
    row.reports[slot]=checked?'pending':null;
  }
  refresh([row]);
}

function add(raw,input){
  const row=createRow(raw,input);
  const existingRow=findDuplicate(rows,raw,input);
  if(existingRow){
    existingRow.inputs.add(input);
    const view=cards.get(existingRow);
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
  focusIntake();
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
      preserveChoices(batch);
      blockedService=blocked;
      return messages.checkFailed(blocked,reason==='denied'?'Invalid key. Review Settings.':label,detail);
    }
    const message=reason==='access'?blocked.name+' · Check site access.':
      'Enter your '+blocked.name+' key again.';
    notice(message+' No email sent.','error');
    return;
  }
  messages.finish(issues);
}

async function submitReports(){
  // The button is disabled until runExclusive has refreshed the controls.
  if(await runExclusive(confirmAndDeliver)==='cancelled')$('send').focus();
}

async function confirmAndDeliver(){
  // Freeze the exact destinations before confirmation. Later additions are
  // visible immediately, but cannot join an already reviewed batch.
  const batch=plan(rows,optionalAvailability());
  if(ingestion.importing||blockedService||!primaryPanel.ready()||!batch.work.length)return;
  try{
    if(!await confirmBatch($,batch))return 'cancelled';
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
}
refresh();
await Promise.all(panels.map(panel=>panel.init()));
busy=false;
refresh();
if(tab)void ingestion.capture(tab);
