import {original} from './message.mjs';

export function createDemoTab(raw,update){
  const idle={label:'Prepare SpamCop',phase:'idle',message:'',disabled:false};
  if(raw.replace(/\r\n?/g,'\n')!==original){
    update({...idle,disabled:true,message:'Only the demo message is available.'});
    return {open(){},dispose(){}};
  }
  let tabId,disposed=false;
  function removed(id){
    if(id!==tabId)return;
    tabId=undefined;
    update(idle);
  }
  chrome.tabs.onRemoved.addListener(removed);
  update(idle);
  async function open(){
    update({...idle,disabled:true});
    try{
      const parent=await chrome.windows.getLastFocused({windowTypes:['normal']});
      if(disposed)return;
      if(tabId===undefined){
        const tab=await chrome.tabs.create({windowId:parent.id,url:chrome.runtime.getURL('spamcop/spamcop.html')});
        tabId=tab.id;
      }else await chrome.tabs.update(tabId,{active:true});
      await chrome.windows.update(parent.id,{focused:true});
      if(!disposed)update({...idle,label:'View SpamCop',hasTab:true});
    }catch{
      tabId=undefined;
      if(!disposed)update({...idle,message:'Could not open the demo tab.'});
    }
  }
  return {open,dispose(){disposed=true;chrome.tabs.onRemoved.removeListener(removed)}};
}
