import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import {source,ready,launch,find,counts,orgControls,checkbox,assertOrgOutcome,original,addOrg,enableOrg} from './helpers/window.mjs';

test('lost Spamhaus access blocks all requests and retains the key for recovery',async t=>{
  const ctx=await ready(),{els}=ctx;
  await enableOrg(ctx);
  const card=addOrg(ctx,'Check primary access');
  const requests=t.mock.method(global,'fetch');
  const pending=els.send.click();
  ctx.deniedOrigin='https://submit.spamhaus.org/*';
  els.confirmSend.click();
  await pending;
  assert.equal(requests.mock.callCount(),0);
  assert.match(els.notice.textContent,/Spamhaus.*site access.*No email sent/);
  assert.equal(checkbox(card).checked,false);
  assert.equal(els.send.textContent,'Review Settings');
  els.send.click();
  assert.match(els.keyInfo.textContent,/submit\.spamhaus\.org/);
  assert.equal(document.activeElement,els.check);
  await els.check.click();
  assert.equal(requests.mock.callCount(),0);
  assert.equal(ctx.state.session.apiKey,'demo');
  assert.deepEqual(ctx.permissions,[{origins:['https://api.spam.org/*']}]);
  ctx.deniedOrigin=null;
  await els.check.click();
  els.done.click();
  assert.equal(requests.mock.callCount(),1);
  assert.equal(ctx.posts.length,0);
  await ctx.send();
  assert.deepEqual(ctx.posts,[original('Check primary access')]);
  assert.deepEqual(ctx.orgPosts,[]);
});

test('losing Spam.org access or either session key during confirmation blocks all requests',async t=>{
  for(const loss of ['access','apiKey','spamorgApiKey']){
    const ctx=await ready(),{els}=ctx;
    await enableOrg(ctx);
    const card=addOrg(ctx,'Check again');
    const requests=t.mock.method(global,'fetch');
    const pending=els.send.click();
    assert.equal(els.confirm.open,true);
    if(loss==='access')ctx.deniedOrigin='https://api.spam.org/*';
    else delete ctx.state.session[loss];
    els.confirmSend.click();
    await pending;
    assert.equal(requests.mock.callCount(),0,loss);
    assert.deepEqual(ctx.permissions,[{origins:['https://api.spam.org/*']}]);
    assert.match(els.notice.textContent,/No email sent/);
    counts(els,1,1,0,0);
    assert.equal(checkbox(card).checked,false);
    assert.equal(checkbox(card).disabled,true);
    els.keyToggle.click();
    if(loss==='access'){
      assert.match(els.orgKeyInfo.textContent,/api\.spam\.org/);
      assert.equal(els.orgCheck.hidden,false);
    }else{
      const status=loss==='apiKey'?els.keyText:els.orgKeyText;
      assert.equal(status.textContent,'Not configured');
    }
    requests.mock.restore();
  }
});

test('an aborted credential read after confirmation sends nothing and requires a new confirmation',async t=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('Keep queued');
  const requests=t.mock.method(global,'fetch');
  ctx.state.abortRead=true;
  await ctx.send();
  assert.equal(els.notice.textContent,'Could not prepare submission. No email sent.');
  assert.equal(els.send.disabled,false);
  counts(els,1,1,0,0);
  ctx.state.abortRead=false;
  await ctx.send(false);
  assert.equal(requests.mock.callCount(),0);
  await ctx.send();
  assert.deepEqual(ctx.posts,[source('Keep queued')]);
});

test('a denied Spam.org recheck directs users to Check API and allows explicit recovery',async()=>{
  const ctx=await ready(),{els}=ctx;
  await enableOrg(ctx);
  const card=addOrg(ctx,'Lost access');
  els.keyToggle.click();
  ctx.deniedOrigin='https://api.spam.org/*';
  await els.orgCheck.click();
  els.done.click();
  assert.equal(ctx.orgChecks.length,1);
  assert.equal(checkbox(card).disabled,true);
  assert.equal(checkbox(card).checked,false);
  const {config}=orgControls(card);
  assert.equal(config.hidden,false);
  config.click();
  assert.equal(document.activeElement,els.orgCheck);
  ctx.deniedOrigin=null;
  await els.orgCheck.click();
  assert.equal(ctx.orgChecks.length,2);
  assert.equal(checkbox(card).disabled,false);
  assert.equal(checkbox(card).checked,false);
  assert.deepEqual(ctx.orgPosts,[]);
});

test('revoking Spam.org access clears choices and only Check API restores saved-key access',async()=>{
  const ctx=await ready(),{els}=ctx;
  await enableOrg(ctx);
  const box=checkbox(addOrg(ctx,'Revoke'));
  const access={origins:['https://api.spam.org/*']};
  await chrome.permissions.remove(access);
  await ctx.onRemoved(access);
  assert.equal(box.checked,false);
  assert.equal(box.disabled,true);
  assert.deepEqual(ctx.permissions,[access]);
  assert.equal(ctx.state.session.spamorgApiKey,'org-only');
  els.keyToggle.click();
  await els.orgCheck.click();
  assert.deepEqual(ctx.permissions,[access,access]);
  assert.equal(box.disabled,false);
  assert.equal(box.checked,false);
  assert.deepEqual(ctx.orgPosts,[]);
});

test('access lost after Spamhaus acceptance pauses Spam.org until recheck and confirmation',async t=>{
  const ctx=await ready(),{els}=ctx;
  await enableOrg(ctx);
  addOrg(ctx,'Mid-batch');
  const fetch=global.fetch;
  t.mock.method(global,'fetch',async(url,options)=>{
    const result=await fetch(url,options);
    if(url.endsWith('/add/email'))ctx.state.grants.delete('https://api.spam.org/*');
    return result;
  });
  await ctx.send();
  assert.equal(ctx.posts.length,1);
  assert.deepEqual(ctx.orgPosts,[]);
  assert.equal(ctx.permissions.length,1);
  assert.equal(els.send.textContent,'Review Settings');
  els.keyToggle.click();
  await els.orgCheck.click();
  els.done.click();
  await ctx.send(false);
  assert.deepEqual(ctx.orgPosts,[]);
  await ctx.send();
  assert.equal(ctx.posts.length,1);
  assert.equal(ctx.orgPosts.length,1);
});

test('permission errors leave Spam.org drafts unsaved and invalid keys never prompt',async()=>{
  const ctx=await ready(),{els}=ctx;
  els.orgKey.value='invalid key';
  els.orgKey.oninput();
  await els.orgSave.click();
  assert.deepEqual(ctx.permissions,[]);
  chrome.permissions.request=async()=>{throw Error('private')};
  await enableOrg(ctx);
  assert.match(els.orgKeyInfo.textContent,/api\.spam\.org/);
  assert.doesNotMatch(els.orgKeyInfo.textContent,/private/);
  assert.deepEqual(ctx.orgChecks,[]);
  assert.equal(ctx.state.session.spamorgApiKey,undefined);
});

test('declining Spam.org access blocks only Spam.org without sending credentials',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.deniedOrigin='https://api.spam.org/*';
  await enableOrg(ctx);
  assert.equal(els.orgCheck.hidden,true);
  assert.equal(ctx.orgChecks.length,0);
  assert.deepEqual(ctx.permissions,[{origins:['https://api.spam.org/*']}]);
  assert.match(els.orgKeyInfo.textContent,/api\.spam\.org/);
  assert.equal(ctx.orgPosts.length,0);
  assert.equal(ctx.state.session.spamorgApiKey,undefined);
  ctx.add('Spamhaus only');
  await ctx.send();
  assert.equal(ctx.posts.length,1);
});

test('delivery denial immediately supersedes a successful check and survives its timer',async t=>{
  const ctx=await ready(),{els}=ctx;
  t.mock.timers.enable({apis:['setTimeout']});
  await els.check.click();
  assert.equal(els.checkStatus.textContent,'Check passed');
  t.mock.timers.tick(1000);
  ctx.add('Local only');
  ctx.denied=true;
  await ctx.send();
  assert.match(els.notice.textContent,/Invalid key/);
  assert.deepEqual(ctx.posts,[]);
  assert.equal(els.keyText.textContent,'Key invalid');
  assert.equal(els.keyText.hidden,false);
  assert.equal(els.checkStatus.hidden,true);
  t.mock.timers.tick(2000);
  assert.equal(els.keyText.textContent,'Key invalid');
  assert.equal(els.checkStatus.hidden,true);
  assert.equal(els.keyText.hidden,false);
  assert.equal(els.lookup.textContent,'');
  assert.equal(els.dismissKey.hidden,true);
  ctx.denied=false;
  assert.equal(els.send.textContent,'Review Settings');
  els.send.click();
  assert.equal(document.activeElement,els.check);
  await els.check.click();
  els.done.click();
  assert.deepEqual(ctx.posts,[]);
  assert.doesNotMatch(els.notice.textContent,/Invalid key/);
  await ctx.send();
  assert.equal(ctx.posts.length,1);
  assert.equal(els.lookup.textContent,'');
  assert.equal(els.lookup.hidden,true);
});

test('preflight leaves a draft and its validation error alone while using the saved key',async t=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('Saved credentials');
  els.key.value='invalid draft';
  els.key.oninput();
  await els.save.click();
  const error=els.lookup.textContent;
  assert.match(error,/Paste only the API key/);
  const requests=t.mock.method(global,'fetch');
  await ctx.send();
  assert.deepEqual(requests.mock.calls.map(c=>c.arguments[1].headers.Authorization),['Bearer demo','Bearer demo','Bearer demo']);
  assert.equal(els.key.value,'invalid draft');
  assert.equal(els.lookup.textContent,error);
  assert.equal(els.keyInfo.textContent,'');
});

async function recoverPrimaryWithDeniedComplaint(ctx,denyComplaintFirst){
  const {els}=ctx;
  const card=addOrg(ctx,'Recover both keys');
  ctx.denied=true;
  await ctx.send();
  els.send.click();
  ctx.denied=false;
  ctx.orgCheckStatus=401;
  if(denyComplaintFirst)await els.orgCheck.click();
  await els.check.click();
  if(!denyComplaintFirst)await els.orgCheck.click();
  els.done.click();
  assert.equal(checkbox(card).checked,true);
  return checkbox(card);
}

for(const order of ['before','after']){
  test('cancellation preserves a complaint denied '+order+' Spamhaus recovery',async()=>{
    const ctx=await ready(),{els}=ctx;
    await enableOrg(ctx);
    const choice=await recoverPrimaryWithDeniedComplaint(ctx,order==='before');
    await ctx.send(false);
    assert.equal(els.orgTotal.textContent,'0');
    assert.match(els.dependencies.textContent,/Spam.org paused/);
    assert.equal(choice.checked,true);
    els.keyToggle.click();
    ctx.orgCheckStatus=0;
    await els.orgCheck.click();
    els.done.click();
    assert.equal(choice.checked,true);
    await ctx.send(false);
    assert.equal(els.orgTotal.textContent,'1');
    assert.equal(els.orgWarning.hidden,false);
    assert.deepEqual(ctx.posts,[]);
    assert.deepEqual(ctx.orgPosts,[]);
    await ctx.send();
    assert.deepEqual(ctx.posts,[original('Recover both keys')]);
    assert.deepEqual(ctx.orgPosts.map(post=>post.body),ctx.posts);
  });
}

test('a complaint withdrawn during key recovery stays withdrawn after a successful check',async()=>{
  const ctx=await ready(),{els}=ctx;
  await enableOrg(ctx);
  const choice=await recoverPrimaryWithDeniedComplaint(ctx,true);
  assert.equal(choice.disabled,false);
  choice.checked=false;
  choice.onchange();
  els.keyToggle.click();
  ctx.orgCheckStatus=0;
  await els.orgCheck.click();
  els.done.click();
  assert.equal(choice.checked,false);
  await ctx.send();
  assert.equal(ctx.posts.length,1);
  assert.deepEqual(ctx.orgPosts,[]);
});

for(const loss of ['consent','access','key']){
  test('losing '+loss+' clears a complaint preserved during recovery',async()=>{
    const ctx=await ready(),{els}=ctx;
    await enableOrg(ctx);
    const choice=await recoverPrimaryWithDeniedComplaint(ctx,false);
    els.keyToggle.click();
    if(loss==='consent'){
      els.orgOk.checked=false;
      await els.orgOk.onchange();
    }else if(loss==='access'){
      const access={origins:['https://api.spam.org/*']};
      await chrome.permissions.remove(access);
      await ctx.onRemoved(access);
    }else await els.orgForget.click();
    assert.equal(choice.checked,false);
    assert.equal(choice.disabled,true);
    ctx.orgCheckStatus=0;
    await enableOrg(ctx);
    els.done.click();
    assert.equal(choice.disabled,false);
    assert.equal(choice.checked,false);
    assert.deepEqual(ctx.posts,[]);
    assert.deepEqual(ctx.orgPosts,[]);
  });
}

test('a rejected saved key blocks optional reporting until a successful recheck',async()=>{
  for(const status of [401,403]){
    const ctx=await ready(),{els}=ctx;
    await enableOrg(ctx);
    const card=addOrg(ctx,'Selected');
    els.keyToggle.click();
    ctx.orgCheckStatus=status;
    await els.orgCheck.click();
    assert.equal(els.orgForget.hidden,false);
    assert.deepEqual(ctx.state.session.spamorgApiKey,{apiKey:'org-only',denied:true});
    els.done.click();
    assert.equal(checkbox(card).disabled,true);
    assert.equal(checkbox(card).checked,false);
    els.keyToggle.click();
    ctx.orgCheckStatus=503;
    await els.orgCheck.click();
    assert.equal(checkbox(card).disabled,true);
    els.done.click();
    await ctx.send();
    assert.equal(ctx.posts.length,1);
    assert.equal(ctx.orgPosts.length,0);
    ctx.paste(original('Another'));
    const next=checkbox(els.list.children[0]);
    assert.equal(next.disabled,true);
    els.keyToggle.click();
    ctx.orgCheckStatus=0;
    await els.orgCheck.click();
    assert.equal(next.disabled,false);
    assert.equal(next.checked,false);
  }
});

test('a denied submission keeps the accepted first step and requires recovery and confirmation',async()=>{
  const ctx=await ready(),{els}=ctx;
  await enableOrg(ctx);
  const card=addOrg(ctx,'Retry');
  ctx.orgAnswers.push(401);
  await ctx.send();
  assertOrgOutcome(card,'Paused');
  assert.equal(els.send.textContent,'Review Settings');
  els.send.click();
  assert.equal(document.activeElement,els.orgCheck);
  els.orgKey.value='replacement';
  els.orgKey.oninput();
  await els.orgSave.click();
  els.done.click();
  await ctx.send(false);
  assert.equal(ctx.orgPosts.length,1);
  await ctx.send();
  assert.equal(ctx.posts.length,1);
  assert.equal(ctx.orgPosts.length,2);
  assert.equal(ctx.orgPosts[1].auth,'Bearer replacement');
  assertOrgOutcome(card,'Submitted');
});

test('a forbidden primary submission requires a new key check while preserving the retry',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('Retry after recovery');
  ctx.answers.push(403);
  await ctx.send();
  assert.equal(els.send.textContent,'Review Settings');
  els.send.click();
  assert.equal(els.keyText.textContent,'Key invalid');
  await els.check.click();
  els.done.click();
  await ctx.send(false);
  assert.equal(els.hausRetry.textContent,'1');
  assert.equal(ctx.posts.length,1);
});

test('Spamhaus HTTP 400 credential rejection stops the batch and separates recovery from the card error',async t=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('Waiting');
  ctx.add('Rejected');
  const fetch=global.fetch;
  const requests=t.mock.method(global,'fetch',async(url,opts)=>url.endsWith('/add/email')?
    Response.json({message:'Invalid API key'},{status:400}):fetch(url,opts));
  await ctx.send();
  assert.equal(requests.mock.callCount(),3);
  counts(els,2,1,0,1);
  assert.equal(els.send.textContent,'Review Settings');
  assert.match(els.notice.textContent,/Spamhaus · Check or replace your key in Settings/);
  const detail=find(els.list.children[0],el=>el.className==='errorText'&&!el.hidden);
  assert.equal(detail.textContent,'The API key was rejected.');
  assert.ok(!els.notice.textContent.includes(detail.textContent));
  assert.doesNotMatch(els.notice.textContent,/HTTP|Invalid API key/);
  els.send.click();
  assert.equal(els.keyText.textContent,'Key invalid');
  assert.equal(document.activeElement,els.check);
  assert.equal(els.forget.disabled,false);
  assert.equal(requests.mock.callCount(),3);
  await els.check.click();
  els.done.click();
  assert.doesNotMatch(els.notice.textContent,/Check or replace/);
  assert.equal(els.send.textContent,'Submit Reports');
  await ctx.send(false);
  assert.equal(els.hausRetry.textContent,'1');
  assert.equal(requests.mock.callCount(),4);
});

test('a service warning appears once while message-specific failures stay on the card',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('Retry');
  ctx.answers.push(429,400);
  await ctx.send();
  const card=els.list.children[0];
  const error=find(card,el=>el.className==='errorText');
  assert.match(els.notice.textContent,/Rate limited/);
  assert.equal(error.hidden,true);
  await ctx.send();
  assert.equal(error.hidden,false);
  assert.match(error.textContent,/Source rejected/);
  assert.doesNotMatch(els.notice.textContent,/Source rejected/);
  assert.equal(els.send.textContent,'Submit Reports');
});

test('a remembered denial during reporting survives session expiry and clears only on recovery',async()=>{
  const ctx=await ready(),{els,state}=ctx;
  els.keyToggle.click();
  els.remember.checked=true;
  await els.remember.onchange();
  els.done.click();
  ctx.add('Rejected');
  ctx.answers.push(401);
  await ctx.send();
  assert.equal(state.record.denied,true);
  assert.deepEqual(state.session,{});
  const next=await launch(state);
  assert.equal(next.els.send.textContent,'Review Settings');
  next.els.send.click();
  assert.equal(next.els.keyText.textContent,'Key invalid');
  assert.equal(next.checks,0);
  await next.els.check.click();
  const restored=await launch(state);
  assert.equal(restored.els.keyText.textContent,'Saved on this device');
  assert.equal(restored.els.send.textContent,'Submit Reports');
});

test('an invalid key changed outside Settings stops the confirmed batch before lookup or email',async t=>{
  const ctx=await ready(),{els,state}=ctx;
  await enableOrg(ctx);
  const card=addOrg(ctx,'Pending');
  state.session.apiKey='synthetic-invalid';
  const calls=[];
  t.mock.method(global,'fetch',async(url,opts)=>{
    calls.push([url,opts.headers.Authorization,opts.body]);
    if(url.endsWith('/submissions/count'))return Response.json({status:401},{status:401});
    if(url.endsWith('/lookup/threats-types'))return Response.json([{code:'spam',type:'email'}]);
    return Response.json({message:'unknown'},{status:400});
  });
  await ctx.send(false);
  assert.deepEqual(calls,[]);
  await ctx.send();
  assert.deepEqual(calls,[['https://submit.spamhaus.org/portal/api/v1/submissions/count','Bearer synthetic-invalid',undefined]]);
  counts(els,1,1,0,0);
  assert.match(els.notice.textContent,/Spamhaus · Invalid key\. Review Settings\. No email sent\./);
  assert.equal(find(card,el=>el.className==='errorText').hidden,true);
  assert.equal(els.send.textContent,'Review Settings');
  assert.equal(els.keyText.textContent,'Key invalid');
  assert.equal(state.session.apiKey.denied,true);
  assert.equal((await launch(state)).els.send.textContent,'Review Settings');
});

test('temporary and malformed Spamhaus checks stop delivery without invalidating the key',async()=>{
  for(const respond of [
    ()=>Response.json({},{status:429}),
    ()=>Response.json({},{status:503}),
    ()=>Response.json({total:'invalid'}),
    ()=>{throw Error('private')}
  ]){
    const ctx=await ready(),{els}=ctx;
    await enableOrg(ctx);
    const card=addOrg(ctx,'Waiting');
    const calls=[];
    global.fetch=async(url,opts)=>{
      calls.push([url,opts.body]);
      return respond();
    };
    await ctx.send();
    assert.deepEqual(calls,[['https://submit.spamhaus.org/portal/api/v1/submissions/count',undefined]]);
    assert.match(els.notice.textContent,/No email sent/);
    assert.doesNotMatch(els.notice.textContent,/invalid|private/i);
    assert.equal(els.send.textContent,'Review Settings');
    assert.equal(checkbox(card).checked,true);
    assert.equal(ctx.state.session.apiKey,'demo');
    counts(els,1,1,0,0);
  }
});

test('a failed Spamhaus check stops Spam.org-only retries before any email or category lookup',async()=>{
  const ctx=await ready(),{els}=ctx;
  await enableOrg(ctx);
  const card=addOrg(ctx,'Second step');
  ctx.orgAnswers.push(400);
  await ctx.send();
  assertOrgOutcome(card,'Failed');
  ctx.denied=true;
  const before=ctx.checks;
  await ctx.send();
  assert.equal(ctx.checks,before+1);
  assert.equal(ctx.categoryLookups,1);
  assert.equal(ctx.posts.length,1);
  assert.equal(ctx.orgPosts.length,1);
  assert.equal(els.send.textContent,'Review Settings');
  assertOrgOutcome(card,'Paused');
  ctx.denied=false;
  els.send.click();
  await els.check.click();
  els.done.click();
  await ctx.send(false);
  assert.equal(ctx.orgPosts.length,1);
  await ctx.send();
  assert.equal(ctx.categoryLookups,1);
  assert.equal(ctx.posts.length,1);
  assert.equal(ctx.orgPosts.length,2);
  assertOrgOutcome(card,'Submitted');
});

test('a category authorization denial after a successful key check blocks Spamhaus delivery',async()=>{
  const ctx=await ready();
  ctx.add('Waiting');
  ctx.lookupStatus=401;
  await ctx.send();
  assert.equal(ctx.categoryLookups,1);
  assert.equal(ctx.posts.length,0);
  assert.equal(ctx.els.keyText.textContent,'Key invalid');
  assert.equal(ctx.els.send.textContent,'Review Settings');
  counts(ctx.els,1,1,0,0);
});
