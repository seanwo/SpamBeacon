import {dashboards} from './services.mjs';
import {eligible} from './queue.mjs';
import {readKey} from './keys.mjs';

function requiredServices(destinations){
  // A completed prerequisite still needs valid credentials for dependent retries.
  const required=new Set();
  for(const service of destinations){
    if(service.requires)required.add(service.requires);
    required.add(service);
  }
  return required;
}

// Resolve every key and site grant before making any provider request.
async function loadBatchCredentials(required){
  const keys={};
  for(const service of required){
    const {slot,id,access}=service;
    const {apiKey,denied}=await readKey(id);
    if(denied)return {blocked:service,reason:'denied'};
    if(!apiKey)return {blocked:service,reason:'key'};
    if(access&&!await chrome.permissions.contains(access))return {blocked:service,reason:'access'};
    keys[slot]=apiKey;
  }
  return {keys};
}

async function verifyBatchCredentials(required,keys,{onPrepare,onAuthorizationDenied}){
  for(const service of required){
    onPrepare?.('Checking '+service.name+' API key…');
    const result=await service.check(keys[service.slot]);
    if(result.ok===true)continue;
    if(result.authorizationDenied){
      await onAuthorizationDenied?.(service);
      return {blocked:service,reason:'denied',detail:result.detail};
    }
    return {blocked:service,reason:'unverified',label:result.label,detail:result.detail};
  }
  return {keys};
}

async function checkBatchAccess(destinations,callbacks){
  const required=requiredServices(destinations);
  const access=await loadBatchCredentials(required);
  if(access.blocked)return access;
  return verifyBatchCredentials(required,access.keys,callbacks);
}

async function pauseService(delivery,service,{label,detail,authorizationDenied,outcome},failedRow){
  const {work,started,paused}=delivery;
  // Scope the warning to the failed call and the remaining work it paused.
  const affected=new Set();
  if(failedRow)affected.add(failedRow);
  for(const item of work.slice(started)){
    if(item.steps.includes(service))affected.add(item.row);
  }
  if(authorizationDenied){
    await delivery.onAuthorizationDenied?.(service);
    if(failedRow)label='Check or replace your key in Settings.';
  }
  paused[service.slot]={label,detail,affected,authorizationDenied,uncertain:outcome==='uncertain'};
  delivery.work=work.filter(({row,steps},index)=>index<started||steps.some(step=>eligible(row,step,paused)));
}

async function prepareSenders(delivery,destinations,keys,onPrepare){
  const senders={};
  for(const service of destinations){
    const {slot,preparationLabel}=service;
    if(!delivery.work.some(item=>item.steps.includes(service)))continue;
    if(preparationLabel)onPrepare?.(preparationLabel);
    const prepared=await service.prepare(keys[slot]);
    if(prepared.send)senders[slot]=prepared.send;
    else await pauseService(delivery,service,prepared);
  }
  return senders;
}

async function submitOnce(service,send,raw){
  try{return await send(raw)}
  catch{return {outcome:'uncertain',label:'Uncertain. Check '+dashboards([service])+' first.'}}
}

async function deliverStep(row,service,send,onChange){
  const {reports}=row,{slot}=service;
  reports.inFlight=slot;
  delete reports.results[slot];
  let result;
  try{
    onChange?.(row);
    result=await submitOnce(service,send,row.raw);
  }finally{reports.inFlight=null}
  reports[slot]=result.outcome==='submitted'?'submitted':'failed';
  reports.results[slot]=result;
  onChange?.(row);
  return result;
}

async function deliverRows(delivery,senders,{progress,onChange,onAccessLost}){
  if(delivery.work.length)progress?.(0,delivery.work.length);
  while(delivery.started<delivery.work.length){
    if(delivery.started)await new Promise(resolve=>setTimeout(resolve,1000));
    const {row,steps}=delivery.work[delivery.started++];
    for(const service of steps){
      if(!eligible(row,service,delivery.paused))continue;
      if(service.optionalAccess&&!await chrome.permissions.contains(service.access).catch(()=>false)){
        onAccessLost?.(service);
        await pauseService(delivery,service,{label:'Site access lost. Run Check API.'},row);
        continue;
      }
      const result=await deliverStep(row,service,senders[service.slot],onChange);
      if(result.outcome!=='submitted'&&result.outcome!=='rejected'){
        await pauseService(delivery,service,result,row);
      }
    }
    progress?.(delivery.started,delivery.work.length);
  }
}

function deliveryIssues({paused,started},destinations){
  const issues=[];
  for(const {slot,name,dashboardTitle} of destinations){
    if(!paused[slot])continue;
    const {label}=paused[slot];
    issues.push({slot,...paused[slot],dashboardTitle,text:name+' · '+label+(!started?' No email sent.':'')});
  }
  return issues;
}

// Keep keys and prepared senders local to this confirmed batch.
export async function sendBatch(batch,callbacks={}){
  const access=await checkBatchAccess(batch.destinations,callbacks);
  if(access.blocked)return access;
  callbacks.start?.();
  const delivery={work:batch.work,started:0,paused:{},onAuthorizationDenied:callbacks.onAuthorizationDenied};
  const senders=await prepareSenders(delivery,batch.destinations,access.keys,callbacks.onPrepare);
  await deliverRows(delivery,senders,callbacks);
  return {issues:deliveryIssues(delivery,batch.destinations)};
}
