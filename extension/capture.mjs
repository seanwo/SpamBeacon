import {capturePatterns,sizeLimitError} from './core.mjs';
import {messageMaxBytes} from './limits.mjs';
import {webmailAccess} from './webmail-access.mjs';
import {visibleSource,webmailTarget} from './webmail.mjs';

async function sourceTab(tabId){
  if(tabId!=null)return chrome.tabs.get(tabId);
  // The focused window at click time is the review popup. Exclude popups.
  const browserWindow=await chrome.windows.getLastFocused({windowTypes:['normal']});
  if(browserWindow?.type!=='normal'||!Number.isInteger(browserWindow.id))return;
  const [tab]=await chrome.tabs.query({active:true,windowId:browserWindow.id});
  return tab;
}

export function captureControls($,ingest,messages,ui){
  const {ingestionError:showError,ingestionHint:showHint}=messages;
  const {chooseProvider}=webmailAccess($,ui,messages,capture);
  const button=$('capture'),label=$('captureLabel'),group=$('captureGroup');
  let active=0;
  function detecting(){
    button.disabled=active>0;
    group.className=active?'tool detecting':'tool';
    label.textContent=active?'Detecting…':'Capture';
  }
  async function resolveCaptureTarget(tabId,retry){
    const tab=await sourceTab(tabId);
    const target=tab?.url&&!tab.discarded&&webmailTarget(tab.url);
    if(retry&&(tab?.id!==retry.tabId||target?.id!==retry.provider)){
      showHint('Open the original in that provider and retry Capture.');
      return;
    }
    const usable=Number.isInteger(tab?.id)&&tab.id>=0&&!tab.discarded;
    if(tabId==null&&usable&&(!tab.url||target)){
      if(await chooseProvider(tab.id,target?.id))return;
    }
    if(!usable||!target){
      if(tabId!=null)return;
      showHint('No source found. Check the active tab and site access.');
      return;
    }
    return {tabId:tab.id,target};
  }
  async function readMessageSource({tabId,target}){
    const [frame]=await chrome.scripting.executeScript({
      target:{tabId},func:visibleSource,args:[target,messageMaxBytes,capturePatterns]
    });
    return frame?.result;
  }
  function handleCaptureResult(result,fromToolbar){
    if(result?.large)showError(sizeLimitError);
    else if(result?.incomplete)showError('Select the full source or clear your selection and try again.');
    else if(result?.headersOnly)showError('Headers only. Open the full source, including the body.');
    else if(result?.raw)ingest(result.raw);
    // The toolbar can also just open or focus the window.
    else if(!fromToolbar)showHint('No source found. Open the message source and try again.');
  }
  async function capture(tabId,retry){
    if(tabId!=null&&!$('accessTip').hidden)ui.closeInfo(true);
    active++;
    detecting();
    try{
      const source=await resolveCaptureTarget(tabId,retry);
      if(!source)return;
      const result=await readMessageSource(source);
      handleCaptureResult(result,tabId!=null);
    }catch{
      showError('Capture failed. Reopen the source or use Paste source.');
    }finally{
      active--;
      detecting();
    }
  }
  button.onclick=()=>{if(!active)return capture()};
  chrome.runtime.onMessage.addListener((msg,sender)=>{
    if(sender.id===chrome.runtime.id&&Number.isInteger(msg?.capture)&&msg.capture>0)void capture(msg.capture);
  });
  return {capture};
}
