import {capturePatterns} from '../extension/core.mjs';
import {visibleSource,webmailTarget} from '../extension/webmail.mjs';
import {messageMaxBytes} from '../extension/limits.mjs';
import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import {settle} from './helpers/timing.mjs';
import {isolatedScript} from './helpers/browser-mock.mjs';
import {ready,counts,original,browser,authorizedBrowser} from './helpers/window.mjs';

const yahooRawPath='/ws/v3/mailboxes/@.id==demo-box/messages/@.id==demo-message/content/rawplaintext';
const yahooRawUrl='https://cloud-apis.mail.yahoo.com'+yahooRawPath+'?example=ignored';

for(const url of ['https://mail.yahoo.com/raw',yahooRawUrl]){
  const {origin,pathname}=new URL(url);
  test('Yahoo toolbar and Capture match pasted raw source in either order on '+origin,async()=>{
    for(const pasteFirst of [false,true]){
      const ctx=await ready();
      const raw=original('Yahoo example');
      authorizedBrowser(ctx,{id:45,url});
      const body={getClientRects:()=>[1],textContent:raw};
      const document={contentType:'text/plain',body};
      chrome.scripting.executeScript=async({target,func,args})=>{
        assert.equal(target.tabId,45);
        assert.doesNotMatch(JSON.stringify(args),/demo-box|demo-message|example=ignored/);
        const reader=isolatedScript(func,{location:{origin,pathname},document,TextEncoder});
        return [{result:reader(...args)}];
      };
      const paste=()=>ctx.paste(raw.replace(/\r\n/g,'\n'));
      if(pasteFirst)paste();
      ctx.listener({capture:45},{id:chrome.runtime.id});
      await settle();
      assert.equal(ctx.els.notice.textContent,pasteFirst?'Already added.':'Message added.');
      if(!pasteFirst)paste();
      await ctx.els.capture.click();
      assert.equal(ctx.els.notice.textContent,'Already added.');
      counts(ctx.els,1,1,0,0);
      assert.deepEqual(ctx.posts,[]);
    }
  });
}

test('Yahoo toolbar works without a wildcard grant but a legacy grant cannot enable Capture',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.state.grants.add('https://mail.yahoo.com/*');
  const calls=browser(ctx,{id:45,url:yahooRawUrl});
  ctx.listener({capture:45},{id:chrome.runtime.id});
  await settle();
  assert.deepEqual(calls,[45]);
  await els.capture.click();
  assert.equal(els.accessTip.hidden,false);
  assert.deepEqual(ctx.permissions,[]);
  assert.deepEqual(calls,[45]);
  await els.accessButtons.children[2].click();
  assert.deepEqual(ctx.permissions,[{origins:['https://*.mail.yahoo.com/*']}]);
  assert.deepEqual(calls,[45,45]);
  els.yahooAccess.checked=false;
  await els.yahooAccess.onchange();
  assert.equal(ctx.state.grants.has('https://*.mail.yahoo.com/*'),false);
  await els.capture.click();
  assert.equal(els.accessTip.hidden,false);
  assert.deepEqual(calls,[45,45]);
});

test('Yahoo subdomains require a raw endpoint before injection and again before reading selections',async()=>{
  const ctx=await ready();
  const tab={id:45,url:yahooRawUrl};
  const calls=authorizedBrowser(ctx,tab);
  const {origin}=new URL(yahooRawUrl);
  for(const url of [origin+'/',origin+'/inbox?next='+yahooRawPath,origin+yahooRawPath+'/extra',
    'http://cloud-apis.mail.yahoo.com'+yahooRawPath,'https://mail.yahoo.com.invalid'+yahooRawPath,
    'https://notmail.yahoo.com'+yahooRawPath,origin+':8443'+yahooRawPath]){
    tab.url=url;
    await ctx.els.capture.click();
    assert.deepEqual(calls,[],url);
  }
  const target=webmailTarget(yahooRawUrl);
  assert.equal(target.origin,origin);
  assert.equal(webmailTarget('https://other.mail.yahoo.com'+yahooRawPath).id,'yahoo');
  const location={origin,pathname:'/inbox'};
  const document={getSelection:()=>assert.fail('read after navigation')};
  const read=isolatedScript(visibleSource,{location,document,TextEncoder});
  assert.deepEqual({...read(target,messageMaxBytes,capturePatterns)},{});
  location.pathname=yahooRawPath;
  location.origin='https://other.mail.yahoo.com';
  assert.deepEqual({...read(target,messageMaxBytes,capturePatterns)},{});
});

test('known provider enables only its button and Tab exits from the last enabled choice',async()=>{
  const ctx=await ready(),{els}=ctx;
  const tab={id:23};
  const calls=browser(ctx,tab);
  const buttons=els.accessButtons.children;
  for(const [index,url] of ['https://mail.google.com/','https://outlook.live.com/',yahooRawUrl].entries()){
    tab.url=url;
    await els.capture.click();
    assert.equal(els.accessTip.hidden,false);
    assert.deepEqual(buttons.map(b=>b.disabled),[0,1,2].map(i=>i!==index));
    for(const button of buttons)if(button.disabled)await button.click();
    els.infoPanel.onkeydown({key:'Tab',target:buttons[index],preventDefault(){}});
    assert.equal(els.infoPanel.hidden,true);
    assert.equal(document.activeElement,els.capture);
  }
  assert.deepEqual(ctx.permissions,[]);
  assert.deepEqual(calls,[]);
});

test('masked tab disables full grants, allows partial Outlook and skips the chooser when all granted',async()=>{
  const ctx=await ready(),{els,state}=ctx;
  const calls=browser(ctx,{id:23});
  state.grants.add('https://mail.google.com/*');
  state.grants.add('https://outlook.live.com/*');
  await els.capture.click();
  assert.deepEqual(els.accessButtons.children.map(b=>b.disabled),[true,false,false]);
  document.onkeydown({key:'Escape'});
  state.grants.add('https://outlook.office.com/*');
  state.grants.add('https://outlook.office365.com/*');
  state.grants.add('https://outlook.cloud.microsoft/*');
  await els.capture.click();
  assert.deepEqual(els.accessButtons.children.map(b=>b.disabled),[true,true,false]);
  state.grants.add('https://*.mail.yahoo.com/*');
  await ctx.onAdded();
  assert.equal(els.infoPanel.hidden,true);
  await els.capture.click();
  assert.equal(els.infoPanel.hidden,true);
  assert.match(els.notice.textContent,/No source found/);
  assert.deepEqual(calls,[]);
  assert.deepEqual(ctx.permissions,[]);
});

test('provider approval resumes Capture once on the same tab and uses the grant on later tabs',async()=>{
  const ctx=await ready(),{els}=ctx;
  const tab={id:28};
  const calls=browser(ctx,tab);
  await els.capture.click();
  assert.deepEqual(els.accessButtons.children.map(b=>b.textContent),['Gmail','Outlook.com (Hotmail)','Yahoo Mail']);
  assert.deepEqual(els.accessButtons.children.map(b=>b.disabled),[false,false,false]);
  assert.equal(els.accessTip.hidden,false);
  assert.deepEqual(ctx.permissions,[]);
  assert.deepEqual(calls,[]);
  const request=chrome.permissions.request;
  chrome.permissions.request=access=>{
    tab.url=yahooRawUrl;
    return request(access);
  };
  await els.accessButtons.children[2].click();
  assert.equal(els.infoPanel.hidden,true);
  assert.equal(els.yahooAccess.checked,true);
  assert.deepEqual(ctx.permissions,[{origins:['https://*.mail.yahoo.com/*']}]);
  assert.deepEqual(calls,[28]);
  tab.id=29;
  await els.capture.click();
  assert.deepEqual(calls,[28,29]);
  assert.equal(ctx.permissions.length,1);
  counts(els,1,1,0,0);
  assert.deepEqual(ctx.posts,[]);
});

test('permission denial, errors, changed tab, or wrong provider never read a page',async()=>{
  for(const mode of ['deny','error','changed','wrong']){
    const ctx=await ready(),{els}=ctx;
    const tab={id:19};
    const calls=browser(ctx,tab);
    await els.capture.click();
    chrome.permissions.request=async()=>{
      if(mode==='error')throw Error('sensitive details');
      if(mode==='deny')return false;
      if(mode==='changed')tab.id++;
      tab.url=mode==='wrong'?'https://mail.yahoo.com/':'https://mail.google.com/';
      return true;
    };
    await els.accessButtons.children[0].click();
    assert.deepEqual(calls,[]);
    assert.equal(els.infoPanel.hidden,true);
    const expected=mode==='deny'?'Access denied. Try the toolbar icon for temporary access.':
      mode==='error'?'Check site permissions in your browser and try again.':
      'Open the original in that provider and retry Capture.';
    assert.equal(els.notice.textContent,expected);
    assert.doesNotMatch(els.notice.textContent,/sensitive/);
    assert.deepEqual(ctx.posts,[]);
  }
});

for(const [name,invalidMessages] of [
  ['toolbar capture requires a positive integer tab ID before any browser work',
    sender=>[0,-1,1.5,'42',null,undefined,true,NaN,Infinity].map(capture=>[{capture},sender])],
  ['capture messages from other senders are ignored before tab lookup',
    ()=>[[{capture:42},{id:'other-extension'}],[{capture:42},{}]]]
]){
  test(name,async()=>{
    const ctx=await ready();
    const calls=browser(ctx,{id:42,url:yahooRawUrl});
    const reads=[];
    chrome.tabs.get=async id=>{reads.push(id);return {id,url:yahooRawUrl}};
    const sender={id:chrome.runtime.id};
    for(const [message,origin] of invalidMessages(sender))ctx.listener(message,origin);
    await settle();
    assert.deepEqual(reads,[]);
    assert.deepEqual(calls,[]);
    assert.deepEqual(ctx.permissions,[]);
    counts(ctx.els,0,0,0,0);
    ctx.listener({capture:42},sender);
    await settle();
    assert.deepEqual(reads,[42]);
    assert.deepEqual(calls,[42]);
    assert.deepEqual(ctx.permissions,[]);
    counts(ctx.els,1,1,0,0);
  });
}

test('toolbar never opens the provider chooser and Escape dismisses it without a request',async()=>{
  const ctx=await ready(),{els}=ctx;
  const tab={id:19};
  const calls=browser(ctx,tab);
  ctx.listener({capture:19},{id:chrome.runtime.id});
  await settle();
  assert.equal(els.infoPanel.hidden,true);
  await els.capture.click();
  document.onkeydown({key:'Escape'});
  assert.equal(document.activeElement,els.capture);
  assert.equal(els.infoPanel.hidden,true);
  await els.capture.click();
  assert.equal(els.accessTip.hidden,false);
  tab.url='https://mail.google.com/mail/?view=om';
  ctx.listener({capture:19},{id:chrome.runtime.id});
  await settle();
  assert.deepEqual(calls,[19]);
  assert.equal(els.infoPanel.hidden,true);
  assert.deepEqual(ctx.permissions,[]);
  assert.equal(els.gmailAccess.checked,false);
});

test('Capture requires ongoing access even on the same tab after a toolbar capture',async()=>{
  const ctx=await ready(),{els}=ctx;
  const calls=browser(ctx,{id:23,url:'https://mail.google.com/mail/?view=om'});
  ctx.listener({capture:23},{id:chrome.runtime.id});
  await settle();
  assert.deepEqual(calls,[23]);
  await els.capture.click();
  assert.equal(els.accessTip.hidden,false);
  assert.deepEqual(calls,[23]);
  assert.deepEqual(ctx.permissions,[]);
  await els.accessButtons.children[0].click();
  assert.deepEqual(calls,[23,23]);
  assert.equal(els.notice.textContent,'Already added.');
  els.gmailAccess.checked=false;
  await els.gmailAccess.onchange();
  await els.capture.click();
  assert.equal(els.accessTip.hidden,false);
  assert.deepEqual(calls,[23,23]);
  counts(els,1,1,0,0);
});

test('a partial Outlook grant or another provider grant cannot authorize Capture',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.state.grants.add('https://outlook.live.com/*');
  ctx.state.grants.add('https://mail.yahoo.com/*');
  const calls=browser(ctx,{id:42,url:'https://outlook.live.com/mail/'});
  await els.capture.click();
  assert.equal(els.accessTip.hidden,false);
  assert.deepEqual(calls,[]);
  assert.deepEqual(ctx.permissions,[]);
});
