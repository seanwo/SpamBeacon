import {mockApi} from './api-mock.mjs';
import {setupStorage} from './storage-mock.mjs';
import {find,html,installDocument} from './dom-mock.mjs';
import {installPermissions} from './permissions-mock.mjs';
import {source,original} from './messages.mjs';
import {settle,trackWindowTimers} from './timing.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {beforeEach} from 'node:test';

beforeEach(trackWindowTimers);

const manifest=JSON.parse(fs.readFileSync(new URL('../../extension/manifest.json',import.meta.url)));
let seq=0;

function profile(){
  const state=setupStorage();
  state.expectedKeys={haus:'demo',org:'org-only'};
  state.local.privacyNoticeV1=true;
  chrome.tabs={get:async id=>({id,url:'https://mail.google.com/'})};
  return state;
}
async function launch(state=profile(),installed=manifest,hash=''){
  const els=installDocument(hash);
  const ctx={els,state};
  chrome.runtime.id='local-test';
  chrome.runtime.getManifest=()=>installed;
  chrome.runtime.onMessage.addListener=fn=>{ctx.listener=fn};
  installPermissions(ctx,installed);
  global.fetch=mockApi(ctx);
  if(state.onNotice)els.firstUse.showModal=()=>{
    els.firstUse.open=true;
    state.onNotice(ctx);
  };
  await import('../../extension/report.mjs?window='+(++seq));
  if(hash)await settle();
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
    await settle();
  };
  return ctx;
}
function configuredProfile(){
  const state=profile();
  state.session.apiKey=state.expectedKeys.haus;
  state.local.spamhausTermsAccepted=true;
  return state;
}
function ready(){
  return launch(configuredProfile());
}
export function readyWithOrg(){
  const state=configuredProfile();
  state.session.spamorgApiKey=state.expectedKeys.org;
  state.local.spamorgTermsAccepted=true;
  state.grants=new Set(['https://api.spam.org/*']);
  return launch(state);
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
export async function recheckOrg(ctx){
  const {els}=ctx;
  assert.equal(els.settings.hidden,false);
  ctx.orgCheckStatus=0;
  await els.orgCheck.click();
  els.done.click();
}

export {browser,authorizedBrowser} from './browser-mock.mjs';
export {skipBatchWait} from './timing.mjs';
export {html,manifest,source,profile,launch,ready,find,badge,subject,counts,checkbox,assertOrgOutcome,original,addOrg,enableOrg};
