import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import {checkOrg,submitOrg} from '../extension/spamorg.mjs';
import {plan,submitButton,queueSummary} from '../extension/queue.mjs';

const raw='From: Example <sender@example.invalid>\r\nDate: 1 Jan 2025\r\nSubject: =?UTF-8?B?SGVsbG8=?=\r\n\r\nMessage body ✓\r\n';
const empty='Empty request body. Post the raw message with Content-Type: message/rfc822.';
const respond=(status,data)=>async()=>Response.json(data,{status});

test('check uses only an empty request and requires the exact observed response',async()=>{
 let call;
 global.fetch=async(url,opts)=>{
  call={url,opts};
  return Response.json({success:false,message:empty},{status:400});
 };
 assert.equal((await checkOrg('sample')).ok,true);
 assert.equal(call.url,'https://api.spam.org/v1/report');
 assert.equal(call.opts.method,'POST');
 assert.equal(call.opts.body,'');
 assert.deepEqual(call.opts.headers,{'Content-Type':'message/rfc822',Authorization:'Bearer sample'});
 assert.equal(call.opts.redirect,'error');
 assert.equal(call.opts.credentials,'omit');
 assert.equal(call.opts.cache,'no-store');
 assert.equal(call.opts.referrerPolicy,'no-referrer');
 for(const [status,body] of [[400,{success:true,message:empty}],[400,{success:false,message:'Bad request'}],
  [200,{success:false,message:empty}],[401,{}],[403,{}],[429,{}],[500,{}]]){
  global.fetch=respond(status,body);
  assert.ok(!(await checkOrg('sample')).ok);
 }
 global.fetch=async()=>{throw Error('private')};
 assert.doesNotMatch((await checkOrg('sample')).label,/private/);
});

test('Spam.org receives only its own key, raw source and one fixed reason',async()=>{
 let call;
 global.fetch=async(url,opts)=>{
  call={url,opts};
  return Response.json({success:true,results:{duplicate:false,report_id:'test',hash:'abc'}});
 };
 assert.deepEqual(await submitOrg('org-key',raw),{outcome:'submitted',label:'Submitted'});
 assert.equal(call.url,'https://api.spam.org/v1/report');
 assert.equal(call.opts.method,'POST');
 assert.equal(call.opts.body,raw);
 assert.deepEqual(call.opts.headers,{'Content-Type':'message/rfc822','X-Report-Reason':'Not Subscribed',Authorization:'Bearer org-key'});
 assert.equal(call.opts.credentials,'omit');
 assert.equal(call.opts.cache,'no-store');
 assert.equal(call.opts.redirect,'error');
 assert.equal(call.opts.referrerPolicy,'no-referrer');
 global.fetch=respond(200,{success:true,results:{duplicate:true,hash:'abc'}});
 assert.deepEqual(await submitOrg('org-key',raw),{outcome:'submitted',label:'Already reported'});
});

test('short messages and missing keys never trigger requests',async()=>{
 let calls=0;
 global.fetch=async()=>{calls++;throw Error('unexpected')};
 assert.equal((await submitOrg('key','From: a\nDate: b\n\nshort')).outcome,'rejected');
 assert.equal((await submitOrg('',raw)).outcome,'paused');
 assert.ok(!(await checkOrg('')).ok);
 assert.equal(calls,0);
});

test('non-JSON responses neither validate a key nor confirm a report',async()=>{
 global.fetch=async(url,opts)=>new Response('private',{status:opts.body?200:400});
 const check=await checkOrg('demo');
 assert.ok(!check.ok);
 const report=await submitOrg('demo',raw);
 assert.equal(report.outcome,'uncertain');
 assert.doesNotMatch(check.label+report.label,/private/);
});

test('Spam.org requires a hash for every receipt and an ID for each new report',async()=>{
 const receipt={duplicate:false,report_id:'report',hash:'hash'};
 for(const invalid of [undefined,null,0,123,false,{},['id'],'',' \t ']){
  for(const results of [{...receipt,report_id:invalid},{...receipt,hash:invalid},{duplicate:true,hash:invalid}]){
   global.fetch=respond(200,{success:true,results});
   assert.equal((await submitOrg('demo',raw)).outcome,'uncertain',JSON.stringify(results));
  }
 }
 for(const duplicate of [undefined,0,1,'true','false']){
  global.fetch=respond(200,{success:true,results:{...receipt,duplicate}});
  assert.equal((await submitOrg('demo',raw)).outcome,'uncertain');
 }
});

test('unexpected receipts and errors do not mark success or echo server text',async()=>{
 const receipt={duplicate:false,report_id:'id',hash:'sample'};
 for(const [status,data] of [[200,{success:true}],[200,{success:false,results:receipt}],
  [200,{success:true,results:{duplicate:true}}],[200,{success:true,results:{hash:'sample'}}],
  ...[400,401,403,413,429,500].map(code=>[code,{success:true,results:receipt}])]){
  global.fetch=respond(status,{...data,message:'private'});
  const r=await submitOrg('demo',raw);
  assert.doesNotMatch(r.label,/private/);
  assert.equal(r.outcome,[400,413].includes(status)?'rejected':[401,403,429].includes(status)?'paused':'uncertain');
  if(status===429)assert.equal(r.label,'Rate limited. Retry later.');
  if(status!==200)assert.equal(r.detail,'HTTP '+status);
 }
 global.fetch=async()=>{throw Error('private')};
 assert.match((await submitOrg('demo',raw)).label,/Uncertain/);
});

test('eight messages count once each and only outstanding destinations enter the snapshot',()=>{
 const rows=[
  ...Array.from({length:3},()=>({haus:'submitted',org:'submitted'})),
  ...Array.from({length:2},()=>({haus:'submitted',org:'failed'})),
  {haus:'pending',org:'pending'},{haus:'pending'},{haus:'pending'}
 ].map(reports=>({reports}));
 const batch=plan(rows,{org:{ready:true}});
 assert.deepEqual(batch.counts,{submitted:3,failed:2,pending:3});
 assert.deepEqual(batch.calls.haus,{fresh:3,retry:0,waiting:0,paused:0});
 assert.deepEqual(batch.calls.org,{fresh:1,retry:2,waiting:1,paused:0});
 assert.deepEqual(batch.work.map(item=>item.steps.map(service=>service.slot)),
  [['org'],['org'],['haus','org'],['haus'],['haus']]);
 assert.equal(submitButton(batch,true,false).label,'Submit Reports');
 rows.push({reports:{haus:'pending'}});
 assert.equal(batch.work.length,5);
 assert.equal(plan(rows,{org:{ready:true}}).work.length,6);
});

test('the queue summary counts paused pending and failed second steps only once',()=>{
 const rows=[
  {haus:'submitted',org:'submitted'},{haus:'submitted'},
  {haus:'failed',org:'pending'},{haus:'pending'},
  {haus:'submitted',org:'failed'},{haus:'submitted',org:'pending'}
 ].map(reports=>({reports}));
 assert.deepEqual(queueSummary(plan(rows,{org:{ready:false}})),{text:'2 submitted · 1 failed · 2 paused · 1 pending',tone:'error'});
 assert.deepEqual(queueSummary(plan(rows,{org:{ready:true}})),{text:'2 submitted · 2 failed · 2 pending',tone:'error'});
});
