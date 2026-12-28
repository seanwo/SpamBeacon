import {pendingCall} from './helpers/timing.mjs';
import {keyPanel} from '../extension/settings.mjs';
import {primary} from '../extension/services.mjs';
import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import {html,manifest,source,profile,launch,ready,readyWithOrg,find,counts,checkbox,addOrg,enableOrg} from './helpers/window.mjs';

test('key success notices expire independently and cannot erase a later error',async t=>{
  const ctx=await launch(),{els}=ctx;
  t.mock.timers.enable({apis:['setTimeout']});
  els.keyToggle.click();
  await ctx.save();
  t.mock.timers.tick(1000);
  await enableOrg(ctx);
  t.mock.timers.tick(1999);
  assert.equal(els.checkStatus.textContent,'Check passed');
  assert.equal(els.keyText.hidden,true);
  assert.equal(els.lookup.textContent,'');
  t.mock.timers.tick(1);
  assert.equal(els.keyText.hidden,false);
  assert.equal(els.checkStatus.hidden,true);
  assert.equal(els.lookup.textContent,'');
  assert.equal(els.dismissKey.hidden,true);
  assert.equal(els.orgCheckStatus.textContent,'Check passed');
  t.mock.timers.tick(1000);
  assert.equal(els.orgKeyText.hidden,false);
  assert.equal(els.orgCheckStatus.hidden,true);
  assert.equal(els.orgLookup.textContent,'');
  await els.check.click();
  ctx.denied=true;
  await els.check.click();
  await els.orgForget.click();
  t.mock.timers.tick(2999);
  assert.equal(els.orgKeyInfo.textContent,'API key removed.');
  assert.equal(els.orgKey.placeholder,'Paste your API key');
  t.mock.timers.tick(1);
  assert.equal(els.orgKeyInfo.textContent,'');
  assert.equal(els.orgKeyText.textContent,'Not configured');
  assert.equal(els.keyText.textContent,'Key invalid');
});

function keyCheckControls(els){
  return [
    {button:els.check,badge:els.checkStatus,storage:els.keyText,lookup:els.lookup,dismiss:els.dismissKey},
    {button:els.orgCheck,badge:els.orgCheckStatus,storage:els.orgKeyText,lookup:els.orgLookup,dismiss:els.orgDismissKey}
  ];
}

function assertBadgeExpires(t,badge,storage){
  t.mock.timers.tick(2999);
  assert.equal(badge.hidden,false);
  t.mock.timers.tick(1);
  assert.equal(badge.hidden,true);
  assert.equal(storage.hidden,false);
  assert.equal(storage.textContent,'Saved for this session');
}

test('both checks restore the storage badge automatically without a dismiss button',async t=>{
  const ctx=await readyWithOrg(),{els}=ctx;
  els.keyToggle.click();
  t.mock.timers.enable({apis:['setTimeout']});
  const fetch=global.fetch;
  for(const {button,badge,storage,lookup,dismiss} of keyCheckControls(els)){
    const check=pendingCall();
    const request=t.mock.method(global,'fetch',async(...args)=>{
      await check.invoke();
      return fetch(...args);
    });
    const pending=button.click();
    await check.started;
    assert.equal(storage.hidden,true);
    assert.equal(badge.hidden,false);
    assert.equal(badge.textContent,'Checking API…');
    assert.equal(dismiss.hidden,true);
    assert.equal(lookup.textContent,'');
    check.resolve();
    await pending;
    request.mock.restore();
    assert.equal(badge.textContent,'Check passed');
    assert.equal(badge.children[0].children[0].attributes.href,'#statusCheck');
    assert.equal(lookup.textContent,'');
    assert.equal(dismiss.hidden,true);
    assert.equal(dismiss.onclick,null);
    assertBadgeExpires(t,badge,storage);
  }
});

test('only key removal offers dismissal and leaves other errors visible',async()=>{
  const ctx=await launch(),{els}=ctx;
  els.keyToggle.click();
  await ctx.save();
  await enableOrg(ctx);
  assert.equal(els.orgDismissKey.hidden,true);
  const icon=field=>find(field,el=>el.tag==='use').attributes.href;
  assert.equal(icon(els.checkStatus),'#statusCheck');
  assert.equal(els.lookup.textContent,'');
  assert.equal(els.dismissKey.hidden,true);
  assert.equal(els.keyText.textContent,'Saved for this session');
  assert.equal(els.orgCheckStatus.textContent,'Check passed');
  ctx.denied=true;
  await els.check.click();
  assert.equal(els.dismissKey.hidden,true);
  assert.equal(icon(els.keyText),'#statusClose');
  assert.equal(els.checkStatus.hidden,true);
  await els.orgForget.click();
  assert.equal(els.orgDismissKey.hidden,false);
  els.orgDismissKey.click();
  assert.equal(els.orgKeyInfo.textContent,'');
  assert.equal(els.orgDismissKey.hidden,true);
  assert.equal(els.keyText.textContent,'Key invalid');
});

test('session, saved key, check and removal remain independent of terms and queue',async()=>{
  const ctx=await launch(), {els,state}=ctx;
  els.keyToggle.click();
  assert.equal(els.settings.hidden,false);
  await ctx.save();
  assert.equal(els.keyText.textContent,'Saved for this session');
  assert.equal(els.remember.checked,false);
  els.remember.checked=true;
  await els.remember.onchange();
  assert.equal(ctx.checks,1);
  assert.equal(els.key.value,'');
  assert.deepEqual(state.session,{});
  await ctx.accept();
  els.done.click();
  ctx.add('Private message');
  const next=await launch(state), n=next.els;
  assert.equal(n.keyText.textContent,'Saved on this device');
  assert.equal(n.remember.checked,true);
  assert.equal(n.settings.hidden,true);
  assert.equal(n.send.textContent,'Submit Reports');
  assert.equal(n.send.disabled,true);
  assert.equal(n.ok.checked,true);
  counts(n,0,0,0,0);
  n.keyToggle.click();
  assert.equal(n.settings.hidden,false);
  await n.check.click();
  assert.equal(next.checks,1);assert.equal(next.posts.length,0);
  assert.equal(n.checkStatus.textContent,'Check passed');
  assert.equal(n.checkStatus.className,'keystate saved');
  assert.equal(n.lookup.textContent,'');
  await n.forget.click();
  assert.deepEqual(state.session,{});assert.equal(state.record,undefined);
  assert.deepEqual(state.local,{privacyNoticeV1:true,spamhausTermsAccepted:true});
  assert.equal(n.ok.checked,true);
  n.ok.checked=false;await n.ok.onchange();
  assert.equal((await launch(state)).els.ok.checked,false);
});

test('each service accepts only boolean true for saved terms',async()=>{
  for(const value of ['false',1,{}]){
    for(const primary of [true,false]){
      const state=profile();
      state.local.spamhausTermsAccepted=primary?true:value;
      state.local.spamorgTermsAccepted=primary?value:true;
      const {els}=await launch(state);
      assert.equal(els.ok.checked,primary);
      assert.equal(els.orgOk.checked,!primary);
    }
  }
});

test('preference read errors do not grant acceptance and write errors are visible',async()=>{
  const state=profile();
  chrome.storage.local.get=async key=>{
    if(key==='privacyNoticeV1')return state.local;
    throw Error('read failure');
  };
  chrome.storage.local.set=async()=>{throw Error('write failure')};
  const ctx=await launch(state);
  ctx.els.keyToggle.click();
  assert.equal(ctx.els.ok.checked,false);
  await ctx.accept();
  assert.match(ctx.els.termsInfo.textContent,/only applies to this window/);
  assert.equal((await launch(state)).els.ok.checked,false);
});

test('saved optional key, permissions and terms restore independently without restoring messages',async()=>{
  const ctx=await ready(),{els,state}=ctx;
  els.orgRemember.checked=true;
  await enableOrg(ctx);
  addOrg(ctx,'Test');
  const reopened=await launch(state);
  counts(reopened.els,0,0,0,0);
  assert.equal(reopened.els.orgKeyText.textContent,'Saved on this device');
  assert.equal(reopened.els.orgOk.checked,true);
  assert.equal(reopened.els.orgKey.placeholder,'Paste a new API key to replace the current key');
  assert.equal(reopened.els.orgRemember.checked,true);
  addOrg(reopened,'Another');
  await reopened.els.forget.click();
  assert.equal(checkbox(reopened.els.list.children[0]).checked,false);
  assert.equal(reopened.els.send.textContent,'Review Settings');
  assert.equal(reopened.els.send.disabled,false);
  assert.equal(reopened.els.orgKeyText.textContent,'Saved on this device');
});

test('controls have unique IDs, valid references and safe external links',async()=>{
  const {els}=await launch();
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for(const icon of ['statusCheck','statusAlert','information','statusClose']){
    assert.match(html,new RegExp('<symbol\\s+[^>]*\\bid="'+icon+'"'));
  }
  const notice=html.match(/<button\s+[^>]*\bid="dismissNotice"[^>]*>.*?<\/button>/s)[0];
  assert.match(notice,/^<button\b[^>]*aria-label="Dismiss [^"]+"/);
  assert.match(notice,/<svg\b[^>]*aria-hidden="true"[^>]*>\s*<use\b[^>]*href="#statusClose"/);
  for(const [,refs] of html.matchAll(/\s(?:for|aria-controls|aria-labelledby|aria-describedby)="([^"]+)"/g)){
    for(const ref of refs.split(/\s+/))assert.ok(ids.includes(ref),ref);
  }
  for(const [,tag] of html.matchAll(/(<a\s+[^>]*>)/g)){
    assert.match(tag,/href="https:\/\//);
    assert.match(tag,/\starget="_blank"/);
    const rel=tag.match(/\srel="([^"]+)"/)[1].split(/\s+/);
    assert.ok(rel.includes('noopener')&&rel.includes('noreferrer'),tag);
  }
  for(const [button,name] of [[els.dismissKey,'Spamhaus'],[els.orgDismissKey,'Spam.org']]){
    assert.equal(button.tag,'button');
    assert.equal(button.attributes['aria-label'],'Dismiss '+name+' confirmation');
    const [svg]=button.children;
    assert.equal(svg.tag,'svg');
    assert.equal(svg.attributes['aria-hidden'],'true');
    assert.equal(svg.children[0].attributes.href,'#statusClose');
  }
  for(const field of [els.key,els.orgKey]){
    assert.ok(els.keyPanels.contains(field));
    assert.equal(field.tag,'input');
    assert.equal(field.type,'password');
    assert.equal(field.autocomplete,'off');
    assert.equal(field.spellcheck,false);
    assert.ok(find(els.keyPanels,node=>node.tag==='label'&&node.htmlFor===field.id));
  }
  function links(node){
    return node.tag==='a'?[node]:node.children.flatMap(links);
  }
  for(const anchor of [els.dashMenu,els.keyPanels,els.reportTerms].flatMap(links)){
    assert.match(anchor.href,/^https:\/\//);
    assert.equal(anchor.target,'_blank');
    assert.equal(anchor.rel,'noopener noreferrer');
  }
  assert.deepEqual(links(els.keyPanels).map(a=>a.href),[
    'https://auth.spamhaus.org/','https://auth.spamhaus.org/account','https://submit.spamhaus.org/terms-conditions/',
    'https://spam.org/register','https://www.spam.org/api','https://spam.org/tos','https://www.spam.org/privacy'
  ]);
  assert.deepEqual(links(els.reportTerms).map(a=>a.href),['https://submit.spamhaus.org/terms-conditions/','https://spam.org/tos']);
  assert.doesNotMatch(html,/\son\w+=|<style>/i);
  assert.match(manifest.content_security_policy.extension_pages,/connect-src https:\/\/submit.spamhaus.org https:\/\/api.spam.org;/);
});

test('account links, storage choices, and key actions identify their service',async()=>{
  const {els}=await launch();
  for(const [name,remember] of [['Spamhaus',els.remember],['Spam.org',els.orgRemember]]){
    const group=find(els.keyPanels,el=>el.attributes['aria-label']===name);
    assert.equal(remember.attributes['aria-label'],'Remember on this device ('+name+')');
    for(const row of ['keylinks','keyActions']){
      for(const control of find(group,el=>el.classList.contains(row)).children){
        assert.equal(control.attributes['aria-label'],control.textContent.replace(' ↗','')+' for '+name);
      }
    }
  }
});

test('malformed drafts for either service stay local and leave the active keys unchanged',async t=>{
  const ctx=await readyWithOrg(),{els,state}=ctx;
  els.keyToggle.click();
  t.mock.timers.enable({apis:['setTimeout']});
  const requests=t.mock.method(global,'fetch');
  for(const [input,save,info] of [[els.key,els.save,els.lookup],[els.orgKey,els.orgSave,els.orgLookup]]){
    input.value='Bearer invalid draft';
    input.oninput();
    await save.click();
    assert.match(info.textContent,/without spaces or the Bearer prefix/);
    assert.equal(document.activeElement,input);
    assert.equal(input.attributes['aria-invalid'],'true');
    assert.equal(input.attributes['aria-describedby'],info.id);
    t.mock.timers.tick(3000);
    assert.match(info.textContent,/without spaces/);
    assert.equal(input.validationMessage,info.textContent);
    input.value='corrected';
    input.oninput();
    assert.equal(input.validationMessage,'');
    assert.equal(input.attributes['aria-invalid'],undefined);
    assert.equal(input.attributes['aria-describedby'],undefined);
    assert.equal(info.textContent,'');
  }
  assert.equal(requests.mock.callCount(),0);
  assert.deepEqual(state.session,{apiKey:'demo',spamorgApiKey:'org-only'});
});

test('a successful API check cannot mask a failed save or incomplete removal',async()=>{
  const ctx=await launch(),{els,state}=ctx;
  els.keyToggle.click();
  els.remember.checked=true;
  state.failWrite=true;
  await ctx.save();
  assert.equal(ctx.checks,1);
  assert.match(els.keyInfo.textContent,/Could not save/);
  assert.equal(els.checkStatus.hidden,true);
  assert.equal(els.keyText.hidden,false);
  assert.equal(els.keyText.textContent,'Not configured');
  assert.equal(state.records.size,0);
  state.failWrite=false;
  els.remember.checked=true;
  await ctx.save();
  assert.equal(els.keyText.textContent,'Saved on this device');
  state.failDelete=true;
  await els.forget.click();
  assert.match(els.keyInfo.textContent,/Removal incomplete/);
  assert.equal(els.keyText.textContent,'Storage error');
  assert.equal(els.check.disabled,true);
  assert.equal(state.records.size,1);
  state.failDelete=false;
  await els.forget.click();
  assert.equal(state.records.size,0);
  assert.equal(els.keyText.textContent,'Not configured');
});

for(const action of ['Check API','Remember']){
  test(action+' after session key loss clears the affected service without sending or saving a key',async t=>{
    const ctx=await readyWithOrg(),{els,state}=ctx;
    const card=addOrg(ctx,'Session expired');
    els.keyToggle.click();
    delete state.session.apiKey;
    const requests=t.mock.method(global,'fetch');
    if(action==='Check API')await els.check.click();
    else{
      els.remember.checked=true;
      await els.remember.onchange();
    }
    assert.equal(requests.mock.callCount(),0);
    assert.deepEqual(state.session,{spamorgApiKey:'org-only'});
    assert.equal(state.records.size,0);
    assert.equal(els.keyText.textContent,'Not configured');
    assert.equal(els.remember.checked,false);
    els.done.click();
    assert.equal(checkbox(card).checked,false);
    assert.equal(checkbox(card).disabled,true);
    assert.equal(els.send.textContent,'Review Settings');
  });
}

test('Check API reports a storage failure without sending credentials or displaying internal errors',async()=>{
  const ctx=await ready(),{els,state}=ctx;
  els.keyToggle.click();
  state.openError=Error('private details');
  await els.check.click();
  assert.equal(els.lookup.textContent,'Unable to verify the API key. No email sent.');
  assert.equal(els.checkStatus.className,'keystate invalid');
  assert.equal(ctx.checks,0);
});

test('a public category list cannot authorize a replacement Spamhaus key',async()=>{
  for(const remember of [false,true]){
    const {els}=await launch();
    els.keyToggle.click();
    els.remember.checked=remember;
    const calls=[];
    global.fetch=async(url,opts)=>{
      const auth=opts.headers.Authorization;
      calls.push([url,auth]);
      if(url.endsWith('/lookup/threats-types'))return Response.json([{type:'email',code:'spam'}]);
      if(auth==='Bearer synthetic-original')return Response.json({total:0,matched:0});
      return Response.json({status:401},{status:401});
    };
    for(const draft of ['synthetic-original','synthetic-wrong']){
      els.key.value=draft;
      els.key.oninput();
      await els.save.click();
    }
    assert.equal(els.checkStatus.textContent,'Check failed');
    assert.equal(els.lookup.hidden,true);
    assert.match(els.lookup.textContent,/denied.*401/);
    assert.match(els.lookup.textContent,/previous API key is unchanged/);
    els.key.value='';
    els.key.oninput();
    await els.check.click();
    assert.equal(els.checkStatus.textContent,'Check passed');
    const count='https://submit.spamhaus.org/portal/api/v1/submissions/count';
    assert.deepEqual(calls,[[count,'Bearer synthetic-original'],[count,'Bearer synthetic-wrong'],
      [count,'Bearer synthetic-original']]);
  }
});

test('Save & Check Key requires a successful account check before installing or replacing Spamhaus',async()=>{
  const ctx=await launch(),{els,state}=ctx;
  els.keyToggle.click();
  assert.equal(els.save.disabled,true);
  assert.equal(els.forget.hidden,true);
  assert.equal(els.check.hidden,true);
  ctx.denied=true;
  await ctx.save();
  assert.equal(state.session.apiKey,undefined);
  assert.equal(els.keyText.textContent,'Not configured');
  assert.match(els.lookup.textContent,/denied/);
  ctx.denied=false;
  await ctx.save();
  assert.equal(els.key.value,'');
  assert.equal(els.save.hidden,true);
  assert.equal(els.check.hidden,false);
  assert.equal(els.forget.hidden,false);
  els.key.value=ctx.state.expectedKeys.haus='replacement';els.key.oninput();
  assert.equal(els.lookup.textContent,'');
  assert.equal(els.save.hidden,false);
  assert.equal(els.check.hidden,true);
  ctx.denied=true;
  await els.save.click();
  ctx.state.expectedKeys.haus='demo';
  assert.equal(state.session.apiKey,'demo');
  assert.match(els.lookup.textContent,/unchanged/);
  assert.equal(els.keyInfo.textContent,'');
  els.done.click();els.keyToggle.click();
  assert.equal(els.key.value,'');
  assert.equal(els.lookup.textContent,'');
  assert.equal(els.keyInfo.textContent,'');
  assert.equal(ctx.checks,3);
  assert.equal(ctx.posts.length,0);
});

test('Remember immediately moves only the active key, rolls back on failure and never checks the draft',async()=>{
  const ctx=await readyWithOrg(),{els,state}=ctx;
  els.keyToggle.click();
  els.key.value='unapplied';els.key.oninput();
  state.failWrite=true;
  els.remember.checked=true;await els.remember.onchange();
  assert.equal(els.remember.checked,false);
  assert.match(els.keyInfo.textContent,/Could not change/);
  assert.equal(state.session.apiKey,'demo');
  state.failWrite=false;
  els.remember.checked=true;await els.remember.onchange();
  assert.equal(els.keyText.textContent,'Saved on this device');
  assert.equal(els.key.value,'unapplied');
  assert.equal(state.session.apiKey,undefined);
  assert.equal(state.session.spamorgApiKey,'org-only');
  state.failDelete=true;
  els.remember.checked=false;await els.remember.onchange();
  assert.equal(els.remember.checked,true);
  assert.equal(state.session.apiKey,undefined);
  state.failDelete=false;
  els.remember.checked=false;await els.remember.onchange();
  assert.equal(els.keyText.textContent,'Saved for this session');
  assert.equal(state.session.apiKey,'demo');
  els.orgRemember.checked=true;await els.orgRemember.onchange();
  assert.equal(els.orgKeyText.textContent,'Saved on this device');
  assert.deepEqual(state.session,{apiKey:'demo'});
  els.orgRemember.checked=false;await els.orgRemember.onchange();
  assert.equal(state.session.spamorgApiKey,'org-only');
  assert.equal(ctx.checks,0);
  assert.equal(ctx.orgChecks.length,0);
  assert.equal(ctx.posts.length+ctx.orgPosts.length,0);
});

test('invalid and inconclusive Spam.org checks never block a Spamhaus-only report',async()=>{
  for(const status of [401,503]){
    const ctx=await ready(),{els,state}=ctx;
    ctx.orgCheckStatus=status;
    await enableOrg(ctx);
    assert.equal(els.orgCheckStatus.className,'keystate invalid');
    assert.equal(state.session.spamorgApiKey,undefined);
    ctx.add('Spamhaus only');
    assert.equal(els.send.textContent,'Submit Reports');
    await ctx.send();
    assert.deepEqual(ctx.posts,[source('Spamhaus only')]);
    assert.deepEqual(ctx.orgChecks,[{body:'',auth:'Bearer org-only'}]);
    assert.deepEqual(ctx.orgPosts,[]);
  }
});

test('failed Spam.org replacement preserves the saved key and Check API rechecks only that key',async()=>{
  const ctx=await readyWithOrg(),{els,state}=ctx;
  els.keyToggle.click();
  els.orgKey.value=ctx.state.expectedKeys.org='replacement';els.orgKey.oninput();
  ctx.orgCheckStatus=503;
  await els.orgSave.click();
  ctx.state.expectedKeys.org='org-only';
  assert.equal(state.session.spamorgApiKey,'org-only');
  assert.equal(els.orgCheckStatus.className,'keystate invalid');
  els.done.click();els.keyToggle.click();
  ctx.orgCheckStatus=0;
  await els.orgCheck.click();
  assert.equal(els.orgCheckStatus.textContent,'Check passed');
  assert.deepEqual(ctx.orgChecks.map(c=>c.auth),['Bearer replacement','Bearer org-only']);
  assert.deepEqual(ctx.orgPosts,[]);
});

test('an incomplete rollback blocks use of ambiguous credentials until Forget Key clears both copies',async()=>{
  const ctx=await ready(),{els,state}=ctx;
  ctx.add('Pending');
  const remove=chrome.storage.session.remove;
  chrome.storage.session.remove=async()=>{throw Error('cannot remove')};
  state.failDelete=true;
  els.remember.checked=true;await els.remember.onchange();
  assert.equal(els.keyText.textContent,'Storage error');
  assert.match(els.keyInfo.textContent,/Forget Key/);
  assert.equal(els.send.textContent,'Review Settings');
  assert.equal(els.forget.disabled,false);
  assert.equal(els.remember.disabled,true);
  chrome.storage.session.remove=remove;
  state.failDelete=false;
  const reopened=await launch(state);
  assert.equal(reopened.els.review.hidden,false);
  reopened.add('Pending');
  assert.equal(reopened.els.keyText.textContent,'Storage error');
  assert.equal(reopened.els.send.textContent,'Review Settings');
  assert.equal(reopened.checks,0);
  delete state.session.apiKey;
  const restarted=await launch(state);
  assert.equal(restarted.els.keyText.textContent,'Storage error');
  restarted.els.keyToggle.click();
  await restarted.els.forget.click();
  assert.equal(restarted.els.keyText.textContent,'Not configured');
  assert.equal(state.record,undefined);
  assert.equal(state.session.apiKey,undefined);
});

test('typing a key and changing another message leave existing cards untouched',async()=>{
  const ctx=await readyWithOrg(),{els}=ctx;
  const first=addOrg(ctx,'First');
  let draws=0;
  Object.defineProperty(first,'className',{set(){draws++}});
  const second=addOrg(ctx,'Second');
  assert.equal(draws,0);
  assert.equal(checkbox(second).checked,true);
  els.keyToggle.click();
  draws=0;
  els.key.value='draft';
  els.key.oninput();
  assert.equal(els.save.hidden,false);
  assert.equal(draws,0);
});

test('Settings uses a shared success badge only for explicit success and keeps service errors',async()=>{
  let result={category:'spam',ok:false,label:'Check failed'};
  const ctx=await launch(),{els,state}=ctx;
  const service={...primary,check:async()=>result};
  const panel=keyPanel(service,{...els,termsAccepted:els.ok},async task=>{
    await task();
    panel.update(false);
  });
  await panel.init();
  els.keyToggle.click();
  await ctx.save();
  assert.equal(state.session.apiKey,undefined);
  assert.equal(els.checkStatus.textContent,'Check failed');
  assert.equal(els.lookup.textContent,'Check failed No API key was saved.');
  result={ok:true,label:'Key verified'};
  await ctx.save();
  assert.equal(state.session.apiKey,'demo');
  assert.equal(els.checkStatus.textContent,'Check passed');
  assert.equal(els.lookup.textContent,'');
  result={ok:'false',label:'Invalid response'};
  await els.check.click();
  assert.equal(els.checkStatus.className,'keystate invalid');
  assert.equal(els.lookup.textContent,'Invalid response');
});

test('dismissing key removal restores focus to the key input',async()=>{
  const {els}=await ready();
  els.keyToggle.click();
  await els.check.click();
  assert.equal(els.dismissKey.hidden,true);
  assert.equal(els.lookup.textContent,'');
  await els.forget.click();
  assert.equal(els.dismissKey.hidden,false);
  els.dismissKey.focus();
  els.dismissKey.click();
  assert.equal(document.activeElement,els.key);
  assert.equal(els.keyInfo.textContent,'');
});

test('a rejected active primary key needs a successful recheck before submission',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('Pending');
  els.keyToggle.click();
  ctx.denied=true;
  await els.check.click();
  els.done.click();
  assert.equal(els.send.textContent,'Review Settings');
  els.send.click();
  assert.equal(document.activeElement,els.check);
  ctx.denied=false;
  await els.check.click();
  els.done.click();
  assert.equal(els.send.textContent,'Submit Reports');
  assert.equal(ctx.posts.length,0);
});

test('temporary check failures and denied replacement drafts preserve the saved key',async()=>{
  const ctx=await readyWithOrg(),{els}=ctx;
  const card=addOrg(ctx,'Keep selection');
  els.keyToggle.click();
  for(const status of [429,503]){
    ctx.orgCheckStatus=status;
    await els.orgCheck.click();
  }
  ctx.orgCheckStatus=401;
  els.orgKey.value=ctx.state.expectedKeys.org='bad-replacement';
  els.orgKey.oninput();
  await els.orgSave.click();
  ctx.state.expectedKeys.org='org-only';
  els.done.click();
  assert.equal(checkbox(card).checked,true);
  ctx.orgCheckStatus=0;
  await ctx.send();
  assert.equal(ctx.orgChecks.at(-1).auth,'Bearer org-only');
  assert.equal(ctx.orgPosts[0].auth,'Bearer org-only');
});

test('webmail grants follow the browser across reopen, provider changes, and revocation',async()=>{
  const ctx=await launch(),{els}=ctx;
  els.keyToggle.click();
  for(const box of [els.gmailAccess,els.outlookAccess,els.yahooAccess]){
    assert.equal(box.checked,false);
    assert.equal(box.disabled,false);
  }
  for(const box of [els.gmailAccess,els.outlookAccess]){
    box.checked=true;
    await box.onchange();
    assert.equal(box.checked,true);
  }
  assert.deepEqual(ctx.permissions,[
    {origins:['https://mail.google.com/*']},
    {origins:['https://outlook.live.com/*','https://outlook.office.com/*','https://outlook.office365.com/*','https://outlook.cloud.microsoft/*']}
  ]);
  assert.deepEqual(ctx.posts,[]);
  const next=await launch(ctx.state);
  assert.equal(next.els.outlookAccess.checked,true);
  next.els.outlookAccess.checked=false;
  await next.els.outlookAccess.onchange();
  assert.deepEqual([...ctx.state.grants],['https://mail.google.com/*']);
  ctx.state.grants.add('https://outlook.live.com/*');
  await next.onAdded();
  assert.equal(next.els.outlookAccess.indeterminate,true);
  ctx.state.grants.clear();
  await next.onRemoved();
  assert.equal(next.els.outlookAccess.indeterminate,false);
  assert.equal(next.els.gmailAccess.checked,false);
  assert.deepEqual(next.permissions,[]);
});

test('late permission results cannot overwrite newer grants or errors',async()=>{
  for(const mode of ['stale grant','stale error','new error']){
    const ctx=await launch(),{els}=ctx;
    const older=Promise.withResolvers();
    chrome.permissions.getAll=()=>older.promise;
    const pending=ctx.onAdded();
    chrome.permissions.getAll=async()=>{
      if(mode==='new error')throw Error('unavailable');
      return {origins:['https://*.mail.yahoo.com/*']};
    };
    await ctx.onRemoved();
    if(mode==='stale error')older.reject(Error('old failure'));
    else older.resolve({origins:['https://mail.google.com/*']});
    await pending;
    assert.equal(els.gmailAccess.checked,false);
    assert.equal(els.yahooAccess.checked,mode!=='new error');
    assert.equal(els.yahooAccess.disabled,mode==='new error');
    if(mode==='new error')assert.match(els.accessStatus.textContent,/Could not check/);
    else assert.equal(els.accessStatus.textContent,'');
  }
});

test('overlapping permission changes request only once and unlock after the prompt settles',async()=>{
  const ctx=await launch(),{els}=ctx;
  els.keyToggle.click();
  const prompt=Promise.withResolvers();
  const request=chrome.permissions.request;
  const attempts=[];
  chrome.permissions.request=async access=>{
    attempts.push(access);
    await prompt.promise;
    return request(access);
  };
  els.gmailAccess.checked=true;
  const pending=els.gmailAccess.onchange();
  await ctx.onAdded();
  for(const box of [els.gmailAccess,els.outlookAccess,els.yahooAccess])assert.equal(box.disabled,true);
  // Simulate another change already queued before the controls were disabled.
  els.yahooAccess.checked=true;
  const overlap=els.yahooAccess.onchange();
  prompt.resolve();
  await Promise.all([pending,overlap]);
  assert.deepEqual(attempts,[{origins:['https://mail.google.com/*']}]);
  assert.equal(els.gmailAccess.checked,true);
  assert.equal(els.yahooAccess.checked,false);
  assert.equal(els.yahooAccess.disabled,false);
  els.yahooAccess.checked=true;
  await els.yahooAccess.onchange();
  assert.equal(attempts.length,2);
  assert.equal(els.yahooAccess.checked,true);
});

test('webmail permission recovery clears the lookup warning and restores controls',async()=>{
  const ctx=await launch(),{els}=ctx;
  const getAll=chrome.permissions.getAll;
  chrome.permissions.getAll=async()=>{throw Error('private')};
  await ctx.onRemoved();
  assert.match(els.accessStatus.textContent,/Could not check/);
  assert.equal(els.gmailAccess.disabled,true);
  chrome.permissions.getAll=getAll;
  ctx.state.grants.add('https://mail.google.com/*');
  await ctx.onAdded();
  assert.equal(els.gmailAccess.disabled,false);
  assert.equal(els.gmailAccess.checked,true);
  assert.equal(els.accessStatus.textContent,'');
});

test('Settings restores actual grants on denial and handles permission errors safely',async()=>{
  const ctx=await launch(),{els}=ctx;
  ctx.deniedOrigin='https://mail.google.com/*';
  els.gmailAccess.checked=true;
  await els.gmailAccess.onchange();
  assert.equal(els.gmailAccess.checked,false);
  assert.match(els.accessStatus.textContent,/unchanged/);
  ctx.state.grants.add(ctx.deniedOrigin);
  chrome.permissions.remove=async()=>{throw Error('private')};
  await els.gmailAccess.onchange();
  assert.equal(els.gmailAccess.checked,true);
  assert.match(els.accessStatus.textContent,/Could not change/);
  const getAll=chrome.permissions.getAll;
  chrome.permissions.getAll=async()=>{throw Error('private')};
  await ctx.onRemoved();
  assert.equal(els.gmailAccess.disabled,true);
  assert.match(els.accessStatus.textContent,/Could not check/);
  chrome.permissions.getAll=getAll;
  await ctx.onAdded();
  assert.match(els.accessStatus.textContent,/Could not change/);
});

test('a rejected session key stays blocked across reopen, storage moves, and failed drafts',async()=>{
  const ctx=await ready();
  ctx.denied=true;
  await ctx.els.check.click();
  const next=await launch(ctx.state),{els}=next;
  els.send.click();
  assert.equal(els.keyText.textContent,'Key invalid');
  assert.equal(els.keyText.className,'keystate invalid');
  els.remember.checked=true;
  await els.remember.onchange();
  assert.equal(next.state.record.denied,true);
  next.denied=true;
  els.key.value=ctx.state.expectedKeys.haus='synthetic-wrong';
  els.key.oninput();
  await els.save.click();
  ctx.state.expectedKeys.haus='demo';
  assert.equal(els.checkStatus.textContent,'Check failed');
  assert.equal(els.keyInfo.textContent,'');
  assert.equal(next.state.record.denied,true);
  els.done.click();
  assert.equal(els.send.textContent,'Review Settings');
  els.send.click();
  els.remember.checked=false;
  await els.remember.onchange();
  const moved=await launch(next.state);
  assert.equal(moved.els.keyText.textContent,'Key invalid');
  await moved.save();
  assert.equal((await launch(next.state)).els.keyText.textContent,'Saved for this session');
});

test('connection failures are temporary badges and never invalidate a stored key',async t=>{
  const ctx=await readyWithOrg(),{els}=ctx;
  t.mock.timers.enable({apis:['setTimeout']});
  els.keyToggle.click();
  t.mock.method(global,'fetch',async()=>{throw Error('private')});
  for(const {button,badge,storage,lookup:detail} of keyCheckControls(els)){
    await button.click();
    assert.equal(badge.textContent,'Connection failed');
    assert.equal(badge.className,'keystate invalid');
    assert.doesNotMatch(badge.title,/private/);
    assert.equal(detail.hidden,true);
    assert.equal(badge.attributes['aria-describedby'],detail.id);
    assertBadgeExpires(t,badge,storage);
  }
  els.done.click();
  addOrg(ctx,'Still enabled');
  assert.equal(els.send.textContent,'Submit Reports');
});

test('an invalid Spam.org key is isolated, stays rejected on temporary failures, and can be forgotten',async()=>{
  const ctx=await readyWithOrg();
  ctx.orgCheckStatus=403;
  await ctx.els.orgCheck.click();
  const next=await launch(ctx.state),{els}=next;
  assert.equal(els.orgKeyText.textContent,'Key invalid');
  assert.equal(els.keyText.textContent,'Saved for this session');
  next.orgCheckStatus=429;
  await els.orgCheck.click();
  els.keyToggle.click();
  assert.equal(els.orgKeyText.textContent,'Key invalid');
  await els.orgForget.click();
  assert.equal((await launch(ctx.state)).els.orgKeyText.textContent,'Not configured');
});

async function rejectedKeyWithFailedWrite(){
  const ctx=await ready(),{els,state}=ctx;
  els.keyToggle.click();
  els.remember.checked=true;
  await els.remember.onchange();
  state.failWrite=true;
  ctx.denied=true;
  await els.check.click();
  assert.match(els.keyInfo.textContent,/Could not save the key status/);
  return ctx;
}

test('failure to persist rejection blocks this window and warns without exposing storage errors',async()=>{
  const ctx=await rejectedKeyWithFailedWrite(),{els,state}=ctx;
  els.done.click();
  assert.equal(els.send.textContent,'Review Settings');
  els.send.click();
  ctx.denied=false;
  await els.check.click();
  assert.equal(els.keyText.textContent,'Key invalid');
  assert.equal(els.checkStatus.hidden,true);
  state.failWrite=false;
  await els.check.click();
  assert.equal(els.checkStatus.textContent,'Check passed');
});

test('failed replacement cannot unblock a key whose rejection could not be saved',async()=>{
  const ctx=await rejectedKeyWithFailedWrite(),{els,state}=ctx;
  const previous=state.record;
  ctx.denied=false;
  state.expectedKeys.haus='replacement';
  els.key.value='replacement';
  els.key.oninput();
  await els.save.click();
  assert.equal(ctx.checks,2);
  assert.match(els.keyInfo.textContent,/Could not save this key/);
  assert.equal(state.record,previous);
  assert.equal(els.keyText.textContent,'Key invalid');
  els.done.click();
  assert.equal(els.send.textContent,'Review Settings');
});
