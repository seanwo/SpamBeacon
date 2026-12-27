import {apiServices} from './services.mjs';
import {inspect} from './core.mjs';

// Only ingestion history and delivery state can change after acceptance.
// The original and its display fields stay independent of the card lifecycle.
export function createRow(raw,input,services=apiServices){
  const reports={inFlight:null,results:{}};
  for(const {slot,requires} of services)reports[slot]=requires?null:'pending';
  return Object.freeze({
    ...inspect(raw),
    inputs:new Set([input]),
    reports
  });
}

// Compare temporary strings only. Webmail, the clipboard and .eml files
// can represent line breaks and header continuations differently.
function multipartMarker(headers){
  const type=headers.match(/^content-type:[ \t]*multipart\/[^\n]*/im)?.[0];
  const boundary=type?.match(/;[ \t]*boundary[ \t]*=[ \t]*(?:"([^"]+)"|([^; \t]+))/i);
  return boundary?'--'+(boundary[1]||boundary[2]):null;
}

// Collapse formatting whitespace outside quoted values such as MIME filenames.
function comparisonHeaders(headers){
  return headers.replace(/\n[ \t\u00a0]+/g,' ')
    .replace(/"(?:\\[^\n]|[^"\\\n])*"?|[ \t]+/g,part=>part.startsWith('"')?part:' ');
}

function comparisonSource(raw){
  const text=raw.replace(/\r\n?/g,'\n').trimEnd();
  const split=text.indexOf('\n\n');
  if(split<0)return text;
  const headers=comparisonHeaders(text.slice(0,split));
  const marker=multipartMarker(headers);
  if(!marker)return headers+text.slice(split);

  // A folded attachment header may be pasted with spaces instead of a tab.
  // Only unfold headers after a declared MIME boundary, never the part payload.
  const lines=text.slice(split+2).split('\n'),markers=[marker];
  const result=[headers,''];
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    result.push(line);
    if(!markers.length)continue;
    if(line===markers.at(-1)+'--'){markers.pop();continue}
    if(line!==markers.at(-1))continue;
    const start=i+1;
    let end=start;
    while(end<lines.length&&/^(?:[\w-]+:|[ \t\u00a0])/.test(lines[end]))end++;
    if(end===start||lines[end]!=='')continue;
    const part=comparisonHeaders(lines.slice(start,end).join('\n'));
    result.push(part,'');
    const nested=multipartMarker(part);
    if(nested)markers.push(nested);
    i=end;
  }
  return result.join('\n');
}

// A frozen row owns its original for its lifetime. Weak keys let removed rows
// and their comparison strings be collected without a separate cleanup path.
const comparisons=new WeakMap();

export function findDuplicate(rows,raw,input){
  if(!rows.length)return;
  const exact=rows.find(row=>row.raw===raw);
  if(exact)return exact;
  const source=comparisonSource(raw);
  // Outlook's clipboard can substitute a regular space for a nonbreaking
  // space. Allow that one-for-one difference only between Capture and Paste.
  const alternateInput=input==='capture'?'paste':input==='paste'?'capture':null;
  const clipboard=alternateInput&&source.replaceAll('\u00a0',' ');
  let alternate;
  for(const row of rows){
    let cachedComparison=comparisons.get(row);
    if(!cachedComparison){
      cachedComparison={source:comparisonSource(row.raw)};
      comparisons.set(row,cachedComparison);
    }
    if(cachedComparison.source===source)return row;
    if(alternateInput&&row.inputs.has(alternateInput)&&!alternate){
      cachedComparison.clipboard??=cachedComparison.source.replaceAll('\u00a0',' ');
      if(cachedComparison.clipboard===clipboard)alternate=row;
    }
  }
  return alternate;
}

// Acceptance locks the choice but still permits delivery of an eligible retry.
export function optionalChoice(row,{slot,requires,minimum=0},ready){
  const tooSmall=row.bytes<minimum;
  const locked=row.reports[requires.slot]==='submitted';
  const enabled=ready&&!tooSmall;
  // A selected complaint can still be withdrawn while its key needs attention.
  const canChoose=!locked&&(enabled||!!row.reports[slot]);
  return {tooSmall,locked,enabled,canChoose};
}

// Count messages once, even if several selected destinations have failed.
export function status({reports},services=apiServices){
  let state='submitted';
  for(const {slot} of services){
    if(reports[slot]==='failed')return 'failed';
    if(reports[slot]==='pending')state='pending';
  }
  return state;
}

// A paused second step still has a pending or failed state for retry planning.
// Count it only once in the result shown after delivery.
export function queueSummary({summary:counts}){
  if(!counts.failed&&!counts.pending&&!counts.paused){
    return {text:'All reports submitted.',tone:'ok'};
  }
  const text=Object.entries(counts).filter(([,n])=>n).map(([label,n])=>n+' '+label).join(' · ');
  return {text,tone:counts.failed?'error':''};
}

// A service pause cannot block a retry whose prerequisite already succeeded.
export function eligible(row,{slot,requires},paused){
  return !paused[slot]&&row.reports[slot]!=='submitted'&&
    (!requires||row.reports[requires.slot]==='submitted');
}

export const total=counts=>counts.fresh+counts.retry;

export function plan(rows,availability={},services=apiServices){
  const work=[];
  const counts={pending:0,submitted:0,failed:0};
  const summary={submitted:0,failed:0,paused:0,pending:0};
  const calls={};
  for(const {slot} of services)calls[slot]={fresh:0,retry:0,waiting:0,paused:0};
  let paused=0,retries=0;
  for(const row of rows){
    const {reports}=row;
    const state=status(row,services);
    counts[state]++;
    const steps=[];
    for(const service of services){
      const {slot,requires}=service;
      const current=reports[slot];
      if(!current||current==='submitted')continue;
      if(requires&&!availability[slot]?.ready){
        calls[slot].paused++;
        paused++;
        continue;
      }
      if(requires&&reports[requires.slot]!=='submitted')calls[slot].waiting++;
      calls[slot][current==='failed'?'retry':'fresh']++;
      steps.push(service);
    }
    summary[state!=='submitted'&&!steps.length?'paused':state]++;
    if(!steps.length)continue;
    if(steps.some(({slot})=>reports[slot]==='failed'))retries++;
    work.push({row,steps});
  }
  const destinations=services.filter(({slot})=>total(calls[slot]));
  return {work,counts,summary,calls,destinations,paused,retries};
}

export function submitButton(batch,batchReady,sending){
  if(sending)return {label:'Submitting…',disabled:true};
  if(batch.work.length&&batchReady)return {label:'Submit Reports',disabled:false};
  if(!batch.work.length&&!batch.paused&&batch.counts.submitted)return {label:'All Reports Submitted',disabled:true};
  if(!batchReady||batch.paused)return {label:'Review Settings',disabled:false,settings:true};
  return {label:'Submit Reports',disabled:true};
}
