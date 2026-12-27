import assert from 'node:assert/strict';
import vm from 'node:vm';
import {webmailProviders} from '../../extension/webmail.mjs';
import {original} from './messages.mjs';

export function browserEvent(){
  const listeners=new Set();
  return {
    listeners,
    addListener:listener=>listeners.add(listener),
    removeListener:listener=>listeners.delete(listener),
    emit:(...args)=>Promise.all([...listeners].map(listener=>listener(...args)))
  };
}

// Injected functions must work without the extension module's bindings.
export function isolatedScript(func,context){
  return vm.runInNewContext('('+func.toString()+')',context);
}

export function browser(ctx,tab){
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
