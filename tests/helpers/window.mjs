import {setupStorage} from './storage-mock.mjs';
import {webmailProviders} from '../../extension/webmail.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {beforeEach} from 'node:test';
import {clearTimeout as cancelTimer} from 'node:timers';

// Dispose outstanding feedback timers with the simulated window. Tests that
// advance a fake clock or check delivery pacing still control their own timers.
beforeEach(t=>{
  const schedule=global.setTimeout,timers=new Set();
  t.mock.method(global,'setTimeout',(...args)=>{
    const timer=schedule(...args);
    timers.add(timer);
    return timer;
  });
  t.after(()=>{for(const timer of timers)cancelTimer(timer)});
});

const html=fs.readFileSync(new URL('../../extension/report.html',import.meta.url),'utf8');
const manifest=JSON.parse(fs.readFileSync(new URL('../../extension/manifest.json',import.meta.url)));
let seq=0;
const source = (subject='Example')=>'From: sender@example.invalid\r\nDate: 1 Jan 2025\r\nSubject: '+subject+'\r\n\r\nTest message.';
class Element{
  value=''; checked=false; className=''; children=[]; attributes={};
  classList={toggle(){}};
  style={};scrollTop=0;offsetTop=0;
  removeAttribute(k){delete this.attributes[k]}
  getBoundingClientRect(){return {left:20,width:16,top:50,bottom:66}}
  contains(target){return target===this||this.children.some(c=>c.contains(target))}
  append(el){
    if(typeof el==='string')this.textContent=(this.textContent||'')+el;
    else this.children.push(el);
  }
  prepend(el){el.remove();el.parent=this;this.children.unshift(el)}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(el=>el!==this)}
  replaceChildren(){this.children=[]}
  click(){if(!this.disabled)return this.onclick()}
  focus(){if(!this.disabled)global.document.activeElement=this}
  scrollIntoView(options){this.scrollOptions=options}
  setAttribute(k,v){this.attributes[k]=v}
  showModal(){this.open=true}
  close(value){this.returnValue=value;this.open=false;this.onclose?.()}
}
function profile(){
  const state=setupStorage();
  state.local={privacyNoticeV1:true};
  chrome.tabs={get:async id=>({id,url:'https://mail.google.com/'})};
  global.chrome.storage.local={
    get:async k=>({[k]:state.local[k]}),
    set:async values=>Object.assign(state.local,values),
    remove:async k=>delete state.local[k]
  };
  return state;
}
async function launch(state=profile(),installed=manifest,hash=''){
  global.innerWidth=520;
  global.innerHeight=743;
  const els={};
  for(const [markup,tag,id] of html.matchAll(/<(\w+)\b[^>]*\sid="(\w+)"[^>]*>/g)){
    const el=els[id]=new Element();
    el.tag=tag;
    el.hidden=/\shidden\b/.test(markup);
    el.disabled=/\sdisabled\b/.test(markup);
  }
  const help=html.split('id="help"')[1].split('</section>')[0];
  const providers=Array.from(help.matchAll(/<details\b[^>]*>/g),([tag])=>
    Object.assign(new Element(),{open:/\sopen\b/.test(tag)}));
  els.help.querySelectorAll=selector=>{
    assert.equal(selector,'details');
    return providers;
  };
  for(const id of ['privacy','orgDisclosure','sensitiveMail','confirmTitle','confirmSend']){
    els[id].textContent=html.match(new RegExp('id="'+id+'"[^>]*>([^<]+)'))[1];
  }
  global.document={createElementNS:(_,tag)=>Object.assign(new Element(),{tag}),getElementById:k=>els[k],createElement(tag){
    const el=Object.assign(new Element(),{tag});
    Object.defineProperty(el,'id',{
      get(){return this.attributes.id},
      set(id){
        assert.ok(!els[id],'Duplicate id: '+id);
        this.attributes.id=id;
        els[id]=this;
      }
    });
    return el;
  }};
  global.history={replaceState(){}};
  global.location={hash,pathname:'/report.html'};
  const ctx={els,state,posts:[],checks:0,answers:[],denied:false};
  chrome.runtime.id='local-test';
  chrome.runtime.getManifest=()=>installed;
  chrome.runtime.onMessage.addListener=fn=>{ctx.listener=fn};
  ctx.categoryLookups=0;
  ctx.orgPosts=[];
  ctx.orgChecks=[];
  ctx.orgAnswers=[];
  ctx.permissions=[];
  const grants=state.grants??=new Set();
  const removalListeners=[];
  ctx.onRemoved=(change={})=>Promise.all(removalListeners.map(listener=>listener(change)));
  chrome.permissions={
    onAdded:{addListener:fn=>{ctx.onAdded=fn}},
    onRemoved:{addListener:fn=>removalListeners.push(fn)},
    getAll:async()=>({origins:[...grants]}),
    remove:async access=>{
      for(const origin of access.origins)grants.delete(origin);
      return true;
    },
    request:async access=>{
      ctx.permissions.push(access);
      if(access.origins.includes(ctx.deniedOrigin))return false;
      for(const origin of access.origins)grants.add(origin);
      return true;
    },
    contains:async access=>access.origins.every(origin=>origin!==ctx.deniedOrigin&&
      (manifest.host_permissions.includes(origin)||grants.has(origin)))
  };
  global.fetch=async(url,opts)=>{
    if(url==='https://api.spam.org/v1/report'){
      (opts.body?ctx.orgPosts:ctx.orgChecks).push({body:opts.body,auth:opts.headers.Authorization});
      if(!opts.body&&ctx.orgCheckStatus)return Response.json({},{status:ctx.orgCheckStatus});
      if(!opts.body)return Response.json({success:false,message:'Empty request body. Post the raw message with Content-Type: message/rfc822.'},{status:400});
      const status=ctx.orgAnswers.shift()||200;
      return Response.json({success:status===200,results:{duplicate:false,report_id:'mock',hash:'abc'}},{status});
    }
    if(url.endsWith('/submissions/count')){
      ctx.checks++;
      assert.equal(opts.body,undefined);
      if(ctx.denied)return Response.json({status:401},{status:401});
      return Response.json({total:0,matched:0});
    }
    if(url.endsWith('/lookup/threats-types')){
      ctx.categoryLookups++;
      assert.match(opts.headers.Authorization,/^Bearer \S+$/);
      assert.equal(opts.body,undefined);
      if(ctx.lookupStatus)return Response.json({status:ctx.lookupStatus},{status:ctx.lookupStatus});
      return Response.json([{type:'email',code:'spam'}]);
    }
    const payload=JSON.parse(opts.body);
    assert.equal(payload.threat_type,'spam');
    ctx.posts.push(payload.source.object);
    ctx.lastReason=payload.reason;
    const code=ctx.answers.shift()||200;
    return Response.json(code===200?{id:'receipt'}:{status:code,message:'unable to parse email content'},{status:code});
  };
  if(state.onNotice)els.firstUse.showModal=()=>{
    els.firstUse.open=true;
    state.onNotice(ctx);
  };
  await import('../../extension/report.mjs?window='+(++seq));
  if(hash)await new Promise(resolve=>setImmediate(resolve));
  ctx.paste=text=>{
    if(els.pastePanel.hidden)els.pasteToggle.click();
    let prevented=false;
    document.onpaste({target:els.paste,clipboardData:{getData:type=>type==='text/plain'?text:''},
      preventDefault(){prevented=true}});
    assert.equal(prevented,true);
  };
  ctx.add=subject=>ctx.paste(source(subject));
  ctx.accept=async()=>{els.ok.checked=true;await els.ok.onchange()};
  ctx.save=async()=>{els.key.value='demo';els.key.oninput();await els.save.click()};
  ctx.send=async(confirm=true)=>{
    const done=els.send.click();
    assert.equal(els.confirm.open,true);
    (confirm?els.confirmSend:els.cancelSend).click();
    await done;
  };
  ctx.capture=async result=>{
    chrome.scripting={executeScript:async()=>[{result}]};
    ctx.listener({capture:42},{id:chrome.runtime.id});
    await new Promise(resolve=>setImmediate(resolve));
  };
  return ctx;
}
async function ready(){
  const ctx=await launch();
  ctx.els.keyToggle.click();
  await ctx.save();
  await ctx.accept();
  ctx.els.done.click();
  return ctx;
}
function find(el,predicate){
  if(predicate(el))return el;
  for(const child of el.children){
    const match=find(child,predicate);
    if(match)return match;
  }
}
function badge(card){
  const line=find(card,el=>el.className==='serviceRow');
  const name=find(line,el=>el.className==='serviceName');
  const outcome=find(line,el=>el.className==='badge');
  return name.textContent+' · '+outcome.textContent;
}
const subject=card=>find(card,el=>el.tag==='strong').textContent;
export const removeButton=card=>find(card,el=>el.tag==='button'&&el.textContent==='Remove');
function counts(els,total,pending,submitted,failed){
  assert.deepEqual(['count','pending','submitted','failed'].map(id=>Number(els[id].textContent)),[total,pending,submitted,failed]);
}

const orgLine=card=>card.children.find(el=>el.className==='serviceRow'&&find(el,child=>child.tag==='input'));
const checkbox=card=>find(orgLine(card),el=>el.tag==='input');
export function orgControls(card){
  const line=orgLine(card);
  return {
    choice:find(line,el=>el.tag==='label'),
    outcome:find(line,el=>el.attributes.role==='status'),
    info:find(line,el=>el.className==='info'),
    name:find(line,el=>el.className==='serviceName'),
    config:find(line,el=>el.tag==='button'&&el.className==='link')
  };
}
function assertOrgOutcome(card,label){
  const {choice,outcome,info,name,config}=orgControls(card);
  assert.equal(choice.hidden,true);
  assert.equal(checkbox(card).disabled,true);
  assert.equal(outcome.hidden,false);
  assert.equal(outcome.attributes.role,'status');
  assert.equal(name.hidden,false);
  assert.equal(name.textContent,'Spam.org');
  assert.equal(outcome.attributes['aria-label'],name.textContent);
  assert.equal(outcome.textContent,label);
  assert.equal(config.hidden,true);
  assert.equal(info.attributes['aria-label'],'Why use Spam.org?');
}
const original=name=>source(name)+' Additional content for the minimum message size.';
function addOrg(ctx,name){
  const {els}=ctx;
  ctx.paste(original(name));
  const card=els.list.children[0];
  const box=checkbox(card);
  assert.equal(box.disabled,false);
  assert.equal(box.checked,false);
  box.checked=true;
  box.onchange();
  return card;
}
async function enableOrg(ctx){
  const {els}=ctx;
  els.orgKey.value='org-only';
  els.orgKey.oninput();
  await els.orgSave.click();
  els.orgOk.checked=true;
  await els.orgOk.onchange();
}
function browser(ctx,tab){
  const captures=[];
  chrome.windows={getLastFocused:async options=>{
    assert.deepEqual(options,{windowTypes:['normal']});
    return {id:12,type:'normal'};
  }};
  chrome.tabs={get:async()=>tab,query:async options=>{
    assert.deepEqual(options,{active:true,windowId:12});
    return [tab];
  }};
  chrome.scripting={executeScript:async({target,func})=>{
    assert.equal(func.name,'visibleSource');
    captures.push(target.tabId);
    return [{result:{raw:original('From browser')}}];
  }};
  return captures;
}

export function authorizedBrowser(ctx,tab){
  for(const {origins} of webmailProviders)for(const origin of origins)ctx.state.grants.add(origin+'/*');
  return browser(ctx,tab);
}

// Keep the asynchronous boundary. Dedicated pacing tests check the actual delays.
export function skipBatchWait(t){
  const schedule=global.setTimeout;
  t.mock.method(global,'setTimeout',(fn,ms,...args)=>
    ms===1000?setImmediate(fn,...args):schedule(fn,ms,...args));
}

export {html,manifest,source,profile,launch,ready,find,badge,subject,counts,checkbox,assertOrgOutcome,original,addOrg,enableOrg,browser};
