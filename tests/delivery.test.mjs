import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import {html,source,launch,ready,find,badge,subject,removeButton,counts,orgControls,checkbox,assertOrgOutcome,original,addOrg,enableOrg,skipBatchWait} from './helpers/window.mjs';

test('terms start unchecked and cancelling confirmation makes no requests',async()=>{
  const ctx=await launch(), {els}=ctx;
  els.keyToggle.click();
  await ctx.save();
  els.done.click();
  ctx.add('First');
  assert.equal(els.send.disabled,false);
  assert.equal(els.send.textContent,'Review Settings');
  assert.equal(els.reviewTerms.hidden,true);
  await els.send.click();
  assert.equal(ctx.checks,1);
  assert.equal(els.confirm.open,undefined);
  assert.equal(document.activeElement,els.ok);
  assert.equal(els.settings.hidden,false);
  await ctx.accept();
  els.done.click();
  assert.equal(els.send.disabled,false);
  await ctx.send(false);
  assert.equal(ctx.checks,1);
  assert.equal(ctx.posts.length,0);
  assert.equal(els.ok.checked,true);
  counts(els,1,1,0,0);
});

test('newest first, duplicate protection and prior submissions never sent again',async()=>{
  const ctx=await ready(), {els}=ctx;
  ctx.add('First');ctx.add('First');
  assert.equal(els.list.children.length,1);
  await ctx.send();
  assert.equal(els.send.textContent,'All Reports Submitted');
  assert.equal(els.notice.className,'ok');
  assert.equal(els.notice.textContent,'All reports submitted.');
  assert.equal(els.ok.checked,true);
  ctx.add('Second');
  counts(els,2,1,1,0);
  assert.equal(subject(els.list.children[0]),'Second');
  assert.equal(els.send.textContent,'Submit Reports');
  ctx.answers.push(208);
  await ctx.send();
  assert.deepEqual(ctx.posts,[source('First'),source('Second')]);
  counts(els,2,0,2,0);
  assert.equal(badge(els.list.children[0]),'Spamhaus · Already reported');
  assert.equal(els.notice.textContent,'All reports submitted.');
  assert.equal(badge(els.list.children[1]),'Spamhaus · Submitted');
  assert.equal(els.send.disabled,true);
  removeButton(els.list.children[0]).click();
  counts(els,1,0,1,0);
  els.clear.click();
  assert.equal(els.clearDialog.open,true);
  els.clearConfirm.click();
  counts(els,0,0,0,0);assert.equal(els.ok.checked,true);
});

test('Remove cannot take focus or change the queue during delivery and works again afterward',async t=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('In flight');
  const remove=removeButton(els.list.children[0]);
  const started=Promise.withResolvers(),response=Promise.withResolvers();
  const fetch=global.fetch;
  t.mock.method(global,'fetch',(url,opts)=>{
    if(opts.method!=='POST')return fetch(url,opts);
    started.resolve();
    return response.promise;
  });
  const sending=ctx.send();
  await started.promise;
  assert.equal(els.progress.hidden,false);
  assert.equal(remove.disabled,true);
  els.jumppending.focus();
  remove.focus();
  remove.click();
  assert.equal(document.activeElement,els.jumppending);
  counts(els,1,1,0,0);
  response.resolve(Response.json({id:'receipt'}));
  await sending;
  assert.equal(remove.disabled,false);
  remove.click();
  counts(els,0,0,0,0);
});

test('confirmed batches show progress in submission order and reset on completion',async t=>{
  skipBatchWait(t);
  const ctx=await ready(),{els}=ctx;
  assert.equal(els.send.textContent,'Submit Reports');
  assert.equal(els.send.disabled,true);
  ctx.add('Second in line');
  ctx.add('First in line');
  const mock=global.fetch,progress=[];
  global.fetch=async(url,opts)=>{
    if(opts.method==='POST')progress.push([els.progress.hidden,els.progress.value,els.progress.max,els.send.disabled,els.send.textContent,els.progressText.textContent]);
    return mock(url,opts);
  };
  await ctx.send();
  assert.deepEqual(progress,[
    [false,0,2,true,'Submitting…','Submitting 1 of 2 messages… 0% · Keep this window open.'],
    [false,1,2,true,'Submitting…','Submitting 2 of 2 messages… 50% · Keep this window open.']
  ]);
  assert.equal(els.progress.value,2);
  assert.equal(els.progressText.textContent,'');
  assert.equal(els.progress.hidden,true);
  assert.deepEqual(ctx.posts,['First in line','Second in line'].map(source));
  counts(els,2,0,2,0);
});

test('a single message stays at zero through both requests and finishes even on rejection',async()=>{
  const ctx=await ready(),{els}=ctx;
  await enableOrg(ctx);
  addOrg(ctx,'Both destinations');
  ctx.orgAnswers.push(400);
  const mock=global.fetch,progress=[];
  global.fetch=async(url,opts)=>{
    progress.push([els.progress.hidden,els.progress.value,els.progressText.textContent]);
    return mock(url,opts);
  };
  await ctx.send();
  assert.deepEqual(progress,[
    [true,'','Checking Spamhaus API key…'],
    [true,'','Checking Spam.org API key…'],
    [true,'','Checking Spamhaus categories…'],
    [false,0,'Submitting 1 of 1 message… 0% · Keep this window open.'],
    [false,0,'Submitting 1 of 1 message… 0% · Keep this window open.']
  ]);
  assert.equal(els.progress.value,1);
  assert.equal(els.progress.hidden,true);
  counts(els,1,0,0,1);
});

test('Spam.org is optional, default off, disabled and unchecked without a key or acceptance',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.paste(original('First'));
  const card=els.list.children[0],box=checkbox(card);
  assert.equal(box.disabled,true);
  assert.equal(box.checked,false);
  assert.equal(orgControls(card).config.hidden,false);
  orgControls(card).config.click();
  assert.equal(document.activeElement,els.orgKey);
  els.orgKey.value='org-only';
  els.orgKey.oninput();
  assert.equal(els.orgCheck.hidden,true);
  assert.equal(els.orgSave.disabled,false);
  assert.equal(ctx.state.session.spamorgApiKey,undefined);
  await els.orgSave.click();
  assert.deepEqual(ctx.orgChecks,[{body:'',auth:'Bearer org-only'}]);
  assert.equal(els.orgCheckStatus.textContent,'Check passed');
  assert.equal(els.orgCheckStatus.className,'keystate saved');
  assert.deepEqual(ctx.permissions,[{origins:['https://api.spam.org/*']}]);
  assert.equal(box.disabled,true);
  assert.equal(ctx.state.session.spamorgApiKey,'org-only');
  assert.equal(els.orgCheck.hidden,false);
  assert.equal(els.orgSave.hidden,true);
  els.orgOk.checked=true;await els.orgOk.onchange();
  assert.equal(box.disabled,false);
  assert.equal(box.checked,false);
  box.checked=true;box.onchange();
  els.orgOk.checked=false;await els.orgOk.onchange();
  assert.equal(box.checked,false);
  assert.equal(box.disabled,true);
  els.orgOk.checked=true;await els.orgOk.onchange();
  assert.equal(box.checked,false);
  box.checked=true;box.onchange();
  await els.orgForget.click();
  assert.equal(box.disabled,true);
  assert.equal(box.checked,false);
  assert.deepEqual(ctx.state.session,{apiKey:'demo'});
  await ctx.send();
  assert.equal(ctx.orgPosts.length,0);
  assert.equal(ctx.orgChecks.length,1);
  await enableOrg(ctx);
  assert.equal(box.disabled,true);
  assert.equal(box.checked,false);
});

test('mixed delivery uses each service key only at its own endpoint and cancellation sends nothing',async t=>{
  const ctx=await ready();
  const requests=t.mock.method(global,'fetch');
  await enableOrg(ctx);
  addOrg(ctx,'Mixed');
  const org='https://api.spam.org/v1/report';
  const haus='https://submit.spamhaus.org/portal/api/v1/';
  const destinations=()=>requests.mock.calls.map(({arguments:[url,opts]})=>[url,opts.headers.Authorization]);
  await ctx.send(false);
  assert.deepEqual(destinations(),[[org,'Bearer org-only']]);
  await ctx.send();
  assert.deepEqual(destinations(),[
    [org,'Bearer org-only'],
    [haus+'submissions/count','Bearer demo'],
    [org,'Bearer org-only'],
    [haus+'lookup/threats-types','Bearer demo'],
    [haus+'submissions/add/email','Bearer demo'],
    [org,'Bearer org-only']
  ]);
  assert.deepEqual(ctx.posts,[original('Mixed')]);
  assert.deepEqual(ctx.orgPosts,[{body:original('Mixed'),auth:'Bearer org-only'}]);
});

test('optional choices enforce the byte boundary and lock after acceptance even on stale events',async()=>{
  const ctx=await ready(),{els}=ctx;
  await enableOrg(ctx);
  for(const bytes of [99,100]){
    ctx.paste(source('Size').padEnd(bytes,'x'));
    const box=checkbox(els.list.children[0]);
    assert.equal(box.disabled,bytes<100);
    box.checked=true;
    box.onchange();
    assert.equal(box.checked,bytes===100);
    await ctx.send();
    box.checked=!box.checked;
    box.onchange();
    assert.equal(box.checked,bytes===100);
    assert.equal(box.disabled,true);
  }
  assert.equal(ctx.orgPosts.length,1);
});

test('Spamhaus acceptance replaces an unselected choice with a status and keeps help available',async()=>{
  const ctx=await ready(),{els}=ctx;
  await enableOrg(ctx);
  const card=addOrg(ctx,'Choice');
  ctx.answers.push(400);
  await ctx.send();
  const box=checkbox(card);
  assert.equal(box.disabled,false);
  box.checked=false;box.onchange();
  await ctx.send();
  assertOrgOutcome(card,'Not selected');
  find(card,c=>c.attributes['aria-label']==='Why use Spam.org?').click();
  assert.equal(els.orgTip.hidden,false);
  assert.deepEqual(ctx.orgPosts,[]);
});

test('new arrivals during confirmation and sending stay out of that batch',async()=>{
  const ctx=await ready(),{els}=ctx;
  await enableOrg(ctx);
  addOrg(ctx,'Original');
  const pending=els.send.click();
  assert.equal(els.confirmTitle.textContent,'Submit reports?');
  assert.equal(els.confirmSend.textContent,'Confirm Submission');
  assert.equal(els.send.textContent,'Submit Reports');
  assert.equal(els.send.disabled,true);
  await ctx.capture({raw:original('After dialog')});
  const mock=global.fetch;
  global.fetch=async(url,opts)=>{
    if(url.endsWith('/add/email'))await ctx.capture({raw:original('During send')});
    return mock(url,opts);
  };
  els.confirmSend.click();
  await pending;
  counts(els,3,2,1,0);
  assert.equal(els.notice.textContent,'1 submitted · 2 pending');
  assert.deepEqual(ctx.posts,[original('Original')]);
  assert.equal(ctx.orgPosts.length,1);
});

test('privacy warning and fixed reasons follow the confirmed destinations',async()=>{
  const ctx=await ready(),{els}=ctx;
  const disclosure='Each report includes the complete original email. Spam.org may share it with the sender and make the subject public. Skip sensitive mail.';
  const reason='I received this unsolicited email and suspect it is spam.';
  ctx.add('First');
  await ctx.send();
  assert.equal(ctx.lastReason,reason);
  assert.equal(els.reasons.textContent,'Spamhaus — '+reason);
  assert.equal(els.warning.hidden,false);
  assert.equal(els.orgWarning.hidden,true);
  assert.equal(els.warning.textContent,disclosure);
  await enableOrg(ctx);
  addOrg(ctx,'Both');
  await ctx.send();
  assert.equal(els.reasons.textContent,'Spamhaus — '+reason+'\nSpam.org — Not Subscribed');
  assert.equal(els.privacy.textContent,disclosure);
  assert.equal(els.warning.hidden,true);
  assert.equal(els.orgWarning.hidden,false);
  assert.ok(html.split('id="orgWarning"')[1].split('</p>')[0].includes('Each report includes the complete original email, including headers and attachments.'));
  assert.equal(els.orgDisclosure.tag,'strong');
  assert.equal(els.orgDisclosure.textContent,'Spam.org may share the email with the sender and publish its subject.');
  assert.equal(els.sensitiveMail.textContent,'Do not report confidential messages or messages containing sensitive personal information, financial or payment details, passwords, or authentication codes.');
  ctx.add('Spamhaus only');
  await ctx.send(false);
  assert.equal(els.warning.hidden,false);
  assert.equal(els.orgWarning.hidden,true);
  assert.equal(els.warning.textContent,disclosure);
});

test('a previous confirmation cannot authorize a later batch when its dialog is dismissed',async t=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('Confirmed');
  await ctx.send();
  ctx.add('Dismissed');
  const requests=t.mock.method(global,'fetch');
  const pending=els.send.click();
  assert.equal(els.confirm.open,true);
  assert.equal(els.confirm.returnValue,'');
  els.confirm.close();
  await pending;
  assert.equal(requests.mock.callCount(),0);
  assert.equal(els.progress.hidden,true);
  assert.equal(els.progressText.textContent,'');
  assert.equal(els.send.disabled,false);
  counts(els,2,1,1,0);
});

test('100 confirmed emails share one authenticated key check and one authenticated category lookup',async t=>{
  skipBatchWait(t);
  const ctx=await ready();
  for(let i=0;i<100;i++)ctx.add('Synthetic '+i);
  const requests=t.mock.method(global,'fetch');
  await ctx.send();
  const calls=requests.mock.calls.map(call=>call.arguments);
  assert.equal(calls.length,102);
  assert.ok(calls[0][0].endsWith('/submissions/count'));
  assert.equal(calls[0][1].headers.Authorization,'Bearer demo');
  assert.ok(calls[1][0].endsWith('/lookup/threats-types'));
  assert.deepEqual(calls[1][1].headers,{Authorization:'Bearer demo'});
  assert.ok(calls.slice(2).every(([url,opts])=>url.endsWith('/submissions/add/email')&&opts.headers.Authorization==='Bearer demo'));
  counts(ctx.els,100,0,100,0);
});
