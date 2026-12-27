import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import {validateRequest} from './helpers/api-mock.mjs';
import {setupStorage} from './helpers/storage-mock.mjs';
import {browserEvent} from './helpers/browser-mock.mjs';
import {skipBatchWait} from './helpers/timing.mjs';
import {ready,original} from './helpers/window.mjs';

test('mock APIs reject unknown routes, wrong methods, crossed keys, and unsafe request options',()=>{
  const keys={haus:'first',org:'second'};
  const count='https://submit.spamhaus.org/portal/api/v1/submissions/count';
  const options={headers:{Authorization:'Bearer first'},credentials:'omit',redirect:'error',cache:'no-store',signal:new AbortController().signal};
  assert.equal(validateRequest(count,options,keys).action,'count');
  for(const url of ['https://example.invalid/submissions/count',count+'?extra',count+'/other']){
    assert.throws(()=>validateRequest(url,options,keys));
  }
  for(const change of [{method:'DELETE'},{headers:{}},{headers:{Authorization:'Bearer second'}},
    {credentials:'include'},{redirect:'follow'},{cache:'default'},{signal:undefined},{body:'unexpected'}]){
    assert.throws(()=>validateRequest(count,{...options,...change},keys));
  }
  const submit='https://submit.spamhaus.org/portal/api/v1/submissions/add/email';
  const payload={threat_type:'spam',reason:'I received this unsolicited email and suspect it is spam.',source:{object:original('Example')}};
  const post={...options,method:'POST',headers:{...options.headers,'Content-Type':'application/json'},body:JSON.stringify(payload)};
  assert.equal(validateRequest(submit,post,keys).raw,payload.source.object);
  for(const change of [{reason:'wrong'},{source:{object:'incomplete'}},{threat_type:'wrong'},{extra:true}]){
    assert.throws(()=>validateRequest(submit,{...post,body:JSON.stringify({...payload,...change})},keys));
  }
  const org='https://api.spam.org/v1/report';
  const headers={Authorization:'Bearer second','Content-Type':'message/rfc822'};
  const check={...options,headers,method:'POST',body:'',referrerPolicy:'no-referrer'};
  const report={...check,body:original('Complaint'),headers:{...headers,'X-Report-Reason':'Not Subscribed'}};
  assert.equal(validateRequest(org,check,keys).action,'orgCheck');
  assert.equal(validateRequest(org,report,keys).action,'orgReport');
  for(const change of [{method:'GET'},{body:undefined},{body:report.body},{headers:report.headers},
    {referrerPolicy:undefined},{headers:{...headers,Authorization:'Bearer first'}}]){
    assert.throws(()=>validateRequest(org,{...check,...change},keys));
  }
});

test('mock storage snapshots inputs, isolates reads, and applies writes and removals asynchronously',async()=>{
  const state=setupStorage();
  for(const name of ['session','local']){
    const area=chrome.storage[name];
    const input={item:{denied:true}};
    const pending=area.set(input);
    input.item.denied=false;
    assert.equal(state[name].item,undefined);
    await pending;
    const result=await area.get('item');
    assert.equal(result.item.denied,true);
    result.item.denied=false;
    assert.equal((await area.get('item')).item.denied,true);
    const removal=area.remove('item');
    assert.ok(state[name].item);
    await removal;
    assert.deepEqual(await area.get('item'),{});
  }
});

test('mock elements move between parents, detach on text replacement, and track classes',async()=>{
  const {els}=await ready();
  const first=document.createElement('div'),second=document.createElement('div');
  const child=document.createElement('span');
  child.textContent='child';
  first.append(child);
  first.append(' text');
  assert.equal(first.textContent,'child text');
  second.prepend(child);
  assert.equal(first.contains(child),false);
  assert.equal(child.parentElement,second);
  second.textContent='changed';
  assert.equal(child.parentElement,null);
  assert.equal(second.children.length,0);
  first.append(child);
  child.remove();
  assert.equal(first.contains(child),false);
  assert.equal(els.fileToggle.classList.toggle('over',true),true);
  assert.equal(els.fileToggle.classList.contains('over'),true);
  assert.equal(els.fileToggle.classList.toggle('over'),false);
  assert.equal(els.fileToggle.classList.contains('over'),false);
});

test('mock focus respects hidden panels and repeated key checks replace the status icon',async()=>{
  const {els}=await ready();
  els.capture.focus();
  els.check.focus();
  assert.equal(document.activeElement,els.capture);
  els.keyToggle.click();
  els.check.focus();
  assert.equal(document.activeElement,els.check);
  els.save.focus();
  assert.equal(document.activeElement,els.check);
  await els.check.click();
  const icon=els.checkStatus.children[0];
  await els.check.click();
  assert.equal(icon.parentElement,null);
  assert.equal(els.checkStatus.children.length,1);
});

test('skipping batch waits keeps pacing asynchronous and leaves the feedback clock alone',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  skipBatchWait(t);
  const calls=[];
  setTimeout(()=>calls.push('feedback'),3000);
  const paced=new Promise(resolve=>setTimeout(()=>{calls.push('batch');resolve()},1000));
  assert.deepEqual(calls,[]);
  await paced;
  assert.deepEqual(calls,['batch']);
  t.mock.timers.tick(2999);
  assert.deepEqual(calls,['batch']);
  t.mock.timers.tick(1);
  assert.deepEqual(calls,['batch','feedback']);
});

test('browser events keep separate listeners and await asynchronous updates',async()=>{
  const added=browserEvent(),removed=browserEvent(),seen=[];
  const record=async value=>{await Promise.resolve();seen.push(value)};
  added.addListener(record);
  removed.addListener(record);
  added.addListener(value=>seen.push(value+' now'));
  await added.emit('grant');
  assert.deepEqual(seen,['grant now','grant']);
  added.removeListener(record);
  await added.emit('next');
  await removed.emit('revoke');
  assert.deepEqual(seen,['grant now','grant','next now','revoke']);
});
