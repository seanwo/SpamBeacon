import {capturePatterns,inspect} from '../extension/core.mjs';
import {visibleSource,webmailTarget} from '../extension/webmail.mjs';
import {messageMaxBytes} from '../extension/limits.mjs';
import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {pendingCall,settle} from './helpers/timing.mjs';
import {isolatedScript} from './helpers/browser-mock.mjs';
import {profile,launch,source,ready,badge,subject,counts,original,browser,authorizedBrowser} from './helpers/window.mjs';

test('capture failure never opens help and successful capture leaves explicit help choice intact',async()=>{
  const ctx=await ready(),{els}=ctx;
  assert.equal(els.help.hidden,true);
  await ctx.capture({headersOnly:true});
  assert.equal(els.help.hidden,true);
  assert.equal(els.notice.textContent,'Headers only. Open the full source, including the body.');
  els.emptyGuide.click();
  await ctx.capture({raw:source('Captured')});
  assert.equal(els.help.hidden,false);
  counts(els,1,1,0,0);
  document.onkeydown({key:'Escape'});
  assert.equal(document.activeElement,els.captureInfo);
});

function loadWorker({runtime,windows,tabs}){
  let click;
  const file=new URL('../extension/worker.js',import.meta.url);
  const worker=fs.readFileSync(file,'utf8');
  vm.runInNewContext(worker,{URL,chrome:{
    action:{onClicked:{addListener:fn=>{click=fn}}},
    runtime:{getURL:path=>path,...runtime},windows,tabs
  }},{filename:file.href});
  return click;
}

test('toolbar recovers from a failed window lookup and a closed message listener',async()=>{
  let lookups=0;
  const messages=[];
  const click=loadWorker({
    runtime:{
      async getContexts(){
        if(++lookups===1)throw Error('Window closed');
        return [{documentUrl:'report.html',windowId:7,tabId:8}];
      },
      async sendMessage({capture}){
        messages.push(capture);
        if(messages.length===1)throw Error('Listener closed');
      }
    },
    windows:{async update(){}},tabs:{async update(){}}
  });
  for(const id of [1,2,3])click({id,url:'https://mail.google.com/'});
  await settle();
  assert.deepEqual(messages,[2,3]);
});

test('rapid toolbar clicks serialize creation, reuse the review window and pass only a tab ID',async()=>{
  const creation=pendingCall(),calls=[];
  const contexts=[{documentUrl:'other.html',windowId:1,tabId:2}];
  const click=loadWorker({
    runtime:{
      getContexts:async()=>{calls.push('lookup');return contexts},
      sendMessage:async message=>calls.push(['capture',{...message}])
    },
    windows:{
      create:async options=>{
        calls.push(['create',{...options}]);
        await creation.invoke();
        contexts.push({documentUrl:options.url,windowId:7,tabId:8});
      },
      update:async(id,options)=>calls.push(['window',id,{...options}])
    },
    tabs:{update:async(id,options)=>calls.push(['tab',id,{...options}])}
  });
  click({id:41,get url(){throw Error('Do not inspect the address before consent')}});
  click({id:42,url:'https://outlook.live.com/mail/'});
  click({id:43,url:'https://example.invalid/'});
  await creation.started;
  const launch=['lookup',['create',{url:'report.html#41',type:'popup',width:520,height:775,focused:true}]];
  assert.deepEqual(calls,launch);
  creation.resolve();
  await settle();
  const reuse=capture=>['lookup',['window',7,{focused:true}],['tab',8,{active:true}],['capture',{capture}]];
  assert.deepEqual(calls,[...launch,...reuse(42),...reuse(43)]);
});

test('toolbar, Capture and injected source reader agree on supported webmail origins',async()=>{
  const ctx=await ready();
  const launches=[];
  const click=loadWorker({
    runtime:{getContexts:async()=>[]},
    windows:{create:async win=>launches.push(win.url)}
  });
  const supported=['https://mail.google.com','https://outlook.live.com',
    'https://outlook.office.com','https://outlook.office365.com','https://outlook.cloud.microsoft','https://mail.yahoo.com'];
  const unsupportedOutlook=['http://outlook.cloud.microsoft','https://outlook.cloud.microsoft:8443',
    'https://outlook.cloud.microsoft.invalid','https://sub.outlook.cloud.microsoft','https://login.microsoftonline.com'];
  const raw=source('Example');
  const beforeCapture=authorizedBrowser(ctx,{id:23,url:'https://outlook.live.com/mail/0/'});
  ctx.els.keyToggle.click();
  ctx.els.done.click();
  assert.deepEqual(beforeCapture,[]);
  document.getSelection=()=>raw;
  for(const origin of [...supported,...unsupportedOutlook,'http://mail.yahoo.com','https://mail.yahoo.com.invalid','http://mail.google.com','https://outlook.live.com.invalid','https://mail.proton.me','https://www.icloud.com','https://icloud.com','https://example.invalid']){
    const allowed=supported.includes(origin);
    const tab={id:23,url:origin+'/'};
    click(tab);
    await settle();
    assert.equal(launches.pop(),'report.html#23',origin);
    const calls=authorizedBrowser(ctx,tab);
    ctx.listener({capture:23},{id:chrome.runtime.id});
    await settle();
    assert.deepEqual(calls,allowed?[23]:[],origin);
    await ctx.els.capture.click();
    assert.deepEqual(calls,allowed?[23,23]:[],origin);
    location.origin=origin;
    assert.deepEqual(visibleSource(webmailTarget(origin),messageMaxBytes,capturePatterns),allowed?{raw}:{},origin);
  }
  assert.deepEqual(ctx.permissions,[]);
  assert.deepEqual(ctx.posts,[]);
  counts(ctx.els,1,1,0,0);
});

test('overlapping toolbar captures keep both originals and stay busy until both finish',async()=>{
  const ctx=await ready(),{els}=ctx;
  const pending=new Map();
  chrome.scripting={executeScript:({target})=>new Promise(resolve=>pending.set(target.tabId,resolve))};
  for(const id of [41,42])ctx.listener({capture:id},{id:chrome.runtime.id});
  await settle();
  assert.deepEqual([...pending.keys()],[41,42]);
  pending.get(42)([{result:{raw:source('Second')}}]);
  await settle();
  assert.equal(els.capture.disabled,true);
  assert.equal(els.captureLabel.textContent,'Detecting…');
  counts(els,1,1,0,0);
  pending.get(41)([{result:{raw:source('First')}}]);
  await settle();
  assert.equal(els.capture.disabled,false);
  counts(els,2,2,0,0);
  assert.deepEqual(els.list.children.map(subject).sort(),['First','Second']);
  assert.ok(els.list.children.every(card=>card.attributes['data-capture']==='added'));
  assert.equal(els.captureLabel.textContent,'Capture');
  assert.equal(ctx.posts.length,0);
});

test('Capture uses the active tab of the last normal window and ignores rapid clicks',async()=>{
  const ctx=await ready(),{els}=ctx;
  const calls=authorizedBrowser(ctx,{id:23,url:'https://mail.google.com/mail/u/0/?view=om'});
  const started=els.capture.click();
  assert.equal(els.capture.disabled,true);
  assert.equal(els.captureLabel.textContent,'Detecting…');
  // Also exercise the handler's own guard against an already queued click.
  els.capture.onclick();
  await started;
  assert.deepEqual(calls,[23]);
  assert.equal(els.capture.disabled,false);
  assert.equal(els.captureLabel.textContent,'Capture');
  assert.equal(els.notice.textContent,'Message added.');
  assert.equal(els.notice.className,'ok');
  const first=els.list.children[0];
  assert.equal(first.attributes['data-capture'],'added');
  await ctx.send();
  ctx.add('Another');
  first.offsetTop=140;
  await ctx.capture({raw:original('From browser')});
  counts(els,2,1,1,0);
  assert.equal(els.list.scrollTop,140);
  assert.equal(els.captureLabel.textContent,'Capture');
  assert.equal(els.notice.textContent,'Already added.');
  assert.equal(els.notice.className,'duplicate');
  assert.equal(first.attributes['data-capture'],'duplicate');
  assert.equal(badge(first),'Spamhaus · Submitted');
  assert.deepEqual(ctx.permissions,[]);
  assert.deepEqual(ctx.posts,[original('From browser')]);
});

for(const url of ['https://mail.google.com/mail/u/0/?view=om','https://outlook.live.com/mail/0/','https://mail.yahoo.com/']){
  test('successive Capture clicks read the current message and active tab on '+new URL(url).hostname,async()=>{
    const ctx=await ready(),{els}=ctx;
    authorizedBrowser(ctx,{id:23,url});
    const calls=[];
    let raw;
    chrome.scripting.executeScript=async({target})=>{
      calls.push(target.tabId);
      return [{result:{raw}}];
    };
    async function capture(name){
      raw=original(name);
      await els.capture.click();
      assert.equal(els.capture.disabled,false);
      assert.equal(els.captureLabel.textContent,'Capture');
      assert.equal(subject(els.list.children[0]),name);
    }
    await capture('First');
    await capture('Second');
    chrome.tabs.query=async()=>[{id:24,url}];
    await capture('Third');
    await capture('Third');
    assert.equal(els.notice.textContent,'Already added.');
    assert.deepEqual(calls,[23,23,24,24]);
    counts(els,3,3,0,0);
    assert.deepEqual(ctx.posts,[]);
  });
}

test('toolbar opens quietly without a source and leaves existing feedback intact on reuse',async()=>{
  const state=profile(),tabs=[];
  chrome.scripting={executeScript:async({target})=>{
    tabs.push(target.tabId);
    return [{result:{}}];
  }};
  const ctx=await launch(state,undefined,'#42'),{els}=ctx;
  assert.deepEqual(tabs,[42]);
  assert.equal(els.capture.disabled,false);
  assert.equal(els.notice.textContent||'','');
  assert.equal(els.review.hidden,false);
  ctx.add('Pasted');
  await ctx.capture({});
  assert.equal(els.notice.textContent,'Message added.');
  assert.equal(els.notice.className,'ok');
  counts(els,1,1,0,0);
  assert.deepEqual(ctx.posts,[]);
});

test('Capture hints last three seconds and single source errors last five',async t=>{
  const ctx=await ready(),{els}=ctx;
  t.mock.timers.enable({apis:['setTimeout']});
  authorizedBrowser(ctx,{id:23,url:'https://outlook.live.com/'});
  chrome.scripting.executeScript=async()=>[{result:{}}];
  await els.capture.click();
  assert.equal(els.notice.className,'hint');
  assert.equal(els.noticeIcon.attributes.href,'#information');
  assert.equal(els.notice.textContent,'No source found. Open the message source and try again.');
  t.mock.timers.tick(2999);
  assert.match(els.notice.textContent,/No source found/);
  t.mock.timers.tick(1);
  assert.equal(els.notice.textContent,'');
  for(const attempt of [
    ()=>ctx.capture({headersOnly:true}),
    ()=>ctx.capture({large:true}),
    ()=>ctx.paste('x'.repeat(150001)),
    ()=>document.ondrop({preventDefault(){},dataTransfer:{files:[new File(['bad'],'wrong.txt')]}})
  ]){
    await attempt();
    t.mock.timers.tick(4999);
    assert.equal(els.notice.className,'error');
    assert.ok(els.notice.textContent);
    t.mock.timers.tick(1);
    assert.equal(els.notice.textContent,'');
  }
});

test('masked, unsupported and discarded tabs replace stale notices without reading the page',async()=>{
  for(const tab of [{id:23},{id:23,url:'https://mail.google.com.example.invalid/mail/'},
    {id:23,url:'https://mail.google.com/',discarded:true},undefined]){
    const ctx=await ready(),{els}=ctx;
    const calls=browser(ctx,tab);
    ctx.paste('invalid');
    assert.match(els.notice.textContent,/Complete original message source required/);
    await els.capture.click();
    assert.deepEqual(calls,[]);
    assert.equal(els.capture.disabled,false);
    assert.equal(els.captureLabel.textContent,'Capture');
    if(tab&&!tab.url)assert.equal(els.accessTip.hidden,false);
    else{
      assert.equal(els.notice.textContent,'No source found. Check the active tab and site access.');
      assert.equal(els.notice.className,'hint');
    }
    counts(els,0,0,0,0);
    assert.deepEqual(ctx.permissions,[]);
    ctx.listener({capture:23},{id:chrome.runtime.id});
    await settle();
    assert.deepEqual(calls,[]);
    chrome.tabs.get=async id=>({id,url:'https://mail.google.com/'});
    await ctx.capture({raw:original('Toolbar')});
    counts(els,1,1,0,0);
  }
});

test('capture errors stay local, re-enable the button and never display browser internals',async()=>{
  const ctx=await ready(),{els}=ctx;
  authorizedBrowser(ctx,{id:12,url:'https://mail.google.com/'});
  chrome.scripting.executeScript=async()=>{throw Error('sensitive browser details')};
  await els.capture.click();
  assert.equal(els.captureLabel.textContent,'Capture');
  assert.equal(els.notice.textContent,'Capture failed. Reopen the source or use Paste source.');
  assert.doesNotMatch(els.notice.textContent,/sensitive/);
  assert.equal(els.capture.disabled,false);
  await ctx.capture({large:true});
  assert.equal(els.captureLabel.textContent,'Capture');
  assert.equal(els.notice.textContent,'Message exceeds the 150 KB limit.');
  await ctx.capture({headersOnly:true});
  assert.equal(els.notice.textContent,'Headers only. Open the full source, including the body.');
  counts(els,0,0,0,0);
});

async function captureScript(url){
  const ctx=await ready();
  authorizedBrowser(ctx,{id:23,url});
  let script;
  chrome.scripting.executeScript=async options=>{script=options;return [{result:{}}]};
  await ctx.els.capture.click();
  return {func:script.func,args:JSON.parse(JSON.stringify(script.args))};
}

test('isolated capture rechecks the exact tab origin and limit before reading a selection',async()=>{
  const origin='https://outlook.live.com';
  const {func,args:[target,limit,patterns]}=await captureScript(origin+'/mail/0/');
  assert.deepEqual(target,{id:'outlook',origin});
  assert.equal(limit,150000);
  let reads=0;
  const raw=source('Example');
  const location={origin:'https://mail.google.com'};
  const document={getSelection:()=>{reads++;return raw}};
  const read=isolatedScript(func,{location,document,TextEncoder});
  for(const next of ['https://example.invalid','https://outlook.office.com','https://mail.google.com']){
    location.origin=next;
    assert.deepEqual({...read(target,limit,patterns)},{});
  }
  location.origin=origin;
  assert.deepEqual({...read(target,undefined,patterns)},{});
  assert.deepEqual({...read(target,limit)},{});
  assert.deepEqual({...read({id:'unknown',origin},limit,patterns)},{});
  assert.equal(reads,0);
  assert.equal(read(target,10,patterns).large,true);
  assert.equal(read(target,limit,patterns).raw,raw);
});

test('incomplete selected text gives guidance without adding another message',async()=>{
  const ctx=await ready();
  await ctx.capture({incomplete:true});
  counts(ctx.els,0,0,0,0);
  assert.equal(ctx.els.notice.textContent,'Select the full source or clear your selection and try again.');
  assert.deepEqual(ctx.posts,[]);
});

test('isolated Capture and queue validation agree on complete originals',async()=>{
  const origin='https://mail.google.com';
  const {func,args}=await captureScript(origin+'/');
  let selection;
  const document={getSelection:()=>selection,querySelectorAll:()=>assert.fail('unexpected fallback')};
  const read=isolatedScript(func,{location:{origin},document,TextEncoder});
  for(const field of ['Received','Date','Message-ID','Return-Path']){
    for(const newline of ['\n','\r\n']){
      const text=['From:',' sender@example.invalid',field+':','\tvalue','','Body'].join(newline);
      selection=text;
      assert.equal(read(...args).raw,text);
      assert.equal(inspect(text).raw,text);
      for(const invalid of [text.replace('value',' '),text.replace('sender@example.invalid',''),
        text.replace('Body',' '),text.replace('Body','a\0b'),text.replace('From:','bad start')]){
        selection=invalid;
        assert.equal(read(...args).raw,undefined);
        assert.throws(()=>inspect(invalid),/Complete original/);
      }
    }
  }
});
