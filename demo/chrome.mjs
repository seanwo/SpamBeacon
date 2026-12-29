// Chrome DevTools Protocol over private child-process pipes, no listening port.
import {existsSync,globSync} from 'node:fs';
import {homedir} from 'node:os';
import {setTimeout as sleep} from 'node:timers/promises';

export function chromeExecutable(){
  const pattern=homedir()+'/Library/Caches/ms-playwright/chromium-*/chrome-*/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
  const chrome=process.env.DEMO_CHROME||globSync(pattern).sort().at(-1);
  if(!chrome||!existsSync(chrome))throw Error('Set DEMO_CHROME to the Chrome for Testing executable.');
  return chrome;
}

export async function until(read,description,timeout=8000){
  const end=Date.now()+timeout;
  do{
    const value=await read();
    if(value)return value;
    await sleep(70);
  }while(Date.now()<end);
  throw Error('Timed out waiting for '+description);
}

export function connect(browser){
  const pending=new Map();
  const input=browser.stdio[3],output=browser.stdio[4];
  let next=0,buffer='';
  output.setEncoding('utf8').on('data',chunk=>{
    const messages=(buffer+chunk).split('\0');
    buffer=messages.pop();
    for(const message of messages){
      const {id,result,error}=JSON.parse(message);
      const request=pending.get(id);
      if(!request)continue;
      pending.delete(id);
      if(error)request.reject(Error(error.message));
      else request.resolve(result);
    }
  });
  browser.once('exit',()=>{
    for(const request of pending.values())request.reject(Error('Demo closed'));
    pending.clear();
  });
  function send(method,params={},sessionId){
    if(browser.exitCode!==null||browser.signalCode)return Promise.reject(Error('Demo closed'));
    return new Promise((resolve,reject)=>{
      const id=++next;
      pending.set(id,{resolve,reject});
      input.write(JSON.stringify({id,method,params,sessionId})+'\0');
    });
  }
  async function target(type,matches){
    return until(async()=>{
      const {targetInfos}=await send('Target.getTargets',{filter:[{type}]});
      return targetInfos.find(t=>matches(t.url));
    },type);
  }
  async function page(url){
    const {targetId}=await target('page',u=>u.split('#')[0]===url);
    const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
    const call=(name,data)=>send(name,data,sessionId);
    async function evaluate(expression){
      const {result,exceptionDetails}=await call('Runtime.evaluate',{expression,returnByValue:true});
      if(exceptionDetails)throw Error(exceptionDetails.exception?.description||exceptionDetails.text);
      return result.value;
    }
    // A newly created target can still have a completed blank document.
    await until(()=>evaluate(`location.href.split('#')[0]===${JSON.stringify(url)} &&
      document.readyState==='complete'`),'page load');
    async function setBounds(bounds){
      const {windowId}=await send('Browser.getWindowForTarget',{targetId});
      await send('Browser.setWindowBounds',{windowId,bounds});
    }
    return {evaluate,call,setBounds,insertText:text=>call('Input.insertText',{text}),mouse:params=>call('Input.dispatchMouseEvent',params)};
  }
  async function capture(url,id){
    const {targetId}=await target('tab',u=>u===url);
    await send('Extensions.triggerAction',{id,targetId});
    return page('chrome-extension://'+id+'/report.html');
  }
  async function toolbarTree(){
    const url='chrome://accessibility/';
    const {targetId}=await send('Target.createTarget',{url,background:true});
    try{
      const inspector=await page(url);
      await until(()=>inspector.evaluate(`(()=>{
        const button=document.querySelector('button[id$="showOrRefreshTree"]:not([id^="page_"])');
        if(!button)return false;
        button.click();
        return true;
      })()`),'native Chrome window');
      return await until(()=>inspector.evaluate(`document.body.innerText.includes('class_name=ToolbarActionView') && document.body.innerText`),'pinned extension icon');
    }finally{await send('Target.closeTarget',{targetId})}
  }
  async function openPage(url){
    await send('Target.createTarget',{url});
    return page(url);
  }
  return {page,openPage,capture,target,toolbarTree};
}
