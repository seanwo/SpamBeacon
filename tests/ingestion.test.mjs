import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import {launch,source,ready,counts,original} from './helpers/window.mjs';

test('Shift+Tab from the paste box returns to its toggle without closing the panel',async()=>{
  const {els}=await ready();
  els.pasteToggle.click();
  const unexpected=()=>assert.fail('intercepted a normal keystroke');
  els.paste.onkeydown({key:'Tab',preventDefault:unexpected});
  els.paste.onkeydown({key:'V',shiftKey:true,metaKey:true,preventDefault:unexpected});
  els.paste.onkeydown({key:'Tab',shiftKey:true,ctrlKey:true,preventDefault:unexpected});
  assert.equal(document.activeElement,els.paste);
  let prevented=false;
  els.paste.onkeydown({key:'Tab',shiftKey:true,preventDefault(){prevented=true}});
  assert.equal(prevented,true);
  assert.equal(document.activeElement,els.pasteToggle);
  assert.equal(els.pastePanel.hidden,false);
  assert.equal(els.pasteToggle.attributes['aria-expanded'],'true');
  els.pasteToggle.click();
  assert.equal(els.pastePanel.hidden,true);
  assert.equal(document.activeElement,els.pasteToggle);
});

test('paste box accepts one complete original per paste, closes and never submits',async()=>{
  const ctx=await ready(),{els}=ctx;
  assert.equal(els.add,undefined);
  els.pasteToggle.click();
  assert.equal(document.activeElement,els.paste);
  els.paste.value='existing text';
  ctx.paste('incomplete');
  counts(els,0,0,0,0);
  assert.equal(els.pastePanel.hidden,false);
  assert.equal(els.paste.value,'');
  assert.equal(document.activeElement,els.paste);
  assert.equal(els.pasteToggle.attributes['aria-expanded'],'true');
  assert.match(els.notice.textContent,/Complete original message source required/);
  for(const result of ['Message added.','Already added.']){
    ctx.paste(original('Retry'));
    counts(els,1,1,0,0);
    assert.equal(els.notice.textContent,result);
    assert.equal(els.paste.value,'');
    assert.equal(els.pastePanel.hidden,true);
    assert.equal(els.pasteToggle.attributes['aria-expanded'],'false');
    assert.equal(document.activeElement,els.pasteToggle);
  }
  ctx.paste('invalid');
  assert.equal(els.cancelPaste,undefined);
  els.paste.value='leftover text';
  els.pasteToggle.click();
  assert.equal(els.pasteToggle.attributes['aria-expanded'],'false');
  assert.equal(els.paste.value,'');
  assert.equal(els.pastePanel.hidden,true);
  assert.equal(document.activeElement,els.pasteToggle);
  assert.deepEqual(ctx.posts,[]);
  assert.deepEqual(ctx.orgPosts,[]);
  assert.deepEqual(ctx.permissions,[]);
});

test('settings, dialogs and other editable controls keep native paste',async()=>{
  const {els}=await ready();
  const nativePaste=target=>document.onpaste({target,
    clipboardData:{getData:()=>assert.fail('Read unrelated paste')},
    preventDefault:()=>assert.fail('Blocked native paste')});
  els.keyToggle.click();
  nativePaste(els.key);
  els.done.click();
  for(const field of ['input','textarea','[contenteditable]','dialog']){
    nativePaste({closest:selector=>selector.split(',').includes(field)});
  }
  counts(els,0,0,0,0);
});

test('paste, file picker and drag and drop retain distinct messages without submitting',async()=>{
  const ctx=await ready(),{els}=ctx;
  assert.equal(els.pastePanel.hidden,true);
  assert.equal(els.filePanel.hidden,true);
  els.pasteToggle.click();assert.equal(els.pastePanel.hidden,false);
  els.fileToggle.click();assert.equal(els.pastePanel.hidden,true);
  assert.equal(els.filePanel.hidden,false);
  els.files.files=[new File([source('One')],'one.eml'),new File([source('Two')],'two.eml')];
  await els.files.onchange();
  counts(els,2,2,0,0);
  assert.equal(els.filePanel.hidden,true);
  assert.equal(els.notice.textContent,'2 added');
  assert.ok(els.list.children.every(card=>card.attributes['data-capture']==='added'));
  await document.ondrop({preventDefault(){},dataTransfer:{files:[new File([source('Three')],'three.eml')]}});
  assert.equal(els.notice.textContent,'Message added.');
  assert.equal(els.noticeIcon.attributes.href,'#statusCheck');
  assert.equal(els.list.children[0].attributes['data-capture'],'added');
  const event={clipboardData:{getData:()=>source('Four')},preventDefault(){},target:{closest:()=>true}};
  document.onpaste(event);counts(els,3,3,0,0);
  event.target.closest=()=>false;document.onpaste(event);
  counts(els,4,4,0,0);
  assert.equal(els.notice.textContent,'Message added.');
  assert.equal(els.list.children[0].attributes['data-capture'],'added');
  assert.equal(ctx.posts.length,0);
});

test('imports summarize additions, duplicates and invalid files without exposing filenames',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const ctx=await ready(),{els}=ctx;
  const file=name=>new File([source(name)],name+'.eml');
  ctx.add('Existing');
  const existing=els.list.children[0];
  els.files.files=[file('One'),file('Two'),file('Three'),file('Existing')];
  await els.files.onchange();
  assert.equal(els.notice.textContent,'3 added · 1 duplicate');
  assert.equal(els.notice.className,'ok');
  assert.equal(existing.attributes['data-capture'],'duplicate');
  els.files.files=[file('One'),file('Two')];
  await els.files.onchange();
  assert.equal(els.notice.textContent,'2 duplicates');
  assert.equal(els.notice.className,'duplicate');
  els.files.files=[file('Four'),file('Two'),new File(['bad'],'private.eml'),new File(['bad'],'private.txt')];
  await els.files.onchange();
  t.mock.timers.tick(30000);
  assert.equal(els.notice.textContent,'1 added · 1 duplicate · 2 invalid');
  assert.equal(els.noticeDetails.hidden,true);
  els.noticeToggle.click();
  assert.equal(els.noticeDetails.hidden,false);
  assert.equal(els.noticeToggle.attributes['aria-expanded'],'true');
  assert.match(els.noticeDetails.textContent,/Complete original message source required/);
  assert.match(els.noticeDetails.textContent,/Select an \.eml file\./);
  assert.doesNotMatch(els.notice.textContent,/private/);
  assert.equal(els.notice.className,'error');
  assert.equal(els.dismissNotice.hidden,true);
  assert.equal(els.dismissImport.hidden,false);
  assert.doesNotMatch(els.noticeDetails.textContent,/private/);
  els.dismissImport.click();
  assert.equal(els.noticeToggle.hidden,true);
  assert.equal(els.noticeDetails.hidden,true);
  assert.equal(els.dismissImport.hidden,true);
  assert.equal(els.notice.textContent,'');
  counts(els,5,5,0,0);
  assert.equal(ctx.posts.length,0);
});

test('incomplete originals give the same banner across inputs and leave the paste box empty',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const ctx=await ready(),{els}=ctx;
  const bad='incomplete private text';
  for(const attempt of [
    ()=>ctx.paste(bad),
    ()=>document.onpaste({clipboardData:{getData:()=>bad},preventDefault(){}}),
    ()=>ctx.capture({raw:bad}),
    ()=>document.ondrop({preventDefault(){},dataTransfer:{files:[new File([bad],'private.eml')]}})
  ]){
    els.notice.textContent='';
    await attempt();
    t.mock.timers.tick(2999);
    assert.equal(els.notice.className,'error');
    assert.equal(els.notice.textContent,'Complete original message source required.');
    t.mock.timers.tick(1);
    assert.equal(els.notice.textContent,'');
    assert.equal(document.activeElement,els.paste);
    assert.equal(els.paste.value,'');
    assert.equal(els.pastePanel.hidden,false);
  }
  counts(els,0,0,0,0);
});

test('dismissing a file error returns keyboard focus to the open file picker control',async()=>{
  const {els}=await ready();
  els.fileToggle.click();
  els.files.files=[new File(['invalid'],'invalid.eml')];
  await els.files.onchange();
  assert.equal(els.filePanel.hidden,false);
  assert.equal(els.dismissNotice.hidden,false);
  els.dismissNotice.focus();
  els.dismissNotice.click();
  assert.equal(document.activeElement,els.choose);
  assert.equal(els.notice.textContent,'');
});

test('dismissing a timed error keeps paste ready and leaves the next banner on its own timer',async t=>{
  const ctx=await ready(),{els}=ctx;
  t.mock.timers.enable({apis:['setTimeout']});
  assert.equal(els.dismissNotice.hidden,true);
  ctx.paste('incomplete');
  assert.equal(els.dismissNotice.hidden,false);
  assert.equal(els.noticeIcon.attributes.href,'#statusAlert');
  assert.equal(els.notice.textContent,'Complete original message source required.');
  t.mock.timers.tick(1000);
  els.dismissNotice.focus();
  els.dismissNotice.click();
  assert.equal(els.notice.textContent,'');
  assert.equal(els.notice.className,'');
  assert.equal(els.noticeIcon.attributes.href,'#information');
  assert.equal(els.dismissNotice.hidden,true);
  assert.equal(document.activeElement,els.paste);
  ctx.add('Retry');
  t.mock.timers.tick(2999);
  assert.equal(els.notice.textContent,'Message added.');
  assert.equal(els.dismissNotice.hidden,false);
  t.mock.timers.tick(1);
  assert.equal(els.dismissNotice.hidden,true);
  counts(els,1,1,0,0);
});

test('ingestion feedback keeps delivery warnings visible until the next submission',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const ctx=await ready(),{els}=ctx;
  ctx.add('First');
  ctx.answers.push(429);
  await ctx.send();
  assert.equal(els.dismissNotice.hidden,true);
  await ctx.capture({raw:source('First')});
  assert.equal(els.notice.textContent,'Already added.');
  assert.equal(els.noticeIcon.attributes.href,'#information');
  assert.equal(els.dismissNotice.hidden,false);
  els.dismissNotice.click();
  assert.equal(els.notice.textContent,'');
  t.mock.timers.tick(30000);
  assert.equal(els.notice.textContent,'');
  assert.match(els.deliveryWarning.textContent,/Rate limited/);
  await ctx.send();
  assert.equal(els.deliveryWarning.textContent,'');
  assert.equal(els.notice.textContent,'All reports submitted.');
  assert.equal(els.dismissNotice.hidden,false);
  els.dismissNotice.click();
  assert.equal(els.notice.textContent,'');
  counts(els,1,0,1,0);
});

test('ingestion banners expire with highlights without clearing a newer result or error',async t=>{
  const ctx=await ready(),{els}=ctx;
  t.mock.timers.enable({apis:['setTimeout']});
  ctx.add('First');
  const card=els.list.children[0];
  t.mock.timers.tick(2999);
  assert.equal(els.notice.textContent,'Message added.');
  t.mock.timers.tick(1);
  assert.equal(card.attributes['data-capture'],undefined);
  assert.equal(els.notice.textContent,'');
  ctx.add('First');
  t.mock.timers.tick(1000);
  ctx.paste('invalid');
  t.mock.timers.tick(2500);
  assert.match(els.notice.textContent,/Complete original message source required/);
  ctx.paste('x'.repeat(150001));
  t.mock.timers.tick(3000);
  assert.equal(els.notice.textContent,'Message exceeds the 150 KB limit.');
  ctx.add('First');
  await ctx.send();
  t.mock.timers.tick(3000);
  assert.equal(els.notice.textContent,'All reports submitted.');
});

test('overlapping picker and drop imports block clearing and submission until both finish',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('Existing');
  const picker=Promise.withResolvers(),drop=Promise.withResolvers();
  const pendingFile=read=>({name:'synthetic.eml',size:100,arrayBuffer:()=>read.promise});
  els.files.files=[pendingFile(picker)];
  const first=els.files.onchange();
  const second=document.ondrop({preventDefault(){},dataTransfer:{files:[pendingFile(drop)]}});
  assert.equal(els.clear.disabled,true);
  assert.equal(els.send.disabled,true);
  drop.resolve(new TextEncoder().encode(source('Dropped')).buffer);
  await second;
  counts(els,2,2,0,0);
  assert.equal(els.clear.disabled,true);
  assert.equal(els.send.disabled,true);
  picker.resolve(new TextEncoder().encode(source('Picked')).buffer);
  await first;
  counts(els,3,3,0,0);
  assert.equal(els.clear.disabled,false);
  assert.equal(els.send.disabled,false);
  assert.deepEqual(ctx.posts,[]);
});

test('file picker and drag indicators stay local to Review',async t=>{
  const {els}=await launch();
  const choose=t.mock.method(els.files,'click',()=>{});
  els.choose.click();
  assert.equal(choose.mock.callCount(),1);
  const drop=t.mock.method(els.drop.classList,'toggle');
  const toggle=t.mock.method(els.fileToggle.classList,'toggle');
  document.ondragover({preventDefault(){}});
  document.ondragleave();
  els.keyToggle.click();
  document.ondragover({preventDefault(){}});
  await document.ondrop({preventDefault(){},dataTransfer:{files:[new File([source('Skipped')],'test.eml')]}});
  for(const indicator of [drop,toggle]){
    assert.deepEqual(indicator.mock.calls.map(call=>call.arguments),[
      ['over',true],['over',false],['over',false],['over',false]
    ]);
  }
  counts(els,0,0,0,0);
});

test('webmail headings and file size guidance match the supported providers and byte limit',async()=>{
  const {els}=await ready();
  assert.equal(els.yahooName.textContent,'Yahoo Mail');
  assert.equal(els.protonName.textContent,'Proton Mail');
  assert.equal(els.gmailName.textContent,'Gmail');
  assert.equal(els.outlookName.textContent,'Outlook.com (Hotmail)');
  assert.equal(els.fileLimit.textContent,'150 KB');
  assert.equal(els.importLimit.textContent,'150 KB');
});

test('multi-file size errors stay on one line and use too large for any count',async()=>{
  const {els}=await ready();
  const file=name=>new File([source(name)],name+'.eml');
  const large=new File(['x'.repeat(150001)],'private.eml');
  els.files.files=[file('One'),file('Two'),file('One'),large];
  await els.files.onchange();
  assert.equal(els.notice.textContent,'2 added · 1 duplicate · 1 too large');
  assert.equal(els.dismissImport.hidden,false);
  els.files.files=[large,large];
  await els.files.onchange();
  assert.equal(els.notice.textContent,'2 too large');
  assert.equal(els.dismissImport.hidden,false);
  els.files.files=[large];
  await els.files.onchange();
  assert.equal(els.notice.textContent,'Message exceeds the 150 KB limit.');
  assert.equal(els.dismissImport.hidden,true);
});
