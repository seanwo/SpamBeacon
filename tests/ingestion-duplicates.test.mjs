import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import {source,ready,removeButton,counts,checkbox,original,addOrg,enableOrg,authorizedBrowser} from './helpers/window.mjs';

test('Paste source then Capture recognizes different line endings and keeps the pasted original',async()=>{
  const ctx=await ready(),{els}=ctx;
  const pasted=original('From browser').replaceAll('\r\n','\n')+'\n';
  ctx.paste(pasted);
  const card=els.list.children[0];
  authorizedBrowser(ctx,{id:23,url:'https://mail.google.com/mail/u/0/?view=om'});
  await els.capture.click();
  counts(els,1,1,0,0);
  assert.equal(els.captureLabel.textContent,'Capture');
  assert.equal(els.notice.textContent,'Already added.');
  assert.equal(els.notice.className,'duplicate');
  assert.equal(els.list.children[0],card);
  assert.equal(card.attributes['data-capture'],'duplicate');
  await ctx.send();
  assert.deepEqual(ctx.posts,[pasted]);
  await ctx.capture({raw:original('From browser')+'\r\n\r\n'});
  counts(els,1,0,1,0);
  assert.equal(els.send.disabled,true);
});

test('toolbar capture, clipboard, manual paste and file import share one duplicate check',async()=>{
  const ctx=await ready(),{els}=ctx;
  const raw=original('Same message');
  await ctx.capture({raw});
  const copy=raw.replaceAll('\r\n','\n').replace('Same message','Same\n\tmessage');
  document.onpaste({clipboardData:{getData:()=>copy},preventDefault(){},target:{closest:()=>false}});
  ctx.paste(copy);
  els.files.files=[new File([copy+'\n'],'same.eml')];
  await els.files.onchange();
  counts(els,1,1,0,0);
  await ctx.send();
  assert.deepEqual(ctx.posts,[raw]);
  removeButton(els.list.children[0]).click();
  await ctx.capture({raw:copy});
  counts(els,1,1,0,0);
  assert.equal(els.captureLabel.textContent,'Capture');
  assert.equal(els.notice.textContent,'Message added.');
  assert.equal(els.notice.className,'ok');
});

test('similar deliveries and reused Message-IDs do not mask distinct messages',async()=>{
  const ctx=await ready(),{els}=ctx;
  const raw='Message-ID: <same@example.invalid>\r\nReceived: by mx1\r\n'+original('Same subject');
  for(const text of [raw,raw.replace('mx1','mx2'),raw.replace('Test message','Test  message'),
    raw.replace('same@','new@'),raw.replace('Test message','Different body')]){
    await ctx.capture({raw:text});
  }
  counts(els,5,5,0,0);
});

test('recapture across formats preserves the original and retries only Spam.org',async()=>{
  const ctx=await ready(),{els}=ctx;
  await enableOrg(ctx);
  const card=addOrg(ctx,'Retry');
  ctx.orgAnswers.push(429);
  await ctx.send();
  await ctx.capture({raw:original('Retry').replaceAll('\r\n','\n')});
  counts(els,1,0,0,1);
  assert.equal(checkbox(card).checked,true);
  await ctx.send();
  assert.deepEqual(ctx.posts,[original('Retry')]);
  assert.match(els.retryWarning.textContent,/Check My Complaints before retrying/);
  assert.deepEqual(ctx.orgPosts.map(p=>p.body),[original('Retry'),original('Retry')]);
});

test('paste and file duplicates scroll to the original and restart the three-second highlight',async t=>{
  const ctx=await ready(),{els}=ctx;
  t.mock.timers.enable({apis:['setTimeout']});
  ctx.add('First');
  const card=els.list.children[0];
  assert.equal(els.notice.textContent,'Message added.');
  assert.equal(card.attributes['data-capture'],'added');
  t.mock.timers.tick(2000);
  ctx.add('Second');
  card.offsetTop=125;
  const text=source('First');
  for(const repeat of [
    ()=>ctx.add('First'),
    ()=>document.onpaste({clipboardData:{getData:()=>text},preventDefault(){}}),
    ()=>document.ondrop({preventDefault(){},dataTransfer:{files:[new File([text],'copy.eml')]}})
  ]){
    els.list.scrollTop=0;
    await repeat();
    assert.equal(els.list.scrollTop,125);
    assert.equal(els.notice.textContent,'Already added.');
    assert.equal(els.notice.className,'duplicate');
    assert.equal(card.attributes['data-capture'],'duplicate');
    t.mock.timers.tick(1000);
    assert.equal(card.attributes['data-capture'],'duplicate');
  }
  t.mock.timers.tick(1999);
  assert.equal(card.attributes['data-capture'],'duplicate');
  t.mock.timers.tick(1);
  assert.equal(card.attributes['data-capture'],undefined);
  assert.equal(els.notice.textContent,'');
  counts(els,2,2,0,0);
});

test('multipart header indentation matches in either order without changing body or attachment data',async()=>{
  const raw=[
    'From: Example <sender@example.invalid>','Date: 1 Jan 2025','Subject: Parts',
    'Content-Type: multipart/mixed;', ' boundary="outer.demo"', '',
    '--outer.demo','Content-Type: multipart/related; boundary=inner', '',
    '--inner','Content-Type: text/plain', '', 'A  B', 'C\tD',
    '--inner','Content-Type: application/octet-stream;',
    '\tname="sample.dat"','Content-Disposition: attachment;',
    '\tfilename="sample.dat"','Content-Transfer-Encoding: base64', '',
    'QUJD','--inner--','--outer.demo--'
  ].join('\r\n');
  const copy=raw.replaceAll('\r\n','\n').replace('\n\tname=', '\n    name=').replace('\n\tfilename=', ' filename=');
  for(const captureFirst of [true,false]){
    const ctx=await ready(),{els}=ctx;
    const paste=()=>{ctx.paste(copy)};
    if(captureFirst){await ctx.capture({raw});paste()}
    else{paste();await ctx.capture({raw})}
    counts(els,1,1,0,0);
    assert.equal(els.notice.textContent,'Already added.');
    await ctx.capture({raw:raw.replaceAll('\n\t','\n\u00a0').replace('\n boundary','\n\u00a0boundary')});
    counts(els,1,1,0,0);
    await ctx.send();
    assert.deepEqual(ctx.posts,[captureFirst?raw:copy]);
    for(const message of [raw.replace('A  B','A B'),raw.replace('C\tD','C D'),
      raw.replace('QUJD','QUJE'),raw.replace('sample.dat','another.dat')]){
      await ctx.capture({raw:message});
    }
    counts(els,5,4,1,0);
  }
});

test('Capture and Paste recognize a nonbreaking space in a MIME part in either order',async()=>{
  const captured=[
    'From: Demo <demo@example.invalid>','Date: 1 Jan 2025','Subject: Space test',
    'Content-Type: multipart/mixed; boundary="demo"', '',
    '--demo','Content-Type: application/octet-stream','','x\u00a0y\u001ez','--demo--'
  ].join('\r\n');
  const pasted=captured.replaceAll('\r\n','\n').replace('\u00a0',' ');
  for(const captureFirst of [true,false]){
    const ctx=await ready(),{els}=ctx;
    const paste=()=>{ctx.paste(pasted)};
    if(captureFirst)await ctx.capture({raw:captured});
    else paste();
    const first=els.list.children[0];
    if(captureFirst)paste();
    else await ctx.capture({raw:captured});
    counts(els,1,1,0,0);
    assert.equal(els.list.children[0],first);
    assert.equal(els.notice.textContent,'Already added.');
    assert.equal(first.attributes['data-capture'],'duplicate');
    await ctx.send();
    assert.deepEqual(ctx.posts,[captureFirst?captured:pasted]);
  }
});

test('space substitution never ignores a changed payload or folds two distinct files',async()=>{
  const ctx=await ready(),{els}=ctx;
  const raw=source('Spacing');
  const nbsp=raw.replace('Test message','Test\u00a0message');
  await ctx.capture({raw:nbsp});
  for(const body of ['Test  message','Test\tmessage','Testmessage','Test message!']){
    document.onpaste({clipboardData:{getData:()=>raw.replace('Test message',body)},preventDefault(){}});
  }
  counts(els,5,5,0,0);
  document.onpaste({clipboardData:{getData:()=>raw},preventDefault(){}});
  assert.equal(els.notice.textContent,'Already added.');
  els.clear.click();els.clearConfirm.click();
  els.files.files=[new File([raw],'first.eml'),new File([nbsp],'second.eml')];
  await els.files.onchange();
  counts(els,2,2,0,0);
});

test('file-first duplicates remember matching Capture and Paste paths in either order',async()=>{
  for(const captureFirst of [true,false]){
    const ctx=await ready(),{els}=ctx;
    const raw=source('Mixed inputs'),variant=raw.replace('Test message','Test\u00a0message');
    els.files.files=[new File([raw],'original.eml')];
    await els.files.onchange();
    const card=els.list.children[0];
    const paste=text=>document.onpaste({clipboardData:{getData:()=>text},preventDefault(){}});
    if(captureFirst){await ctx.capture({raw});paste(variant)}
    else{paste(raw);await ctx.capture({raw:variant})}
    counts(els,1,1,0,0);
    assert.equal(els.list.children[0],card);
    assert.equal(els.notice.textContent,'Already added.');
    await ctx.send();
    assert.deepEqual(ctx.posts,[raw]);
    els.files.files=[new File([variant],'different.eml')];
    await els.files.onchange();
    counts(els,2,1,1,0);
  }
});

test('MIME header spacing matches without merging quoted filenames or payloads',async()=>{
  const ctx=await ready();
  const raw=['From: a@example.invalid','Date: today','Content-Type: multipart/mixed; boundary=b','',
    '--b','Content-Disposition: attachment; filename="a  b.txt"','','body  text','--b--'].join('\r\n');
  await ctx.capture({raw});
  for(const space of ['  ','\t','\r\n   '])ctx.paste(raw.replace('; filename',';'+space+'filename'));
  counts(ctx.els,1,1,0,0);
  await ctx.send();
  assert.deepEqual(ctx.posts,[raw]);
  ctx.paste(raw.replace('a  b.txt','a b.txt'));
  ctx.paste(raw.replace('body  text','body text'));
  counts(ctx.els,3,2,1,0);
});
