import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import {checkHausKey,lookupHausCategory,submitHaus} from '../extension/spamhaus.mjs';

import {foldedMessage as raw} from './helpers/messages.mjs';


test('exact Spamhaus endpoint, auth, payload, no credential forwarding',async t=>{
 const fetch=t.mock.method(global,'fetch',async()=>Response.json({id:'demo'}));
 const result=await submitHaus('fake',raw,'source-of-spam');
 assert.equal(fetch.mock.callCount(),1);
 const [url,opts]=fetch.mock.calls[0].arguments;
 assert.equal(url,'https://submit.spamhaus.org/portal/api/v1/submissions/add/email');
 assert.equal(opts.method,'POST');
 assert.equal(opts.redirect,'error');
 assert.equal(opts.credentials,'omit');
 assert.equal(opts.cache,'no-store');
 assert.deepEqual(opts.headers,{Authorization:'Bearer fake','Content-Type':'application/json'});
 assert.deepEqual(JSON.parse(opts.body),{threat_type:'source-of-spam',reason:'I received this unsolicited email and suspect it is spam.',source:{object:raw}});
 assert.deepEqual(result,{outcome:'submitted',label:'Submitted'});
});
test('fresh Spamhaus success requires a nonblank string ID and an effective 200',async()=>{
 for(const data of [{},{id:null},{id:123},{id:true},{id:['abc']},{id:{}},{id:''},{id:'  '},{id:'abc',status:500}]){
  global.fetch=async()=>Response.json(data);
  assert.equal((await submitHaus('fake',raw,'spam')).outcome,'uncertain',JSON.stringify(data));
 }
 global.fetch=async()=>Response.json({id:'abc',status:200},{status:403});
 assert.equal((await submitHaus('fake',raw,'spam')).outcome,'paused');
});
test('Spamhaus distinguishes duplicates, message failures, service pauses and uncertain delivery',async()=>{
 for(const [status,outcome,label] of [
  [208,'submitted',/Already reported/],
  [400,'paused',/Rejected/],
  [401,'paused',/Access denied/],
  [403,'paused',/Access denied/],
  [413,'rejected',/Too large/],
  [429,'paused',/Rate limited/],
  [500,'uncertain',/Dashboard/]
 ]){
  global.fetch=async()=>Response.json({},{status});
  const result=await submitHaus('fake',raw,'spam');
  assert.equal(result.outcome,outcome,'HTTP '+status);
  assert.match(result.label,label,'HTTP '+status);
 }
});
test('unexpected or missing responses are never marked as sent',async()=>{
 for(const result of [async()=>new Response('<html>'),async()=>{throw Error()}]){
  global.fetch=result;
  assert.equal((await submitHaus('fake',raw,'source-of-spam')).outcome,'uncertain');
 }
});

test('Spamhaus verifies access with account counts and returns no account data',async t=>{
 const fetch=t.mock.method(global,'fetch',async()=>Response.json({total:7,matched:3}));
 assert.deepEqual(await checkHausKey('synthetic'),{ok:true});
 assert.equal(fetch.mock.callCount(),1);
 const [url,opts]=fetch.mock.calls[0].arguments;
 assert.equal(url,'https://submit.spamhaus.org/portal/api/v1/submissions/count');
 assert.equal(opts.method??'GET','GET');
 assert.deepEqual(opts.headers,{Authorization:'Bearer synthetic'});
 assert.equal(opts.body,undefined);
 assert.equal(opts.credentials,'omit');
 assert.equal(opts.redirect,'error');
 assert.equal(opts.cache,'no-store');
});

test('Spamhaus rejects public categories, malformed counts, and conflicting account responses',async()=>{
 for(const data of [null,{},[{type:'email',code:'spam'}],{total:1},{matched:0},{total:'1',matched:0},
  {total:2,matched:null},{total:0,matched:1},{total:-1,matched:0},{total:5,matched:-1},
  {total:1.5,matched:1},{total:1,matched:0.5},{total:1,matched:1,status:'200'}]){
  global.fetch=async()=>Response.json(data);
  assert.notEqual((await checkHausKey('synthetic')).ok,true);
 }
 global.fetch=async()=>new Response('private');
 const result=await checkHausKey('synthetic');
 assert.notEqual(result.ok,true);
 assert.doesNotMatch(result.label,/private/);
 for(const [http,status] of [[401,200],[403,200],[200,401],[200,403],[429,200],[200,429],[500,200],[202,200]]){
  global.fetch=async()=>Response.json({total:0,matched:0,status,message:'private'},{status:http});
  const check=await checkHausKey('synthetic');
  assert.notEqual(check.ok,true);
  assert.equal(!!check.authorizationDenied,[401,403].includes(http===200?status:http));
  assert.doesNotMatch(check.label,/private/);
  if(http===429||status===429)assert.match(check.label,/Rate limited/);
 }
});

test('category lookup sends the Spamhaus key without cookies or email content',async t=>{
 const fetch=t.mock.method(global,'fetch',async()=>Response.json([{code:'spam',type:'email'},{code:'source-of-spam',type:'ip'}]));
 assert.equal((await lookupHausCategory('fake')).category,'spam');
 assert.equal(fetch.mock.callCount(),1);
 const [url,opts]=fetch.mock.calls[0].arguments;
 assert.equal(url,'https://submit.spamhaus.org/portal/api/v1/lookup/threats-types');
 assert.equal(opts.method??'GET','GET');
 assert.equal(opts.credentials,'omit');
 assert.equal(opts.redirect,'error');
 assert.equal(opts.cache,'no-store');
 assert.deepEqual(opts.headers,{Authorization:'Bearer fake'});
 assert.equal(opts.body,undefined);
});
test('lookup failures never supply a category or expose private diagnostics',async()=>{
 for(const [fetch,label] of [
  [async()=>new Response('<html>private</html>'),/Invalid category response/],
  [async()=>Response.json({message:'private'},{status:429}),/Rate limited/],
  [async()=>{throw Error('private')},/Check connection/]
 ]){
  global.fetch=fetch;
  const result=await lookupHausCategory('fake');
  assert.equal(result.category,undefined);
  assert.match(result.label,label);
  assert.doesNotMatch(result.label,/private/);
 }
});
test('prefer email-specific category and accept documented wildcard',async()=>{
 global.fetch=async()=>Response.json([{code:'source-of-spam',type:'email'},{code:'spam',type:'*'}]);
 assert.equal((await lookupHausCategory('fake')).category,'source-of-spam');
 global.fetch=async()=>Response.json([{code:'source-of-spam',type:'*'}]);
 assert.equal((await lookupHausCategory('fake')).category,'source-of-spam');
});
test('no compatible category means no fallback POST',async()=>{
 for(const value of [[{type:'ip',code:'spam'}],[],{status:401},[{type:'email',code:'phishing'}]]){
  global.fetch=async()=>Response.json(value);
  assert.equal((await lookupHausCategory('fake')).category,undefined);
 }
 let calls=0;
 global.fetch=async()=>{calls++;throw Error('Unexpected request')};
 await assert.rejects(submitHaus('fake',raw,undefined),/category/);
 assert.equal(calls,0);
});
test('400 and 422 rejection hints never display source, token, or arbitrary response text',async()=>{
 for(const [message,pattern,outcome] of [
  ['unable to parse email content',/Source rejected/,'rejected'],
  ['expired message',/Too old/,'rejected'],
  ['size limit exceeded',/Size rejected/,'rejected'],
  ['invalid UTF-8',/Encoding rejected/,'rejected'],
  ['invalid threat_type',/Category rejected/,'paused'],
  ['missing reason',/Reason rejected/,'paused'],
  ['unknown',/Rejected/,'paused']
 ]){
  for(const status of [400,422]){
   let n=0;
   global.fetch=async()=>{n++;return Response.json({message:message+' private@mail.invalid SecretToken '+raw},{status})};
   const r=await submitHaus('SecretToken',raw,'spam');
   assert.match(r.label,pattern);assert.match(r.detail,new RegExp('HTTP '+status));
   assert.doesNotMatch(r.label+r.detail,/private|SecretToken|example.invalid/i);
   assert.equal(n,1);assert.equal(r.outcome,outcome,message);
  }
 }
});
test('JSON API status and HTTP status can differ',async()=>{
 global.fetch=async()=>Response.json({status:400,message:'unable to parse email content'});
 const r=await submitHaus('demo',raw,'spam');
 assert.equal(r.detail,'HTTP 200 / API 400 · spam');
 assert.match(r.label,/Source rejected/);
});
test('handles nested field locations and plain text server errors',async()=>{
 global.fetch=async()=>Response.json({detail:[{loc:['body','threat_type'],msg:'invalid'}]},{status:422});
 assert.match((await submitHaus('demo',raw,'spam')).label,/Category rejected/);
 global.fetch=async()=>new Response('unable to parse email content',{status:400});
 assert.match((await submitHaus('demo',raw,'spam')).label,/Source rejected/);
});

test('an explicit malformed Spamhaus status cannot fall back to HTTP success',async t=>{
 let receipt;
 t.mock.method(global,'fetch',async()=>Response.json(receipt));
 for(const status of [[208],[200],null,false,'','bad','200','208',0,200.5,{}]){
  receipt={id:'receipt',status};
  assert.equal((await submitHaus('fake',raw,'spam')).outcome,'uncertain',JSON.stringify(status));
 }
 receipt={status:208};
 assert.equal((await submitHaus('fake',raw,'spam')).label,'Already reported');
 receipt={id:'receipt',status:200};
 assert.equal((await submitHaus('fake',raw,'spam')).label,'Submitted');
});

test('credential diagnostics block a saved key without treating ordinary HTTP 400 errors as denials',async()=>{
 for(const [message,denied] of [['Invalid API key',true],['API key is invalid',true],
   ['unauthorized',true],['invalid token',true],['API key rate limit exceeded',false],
   ['unable to parse email content',false],['unknown',false]]){
  global.fetch=async()=>Response.json({message},{status:400});
  for(const result of [await submitHaus('fake',raw,'spam'),await checkHausKey('fake')]){
   assert.equal(!!result.authorizationDenied,denied,message);
   assert.notEqual(result.ok,true);
  }
 }
});
