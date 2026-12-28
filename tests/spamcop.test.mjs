import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pendingCall,settle} from './helpers/timing.mjs';
import {browserEvent,isolatedScript} from './helpers/browser-mock.mjs';
import {reportingPage,spamCopTab,tooLarge} from '../extension/spamcop.mjs';

const home='https://www.spamcop.net/';
const original='From: Example <sample@example.invalid>\r\nDate: 1 Jan 2026\r\n\r\n<img src="https://example.invalid/"> 😃';
// Run the actual isolated function without access to module variables or network.
function page(){
  const box={name:'spam',value:'',maxLength:-1,visibility:'visible',getClientRects:()=>[{}]};
  const form={action:{name:'action',type:'hidden'},
    attrs:{method:'post',action:home+'sc',onsubmit:'return formval(50000);'},
    getAttribute(name){return this.attrs[name]},
    querySelector:q=>q==='input[type="submit"][value="Process Spam"]' ||
      (q==='[name="headers"],[name="outhouse"]' && form.split),
    querySelectorAll:q=>q==='textarea'?[box]:[]};
  const context={URL,location:{origin:home.slice(0,-1)},getComputedStyle:node=>({visibility:node.visibility}),
    document:{baseURI:home,querySelector:q=>q==='#login input[type="submit"][value="Log Out"]',
      querySelectorAll:q=>q==='form[name="submitspam"]'?[form]:[]}};
  const injected=isolatedScript(reportingPage,context);
  return {box,form,context,injected,run:raw=>injected(raw,50000)};
}
test('hidden action field does not shadow destination, literal fill, normalized newlines, no second write',()=>{
  const {box,run}=page();
  assert.equal(run(),'ready');
  assert.equal(box.value,'');
  assert.equal(run(original),'filled');
  assert.equal(box.value,original.replaceAll('\r\n','\n'));
  assert.equal(run('replacement'),'occupied');
  assert.equal(box.value,original.replaceAll('\r\n','\n'));
});
test('reject wrong origins, changed actions, ambiguous fields, hidden or disabled controls',()=>{
  for(const change of [
    p=>p.context.location.origin='https://www.spamcop.net.example.org',
    p=>p.context.location.origin='http://www.spamcop.net',
    p=>p.form.attrs.action='https://example.org/sc',
    p=>p.form.attrs.method='get',
    p=>p.box.disabled=true,
    p=>p.box.readOnly=true,
    p=>p.box.name='headers',
    p=>p.box.getClientRects=()=>[],
    p=>p.box.visibility='hidden',
    p=>p.context.document.querySelectorAll=()=>[p.form,p.form],
    p=>p.context.document.querySelector=()=>false,
    p=>p.form.querySelector=()=>false,
    p=>p.form.querySelectorAll=()=>[p.box,p.box]
  ]){
    const p=page();change(p);
    assert.equal(p.run(original),'unknown');
    assert.equal(p.box.value,'');
  }
});
test('split mode and login are recognized without writing any message',()=>{
  const {run,box,form,context}=page();
  form.split=true;
  assert.equal(run(original),'split');
  context.document.querySelectorAll=()=>[];
  context.document.querySelector=q=>q.includes('loginform');
  assert.equal(run(),'login');
  assert.equal(box.value,'');
});
test('textarea length boundary includes CRLF and UTF-16, lower form limits never truncate',()=>{
  const exact='a'.repeat(49997)+'\r\n😃';
  assert.equal(tooLarge(exact),false);
  assert.equal(tooLarge(exact+'b'),true);
  assert.equal(page().run(exact),'filled');
  const {box,form,run}=page();
  assert.equal(run(exact+'b'),'large');
  form.attrs.onsubmit='return formval(10);';
  assert.equal(run(original),'large');
  box.maxLength=3;
  assert.equal(run('text'),'large');
  assert.equal(box.value,'');
});

function browser(){
  const calls=[],focus=[],opened=[],accessChecks=[];
  const tabs={
    onUpdated:browserEvent(),onRemoved:browserEvent(),
    async create({url,windowId,active}){
      assert.equal(url,home);assert.equal(windowId,4);assert.equal(active,true);
      const tab={url,windowId,id:opened.length+1,status:'complete',result:'ready'};
      opened.push(tab);return tab;
    },
    async get(id){return opened[id-1]},
    async update(id){focus.push(id)}
  };
  const api={tabs,permissions:{async contains(){return true},async request(access){accessChecks.push(access);return true}},
    windows:{async getLastFocused(){return {type:'normal',id:4}},async update(){}},
    scripting:{async executeScript({target,func,args}){
      assert.equal(func,reportingPage);
      const tab=opened[target.tabId-1];
      const documentId='doc'+tab.id;
      calls.push({id:tab.id,args});
      if(args)assert.deepEqual(target.documentIds,[documentId]);
      return [{frameId:0,documentId,result:args?'filled':tab.result}];
    }}};
  const card=(raw=original)=>{
    const view={};
    const controller=spamCopTab(raw,next=>Object.assign(view,next),api);
    return {...controller,view};
  };
  async function complete(id,result,url=home){
    const tab=opened[id-1];
    tabs.onUpdated.emit(id,{status:'loading'},tab);
    Object.assign(tab,{result,url,status:'complete'});
    tabs.onUpdated.emit(id,{status:'complete'},tab);
    await settle();
  }
  return {api,tabs,opened,accessChecks,calls,focus,card,complete};
}
// Exercise the imported function and controller together. The isolated VM
// tests above separately verify that injection needs no module bindings.
function controllerPage(){
  const fixture=page();
  for(const name of ['location','document','getComputedStyle'])global[name]=fixture.context[name];
  return fixture;
}

test('the controller sends no source during login and fills once after a verified redirect',async()=>{
  const {context,box}=controllerPage();
  const b=browser(),c=b.card(),writes=[];
  const signedIn={...context.document};
  context.document.querySelectorAll=()=>[];
  context.document.querySelector=q=>q.includes('loginform');
  b.api.scripting.executeScript=async({func,args=[]})=>{
    if(args.length)writes.push(args[0]);
    return [{frameId:0,documentId:'current',result:func(...args)}];
  };
  await c.open();
  assert.equal(c.view.phase,'login');
  assert.deepEqual(writes,[]);
  Object.assign(context.document,signedIn);
  await b.complete(1,'ready');
  assert.equal(c.view.phase,'filled');
  assert.equal(box.value,original.replaceAll('\r\n','\n'));
  await b.complete(1,'ready');
  assert.deepEqual(writes,[original]);
  c.dispose();
});

test('the tab controller revalidates the form between probe and fill',async()=>{
  const {form,box}=controllerPage();
  for(const [change,phase] of [
    [()=>{form.attrs.action='https://example.invalid/sc'},'failed'],
    [()=>{form.attrs.method='get'},'failed'],
    [()=>{delete form.attrs.action},'failed'],
    [()=>{form.split=true},'split'],
    [()=>{box.getClientRects=()=>[]},'failed'],
    [()=>{box.visibility='hidden'},'failed'],
    [()=>{box.readOnly=true},'failed'],
    [()=>{box.disabled=true},'failed'],
    [()=>{box.name='headers'},'failed'],
    [()=>{box.value='Other draft'},'occupied'],
    [()=>{box.maxLength=10},'large'],
    [()=>{},'filled']
  ]){
    const b=browser(),c=b.card();
    Object.assign(form.attrs,{action:home+'sc',method:'post'});
    form.split=false;
    Object.assign(box,{name:'spam',value:'',maxLength:-1,visibility:'visible',readOnly:false,disabled:false,getClientRects:()=>[{}]});
    const results=[];
    b.api.scripting.executeScript=async({func,args=[]})=>{
      if(args.length)change();
      const result=func(...args);
      results.push(result);
      return [{frameId:0,documentId:'same',result}];
    };
    await c.open();
    assert.equal(results[0],'ready');
    assert.equal(results.length,2);
    assert.equal(c.view.phase,phase);
    assert.equal(box.value,phase==='occupied'?'Other draft':phase==='filled'?original.replaceAll('\r\n','\n'):'');
    c.dispose();
  }
});

test('SpamCop opens a regular window when the last window is private or unavailable',async()=>{
  for(const privateWindow of [true,false]){
    const b=browser(),c=b.card(),created=[],queries=[];
    const tab={id:1,windowId:9,status:'complete',url:home,result:'ready'};
    b.api.windows.getLastFocused=async()=>{
      if(privateWindow)return {type:'normal',id:4,incognito:true};
      throw Error('No window');
    };
    b.api.windows.create=async options=>{
      created.push(options);
      b.opened.push(tab);
      return privateWindow?{id:9,tabs:[tab]}:{id:9};
    };
    b.tabs.query=async options=>{queries.push(options);return [tab]};
    await c.open();
    assert.deepEqual(created,[{url:home,type:'normal',focused:true}]);
    assert.deepEqual(queries,privateWindow?[]:[{windowId:9,active:true}]);
    assert.equal(c.view.phase,'filled');
    assert.deepEqual(b.calls.map(call=>call.args),[undefined,[original,50000]]);
    c.dispose();
  }
});

test('SpamCop isolates opening, probing and focus errors without refilling a prepared form',async()=>{
  const b=browser(),c=b.card();
  const fail=async()=>{throw Error('Private browser details')};
  const {create,update}=b.tabs;
  const execute=b.api.scripting.executeScript;
  b.tabs.create=fail;
  await c.open();
  assert.equal(c.view.message,'Unable to open SpamCop');
  assert.equal(b.calls.length,0);
  b.tabs.create=create;
  b.api.scripting.executeScript=fail;
  await c.open();
  assert.equal(c.view.message,'SpamCop form unavailable');
  b.api.scripting.executeScript=execute;
  await c.open();
  assert.equal(c.view.phase,'filled');
  b.tabs.update=fail;
  await c.open();
  assert.equal(c.view.message,'Unable to switch to the SpamCop tab');
  b.tabs.update=update;
  await c.open();
  assert.equal(b.opened.length,1);
  assert.deepEqual(b.calls.map(call=>call.args),[undefined,[original,50000]]);
});

test('only Spamhaus is required and SpamCop requests both sites on explicit preparation',async()=>{
  const b=browser(),c=b.card();
  const manifest=JSON.parse(fs.readFileSync(new URL('../extension/manifest.json',import.meta.url)));
  assert.deepEqual(manifest.permissions,['activeTab','scripting','storage']);
  assert.deepEqual(manifest.host_permissions,['https://submit.spamhaus.org/*']);
  assert.deepEqual(manifest.optional_host_permissions,['https://api.spam.org/*',home+'*',
    'https://members.spamcop.net/*','https://mail.google.com/*','https://outlook.live.com/*',
    'https://outlook.office.com/*','https://outlook.office365.com/*','https://outlook.cloud.microsoft/*','https://*.mail.yahoo.com/*']);
  assert.equal(manifest.optional_permissions,undefined);
  assert.equal(b.accessChecks.length,0);
  await c.open();
  assert.deepEqual(b.accessChecks,[{origins:[home+'*','https://members.spamcop.net/*']}]);
});

for(const failure of ['denied','exception']){
  test('SpamCop permission request '+failure+' prevents opening a tab until explicit retry',async t=>{
    const b=browser(),c=b.card();
    t.mock.method(b.api.permissions,'request',async()=>{
      if(failure==='exception')throw Error('private');
      return false;
    },{times:1});
    await c.open();
    assert.equal(c.view.label,'Retry SpamCop');
    assert.equal(c.view.message,'Allow site access to prepare the form');
    assert.equal(b.opened.length,0);
    assert.deepEqual(b.calls,[]);
    await c.open();
    assert.deepEqual(b.accessChecks,[{origins:[home+'*','https://members.spamcop.net/*']}]);
    assert.equal(b.opened.length,1);
    assert.equal(c.view.message,'Form ready for review');
    assert.deepEqual(b.calls.map(call=>call.args),[undefined,[original,50000]]);
  });
}

test('revocation before prefill blocks the write until explicit retry and View never requests access',async()=>{
  const b=browser(),c=b.card();
  b.api.permissions.contains=async()=>false;
  await c.open();
  assert.equal(c.view.label,'Retry SpamCop');
  assert.equal(b.calls.length,1);
  assert.equal(b.calls[0].args,undefined);
  b.api.permissions.contains=async()=>true;
  await c.open();
  assert.equal(c.view.label,'View SpamCop');
  assert.equal(b.opened.length,1);
  assert.equal(b.accessChecks.length,2);
  await c.open();
  assert.equal(b.accessChecks.length,2);
  assert.equal(b.calls.filter(call=>call.args).length,1);
});

test('two messages use separate tabs, double click and View never refill, close resets only its card',async()=>{
  const b=browser(),a=b.card('first'),c=b.card('second');
  await Promise.all([a.open(),a.open(),c.open()]);
  assert.equal(b.opened.length,2);
  assert.deepEqual(b.calls.filter(x=>x.args),[{id:1,args:['first',50000]},{id:2,args:['second',50000]}]);
  await a.open();
  await b.complete(1,'ready');
  assert.deepEqual(b.focus,[1]);
  assert.equal(b.calls.length,4);
  b.tabs.onRemoved.emit(1);
  assert.equal(a.view.label,'Prepare SpamCop');
  assert.equal(c.view.label,'View SpamCop');
  await a.open();
  assert.equal(b.opened.length,3);
});
test('login redirects and split form wait with no source passed until the verified form appears',async()=>{
  const b=browser(),c=b.card();
  const create=b.tabs.create;
  b.tabs.create=async opts=>Object.assign(await create(opts),{status:'loading'});
  await c.open();
  await b.complete(1,'login');
  assert.equal(c.view.message,'Waiting for sign-in');
  await b.complete(1,'login','https://members.spamcop.net/mcgi?action=loginform');
  await b.complete(1,'split');
  assert.equal(c.view.phase,'split');
  assert.ok(b.calls.every(x=>!x.args));
  await b.complete(1,'ready');
  assert.equal(c.view.phase,'filled');
  assert.deepEqual(b.calls.at(-1).args,[original,50000]);
});
test('occupied and unknown forms require explicit retry on the existing tab',async()=>{
  const b=browser(),c=b.card();
  const create=b.tabs.create;
  b.tabs.create=async opts=>Object.assign(await create(opts),{result:'occupied'});
  await c.open();
  assert.equal(c.view.label,'Retry SpamCop');
  await b.complete(1,'unknown');
  await c.open();
  assert.equal(c.view.phase,'failed');
  await b.complete(1,'ready');
  assert.equal(b.calls.filter(x=>x.args).length,0);
  await c.open();
  assert.equal(b.opened.length,1);
  assert.equal(c.view.phase,'filled');
});
test('removing a card while site access is being checked prevents opening a tab',async()=>{
  const b=browser(),c=b.card(),access=Promise.withResolvers();
  b.api.permissions.request=()=>access.promise;
  const opening=c.open();
  c.dispose();
  access.resolve(true);
  await opening;
  assert.deepEqual(b.opened,[]);
  assert.deepEqual(b.calls,[]);
  assert.equal(b.tabs.onUpdated.listeners.size,0);
});

test('pending navigation prevents probing and an unrelated destination detaches the tab',async()=>{
  const b=browser(),c=b.card();
  const create=b.tabs.create;
  b.tabs.create=async opts=>Object.assign(await create(opts),{pendingUrl:'https://example.invalid/'});
  await c.open();
  assert.deepEqual(b.calls,[]);
  const [tab]=b.opened;
  delete tab.pendingUrl;
  tab.url='https://example.invalid/';
  await c.open();
  assert.equal(c.view.label,'Prepare SpamCop');
  assert.deepEqual(b.focus,[]);
  assert.deepEqual(b.calls,[]);
  assert.equal(b.tabs.onUpdated.listeners.size,0);
  assert.equal(b.tabs.onRemoved.listeners.size,0);
});

test('closing a tab during a write prevents a late result from marking the card ready',async()=>{
  const b=browser(),c=b.card(),write=Promise.withResolvers();
  const started=Promise.withResolvers();
  const execute=b.api.scripting.executeScript;
  b.api.scripting.executeScript=options=>{
    if(!options.args)return execute(options);
    started.resolve(options.args);
    return write.promise;
  };
  const opening=c.open();
  assert.deepEqual(await started.promise,[original,50000]);
  b.tabs.onRemoved.emit(1);
  write.resolve([{result:'filled',frameId:0,documentId:'doc1'}]);
  await opening;
  assert.equal(c.view.phase,'idle');
  assert.equal(c.view.hasTab,false);
  assert.equal(b.tabs.onUpdated.listeners.size,0);
});

test('remove, close or navigation while probing cancels the pending write',async()=>{
  for(const action of ['dispose','close','navigate']){
    const b=browser(),c=b.card();
    const probe=pendingCall();
    b.api.scripting.executeScript=async options=>{
      b.calls.push(options);
      return probe.invoke();
    };
    const pending=c.open();
    await probe.started;
    if(action==='dispose')c.dispose();
    if(action==='close')b.tabs.onRemoved.emit(1);
    if(action==='navigate')await b.complete(1,'ready','https://example.org/');
    probe.resolve([{result:'ready',frameId:0,documentId:'stale'}]);
    await pending;
    assert.equal(b.calls.length,1);
    assert.equal(b.tabs.onUpdated.listeners.size,0);
    assert.equal(b.tabs.onRemoved.listeners.size,0);
  }
});

test('removal, closure or navigation during the final permission check cancels the SpamCop write',async()=>{
  for(const action of ['dispose','close','navigate']){
    const b=browser(),c=b.card(),permission=pendingCall();
    b.api.permissions.contains=permission.invoke;
    const opening=c.open();
    await permission.started;
    if(action==='dispose')c.dispose();
    if(action==='close')await b.tabs.onRemoved.emit(1);
    if(action==='navigate')await b.tabs.onUpdated.emit(1,{status:'loading'},b.opened[0]);
    permission.resolve(true);
    await opening;
    assert.deepEqual(b.calls,[{id:1,args:undefined}],action);
  }
});

test('no source supplied to a missing or subframe document',async()=>{
  for(const probe of [{frameId:0},{frameId:5,documentId:'sub'}]){
    const b=browser(),c=b.card();
    b.api.scripting.executeScript=async opts=>{
      b.calls.push(opts);return [{...probe,result:'ready'}];
    };
    await c.open();
    assert.equal(c.view.phase,'failed');
    assert.equal(b.calls.length,1);
    assert.equal(b.calls[0].args,undefined);
  }
});
test('oversize messages cannot trigger host access',async()=>{
  const b=browser(),c=b.card('a'.repeat(50001));
  await c.open();
  assert.equal(c.view.disabled,true);
  assert.equal(b.accessChecks.length,0);
});

test('SpamCop enforces its own ceiling even when the form has no limit',()=>{
  const {form,box,injected}=page();
  delete form.attrs.onsubmit;
  assert.equal(injected(),'ready');
  for(const limit of [undefined,0,NaN,'50000',10])assert.equal(injected(original,limit),'large');
  assert.equal(injected('a'.repeat(50001),50000),'large');
  assert.equal(box.value,'');
  assert.equal(injected('a'.repeat(50000),50000),'filled');
});

test('navigation during a SpamCop write requires explicit retry on the new document',async()=>{
  const b=browser(),c=b.card(),pending=pendingCall();
  let documentId='first';
  const writes=[];
  b.api.scripting.executeScript=async({target,args})=>{
    if(!args)return [{frameId:0,documentId,result:'ready'}];
    writes.push(target.documentIds[0]);
    if(writes.length===1)return pending.invoke();
    return [{result:'filled'}];
  };
  const opening=c.open();
  await pending.started;
  assert.deepEqual(writes,['first']);
  documentId='second';
  await b.complete(1,'ready');
  pending.resolve([{result:'filled'}]);
  await opening;
  assert.deepEqual(writes,['first']);
  assert.equal(c.view.label,'Retry SpamCop');
  await c.open();
  assert.deepEqual(writes,['first','second']);
  assert.equal(c.view.phase,'filled');
});

test('a repeated completion event during a SpamCop write cannot start another fill',async()=>{
  const b=browser(),c=b.card(),pending=pendingCall();
  const execute=b.api.scripting.executeScript;
  b.api.scripting.executeScript=async options=>{
    const result=await execute(options);
    return options.args?pending.invoke():result;
  };
  const opening=c.open();
  await pending.started;
  b.tabs.onUpdated.emit(1,{status:'complete'},b.opened[0]);
  await settle();
  pending.resolve([{result:'filled'}]);
  await opening;
  assert.equal(b.calls.filter(call=>call.args).length,1);
  assert.equal(c.view.phase,'filled');
});

test('View SpamCop cannot become Retry while the tab is gaining focus',async()=>{
  const b=browser(),c=b.card();
  const create=b.tabs.create;
  b.tabs.create=async options=>Object.assign(await create(options),{status:'loading'});
  const focus=pendingCall(),firstWrite=Promise.withResolvers();
  b.tabs.update=focus.invoke;
  const writes=[];
  let documentId='first';
  b.api.scripting.executeScript=async({args,target})=>{
    if(!args)return [{frameId:0,documentId,result:'ready'}];
    writes.push(target.documentIds[0]);
    return writes.length===1?firstWrite.promise:[{result:'filled'}];
  };
  await c.open();
  await b.complete(1,'ready');
  assert.equal(c.view.label,'View SpamCop');
  assert.deepEqual(writes,['first']);
  const viewing=c.open();
  await focus.started;
  documentId='second';
  await b.complete(1,'ready');
  firstWrite.resolve([{result:'filled'}]);
  focus.resolve();
  await viewing;
  assert.deepEqual(writes,['first']);
  assert.equal(c.view.label,'Retry SpamCop');
  await c.open();
  assert.deepEqual(writes,['first','second']);
  assert.equal(c.view.phase,'filled');
  c.dispose();
});

test('navigation during explicit Retry does not transfer permission to a different document',async()=>{
  const b=browser(),c=b.card();
  const create=b.tabs.create;
  b.tabs.create=async options=>Object.assign(await create(options),{result:'occupied'});
  await c.open();
  const focus=pendingCall();
  b.tabs.update=focus.invoke;
  const retry=c.open();
  await focus.started;
  await b.complete(1,'ready');
  focus.resolve();
  await retry;
  assert.equal(c.view.label,'Retry SpamCop');
  assert.equal(b.calls.filter(call=>call.args).length,0);
  await c.open();
  assert.equal(b.calls.filter(call=>call.args).length,1);
  c.dispose();
});
