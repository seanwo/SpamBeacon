import {apiServices,complaint,dashboards} from './services.mjs';
import {total} from './queue.mjs';
import {plural} from './feedback.mjs';

export function confirmClear($,count,onConfirm){
  const dialog=$('clearDialog');
  $('clearText').textContent='Clear '+plural(count,'message')+' and retries? Reports stay sent.';
  $('keep').onclick=()=>dialog.close();
  $('clearConfirm').onclick=()=>{
    dialog.close();
    onConfirm(count);
  };
  dialog.showModal();
}

export function confirmBatch($,batch){
  renderBatchSummary($,batch);
  renderServiceCounts($,batch.calls);
  renderDisclosures($,batch.destinations);
  return showConfirmationDialog($);
}

function renderBatchSummary($,batch){
  const messageCount=batch.work.length;
  const retries=batch.destinations.filter(({slot})=>batch.calls[slot].retry);
  const summary=[plural(messageCount,'message')];
  if(batch.retries)summary.push(plural(batch.retries,'retry','retries'));
  if(batch.counts.submitted)summary.push(batch.counts.submitted+' skipped');
  $('confirmText').textContent=summary.join(' · ');
  $('retryWarning').hidden=!retries.length;
  $('retryWarning').textContent=retries.length?'Check '+dashboards(retries)+' before retrying.':'';
}

function renderServiceCounts($,calls){
  const notes=[];
  for(const service of apiServices){
    const {slot,name,requires}=service;
    const counts=calls[slot];
    const active=!!total(counts);
    $(slot+'Line').hidden=!active;
    if(requires)$(slot+'Consent').hidden=!active;
    $(slot+'New').textContent=String(counts.fresh);
    $(slot+'Retry').textContent=String(counts.retry);
    $(slot+'Total').textContent=String(total(counts));
    if(counts.waiting)notes.push(name+' waits for '+requires.name+(counts.retry?' except on retries.':' acceptance.'));
    else if(requires&&counts.retry)notes.push(name+' retries skip '+requires.name+'.');
    if(counts.paused)notes.push(counts.paused+' '+name+' paused. Review Settings.');
  }
  $('dependencies').hidden=!notes.length;
  $('dependencies').textContent=notes.join(' ');
}

function renderDisclosures($,destinations){
  const reasons=destinations.map(service=>service.name+' — '+service.reason);
  $('reasons').textContent=reasons.join('\n');
  $('warning').textContent=$('privacy').textContent;
  const includesOrg=destinations.includes(complaint);
  $('warning').hidden=includesOrg;
  $('orgWarning').hidden=!includesOrg;
}

function showConfirmationDialog($){
  const dialog=$('confirm');
  return new Promise(resolve=>{
    dialog.returnValue='';
    dialog.onclose=()=>resolve(dialog.returnValue==='send');
    $('cancelSend').onclick=()=>dialog.close('cancel');
    $('confirmSend').onclick=()=>dialog.close('send');
    dialog.showModal();
  });
}
