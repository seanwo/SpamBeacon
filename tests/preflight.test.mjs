import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import {apiServices,primary,complaint} from '../extension/services.mjs';
import {sendBatch} from '../extension/delivery.mjs';
import {createRow,findDuplicate,plan} from '../extension/queue.mjs';
import {setupStorage} from './helpers/storage-mock.mjs';
import {checkHausKey,lookupHausCategory,submitHaus} from '../extension/spamhaus.mjs';
import {checkOrg,submitOrg} from '../extension/spamorg.mjs';

test('each API check and submission uses a fresh 30-second timeout and treats expiry safely',async t=>{
  const signals=[];
  const timeout=t.mock.method(AbortSignal,'timeout',()=>AbortSignal.abort(new DOMException('Expired','TimeoutError')));
  const fetch=t.mock.method(global,'fetch',async(url,{signal})=>{
    signals.push(signal);
    signal.throwIfAborted();
    throw Error('Expected a timeout');
  });
  const raw='From: sender@example.invalid\r\nDate: 1 Jan 2026\r\n\r\n'+'a'.repeat(100);
  assert.notEqual((await checkHausKey('fake')).ok,true);
  assert.equal((await lookupHausCategory('fake')).category,undefined);
  assert.equal((await submitHaus('fake',raw,'spam')).outcome,'uncertain');
  assert.notEqual((await checkOrg('fake')).ok,true);
  assert.equal((await submitOrg('fake',raw)).outcome,'uncertain');
  assert.equal(fetch.mock.callCount(),5);
  assert.deepEqual(timeout.mock.calls.map(call=>call.arguments),[[30000],[30000],[30000],[30000],[30000]]);
  assert.equal(new Set(signals).size,5);
  signals.forEach((signal,i)=>assert.equal(signal,timeout.mock.calls[i].result));
});

test('both APIs validate the original without decoding display headers',async t=>{
  const raw='From: sender@example.invalid\r\nDate: 1 Jan 2026\r\nSubject: =?UTF-8?B?SGVsbG8=?=\r\n\r\nSynthetic message for delivery.';
  const decode=t.mock.method(global,'atob');
  const fetch=t.mock.method(global,'fetch',async()=>Response.json({id:'receipt',success:true,results:{duplicate:true,hash:'abc'}}));
  const incomplete=raw.split('\r\n\r\n')[0];
  await assert.rejects(submitHaus('fake',incomplete,'spam'),/Complete original/);
  await assert.rejects(submitOrg('fake',incomplete),/Complete original/);
  assert.equal(fetch.mock.callCount(),0);
  assert.equal((await submitHaus('fake',raw,'source-of-spam')).outcome,'submitted');
  assert.equal((await submitOrg('fake',raw)).outcome,'submitted');
  assert.equal(decode.mock.callCount(),0);
  assert.equal(createRow(raw,'paste').subject,'Hello');
  assert.equal(decode.mock.callCount(),1);
});

function setupDelivery(){
  const state=setupStorage();
  chrome.permissions={contains:async access=>access===primary.access||access===complaint.access};
  return state;
}

test('a confirmed batch validates and delivers without a document or Settings controller',async t=>{
  const {session}=setupDelivery();
  session.apiKey='synthetic-key';
  const row=createRow('From: sender@example.invalid\nDate: 1 Jan 2026\n\nSynthetic message','paste');
  const calls=[];
  t.mock.method(global,'fetch',async(url,options)=>{
    calls.push([url,options.headers.Authorization,options.body]);
    if(url.endsWith('/submissions/count'))return Response.json({total:0,matched:0});
    if(url.endsWith('/lookup/threats-types'))return Response.json([{type:'email',code:'spam'}]);
    return Response.json({id:'synthetic-receipt'});
  });
  const result=await sendBatch(plan([row]),{
    start(){calls.push('start')}
  });
  assert.deepEqual(result,{issues:[]});
  assert.equal(row.reports.haus,'submitted');
  assert.equal(calls.length,4);
  assert.deepEqual(calls[0],['https://submit.spamhaus.org/portal/api/v1/submissions/count','Bearer synthetic-key',undefined]);
  assert.equal(calls[1],'start');
  assert.deepEqual(calls[2],['https://submit.spamhaus.org/portal/api/v1/lookup/threats-types','Bearer synthetic-key',undefined]);
  assert.equal(calls[3][0],'https://submit.spamhaus.org/portal/api/v1/submissions/add/email');
  assert.equal(calls[3][1],'Bearer synthetic-key');
  assert.equal(JSON.parse(calls[3][2]).source.object,row.raw);
});

test('a queue entry preserves the original and retries only the failed service without any UI',async t=>{
  const {session}=setupDelivery();
  session.apiKey='synthetic-primary';
  session.spamorgApiKey='synthetic-secondary';
  const raw='From: sender@example.invalid\r\nDate: 1 Jan 2026\r\nSubject: Local example\r\n\r\nSynthetic content for a two-service test.';
  const row=createRow(raw,'capture');
  assert.ok(Object.isFrozen(row));
  assert.throws(()=>{row.raw='replacement'},TypeError);
  row.reports.org='pending';
  const calls=[];
  t.mock.method(global,'fetch',async(url,opts)=>{
    if(url.endsWith('/submissions/count'))return Response.json({total:0,matched:0});
    if(url.endsWith('/lookup/threats-types'))return Response.json([{type:'email',code:'spam'}]);
    if(url.endsWith('/add/email')){
      calls.push(['primary',JSON.parse(opts.body).source.object]);
      return Response.json({id:'receipt'});
    }
    if(opts.body==='')return Response.json({success:false,message:'Empty request body. Post the raw message with Content-Type: message/rfc822.'},{status:400});
    calls.push(['secondary',opts.body]);
    if(calls.length===2)return Response.json({},{status:400});
    return Response.json({success:true,results:{duplicate:false,report_id:'receipt',hash:'hash'}});
  });
  await sendBatch(plan([row],{org:{ready:true}}));
  assert.equal(row.reports.haus,'submitted');
  assert.equal(row.reports.org,'failed');
  assert.equal(row.reports.results.org.outcome,'rejected');
  const duplicate=findDuplicate([row],raw.replaceAll('\r\n','\n'),'paste');
  assert.equal(duplicate,row);
  duplicate.inputs.add('paste');
  await sendBatch(plan([row],{org:{ready:true}}));
  assert.equal(row.reports.org,'submitted');
  assert.equal(row.reports.inFlight,null);
  assert.deepEqual(calls,[['primary',raw],['secondary',raw],['secondary',raw]]);
  assert.deepEqual(structuredClone(row),row);
});

const example='From: sender@example.invalid\nDate: 1 Jan 2026\n\nSynthetic message for testing the confirmed service list.';

test('a primary-only registry plans and delivers without optional or manual controls',async()=>{
  const {session}=setupDelivery();
  session.apiKey='primary-only';
  const calls=[];
  const services=[{...primary,slot:'required',check:async()=>({ok:true}),prepare:key=>({send:raw=>{
    calls.push([key,raw]);
    return {outcome:'submitted'};
  }})}];
  const row=createRow(example,'file',services);
  const batch=plan([row],{},services);
  assert.deepEqual(row.reports,{required:'pending',inFlight:null,results:{}});
  assert.deepEqual(Object.keys(batch.calls),['required']);
  assert.deepEqual(apiServices,[primary,complaint]);
  const standard=createRow(example,'file');
  assert.deepEqual(Object.keys(plan([standard]).calls),['haus','org']);
  assert.deepEqual(await sendBatch(batch),{issues:[]});
  assert.deepEqual(calls,[['primary-only',example]]);
  assert.equal(plan([row],{},services).counts.submitted,1);
});

test('renamed service slots preserve dependencies, credential isolation, and independent retries',async()=>{
  const {session}=setupDelivery();
  session.apiKey='first-key';
  session.spamorgApiKey='second-key';
  const calls=[];
  function prepare(key){
    return {send:raw=>{
      calls.push([key,raw]);
      if(calls.length===1)return {outcome:'rejected'};
      if(calls.length===3)throw Error('private');
      return {outcome:'submitted'};
    }};
  }
  const first={...primary,slot:'first',check:async()=>({ok:true}),prepare};
  const second={...complaint,slot:'second',requires:first,check:async()=>({ok:true}),prepare,name:'Example',dashboardTitle:'History'};
  const services=[first,second];
  const row=createRow(example,'paste',services);
  row.reports.second='pending';
  const availability={second:{ready:true}};
  await sendBatch(plan([row],availability,services));
  assert.equal(row.reports.first,'failed');
  assert.equal(row.reports.second,'pending');
  assert.deepEqual(calls,[['first-key',example]]);
  const {issues}=await sendBatch(plan([row],availability,services));
  assert.equal(issues[0].text,'Example · Uncertain. Check History first.');
  assert.equal(row.reports.second,'failed');
  assert.equal(plan([row],{},services).summary.paused,1);
  const retry=plan([row],availability,services);
  assert.equal(retry.calls.first.fresh,0);
  assert.equal(retry.calls.second.retry,1);
  delete session.apiKey;
  assert.deepEqual(await sendBatch(retry),{blocked:first,reason:'key'});
  session.apiKey='first-key';
  await sendBatch(plan([row],availability,services));
  assert.deepEqual(calls.map(([key])=>key),['first-key','first-key','second-key','second-key']);
  assert.equal(plan([row],{},services).counts.submitted,1);
});

test('a choice added after planning cannot join the confirmed destinations',async t=>{
  const {session}=setupDelivery();
  session.apiKey='synthetic';
  const row=createRow(example,'paste');
  const batch=plan([row],{org:{ready:true}});
  row.reports.org='pending';
  const calls=[];
  t.mock.method(global,'fetch',async url=>{
    calls.push(url);
    if(url.endsWith('/submissions/count'))return Response.json({total:0,matched:0});
    return url.endsWith('/lookup/threats-types')?Response.json([{type:'email',code:'spam'}]):Response.json({id:'receipt'});
  });
  assert.deepEqual(await sendBatch(batch),{issues:[]});
  assert.deepEqual(calls,[
    'https://submit.spamhaus.org/portal/api/v1/submissions/count',
    'https://submit.spamhaus.org/portal/api/v1/lookup/threats-types',
    'https://submit.spamhaus.org/portal/api/v1/submissions/add/email'
  ]);
  assert.equal(row.reports.org,'pending');
});

test('repeat comparisons reuse normalized originals only while their rows are queued',t=>{
  const row=createRow(example,'file');
  const variant=example.replaceAll('\n','\r\n');
  const replace=String.prototype.replace;
  let normalizations=0;
  t.mock.method(String.prototype,'replace',function(...args){
    if(this===example)normalizations++;
    return replace.apply(this,args);
  });
  assert.equal(findDuplicate([row],variant,'paste'),row);
  const first=normalizations;
  assert.ok(first>0);
  assert.equal(findDuplicate([row],variant,'paste'),row);
  assert.equal(normalizations,first);
  assert.equal(findDuplicate([],variant,'paste'),undefined);
});

test('a stored denial blocks a previously planned batch before any network request',async()=>{
  const {session}=setupDelivery();
  const row=createRow(example,'paste');
  const batch=plan([row]);
  session.apiKey={apiKey:'synthetic',denied:true};
  assert.deepEqual(await sendBatch(batch),{blocked:primary,reason:'denied'});
  assert.equal(row.reports.haus,'pending');
});
