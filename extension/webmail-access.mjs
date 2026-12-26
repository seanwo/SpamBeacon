import {webmailProviders} from './webmail.mjs';

function grantState(access,origins){
  const count=access.origins.filter(origin=>origins.includes(origin)).length;
  return count===access.origins.length?'full':count?'partial':'none';
}

// The browser owns grants. Never persist a second copy of a user's choices.
export function webmailAccess($,ui,messages,resume){
  const choices=[];
  let revision=0,pending=false,sourceId,changeError='';
  async function sync(){
    const current=++revision;
    try{
      const {origins}=await chrome.permissions.getAll();
      if(current!==revision)return;
      // A successful read resolves a lookup failure, even if a change still failed.
      $('accessStatus').textContent=changeError;
      for(const {box,access} of choices){
        const state=grantState(access,origins);
        box.checked=state==='full';
        box.indeterminate=state==='partial';
        box.disabled=pending;
      }
    }catch{
      if(current!==revision)return;
      for(const {box} of choices)box.disabled=true;
      $('accessStatus').textContent='Could not check access. Review your browser’s extension settings.';
    }
  }
  async function change(access,enable,provider){
    if(pending)return;
    pending=true;
    const tabId=sourceId;
    if(provider)ui.closeInfo(true);
    for(const {box} of choices)box.disabled=true;
    changeError='';
    $('accessStatus').textContent='';
    let granted=false;
    try{
      // Request directly within the checkbox or provider button gesture.
      granted=enable?await chrome.permissions.request(access):await chrome.permissions.remove(access);
      if(!granted){
        if(provider)messages.ingestionHint('Access denied. Try the toolbar icon for temporary access.');
        else changeError='Access unchanged. Check your browser’s site permissions.';
      }
    }catch{
      if(provider)messages.ingestionError('Check site permissions in your browser and try again.');
      else changeError='Could not change access. Check your browser’s site permissions.';
    }finally{
      pending=false;
      await sync();
    }
    if(provider&&granted)await resume(undefined,{tabId,provider});
  }
  for(const {id,name,origins} of webmailProviders){
    if(!origins.length)continue;
    const access={origins:origins.map(origin=>origin+'/*')};
    const label=document.createElement('label'),box=document.createElement('input');
    label.className='choice';
    box.type='checkbox';
    box.id=id+'Access';
    box.disabled=true;
    box.onchange=()=>change(access,box.checked);
    label.append(box);
    label.append(name);
    $('accessChoices').append(label);
    const button=document.createElement('button');
    button.textContent=name;
    button.onclick=()=>change(access,true,id);
    $('accessButtons').append(button);
    choices.push({id,access,box,button});
  }
  function permissionsChanged(){
    if(!$('accessTip').hidden)ui.closeInfo(true);
    return sync();
  }
  chrome.permissions.onAdded.addListener(permissionsChanged);
  chrome.permissions.onRemoved.addListener(permissionsChanged);
  void sync();
  async function chooseProvider(tabId,provider){
    // A visible tab URL can come from activeTab alone. Require the saved host grants.
    const {origins}=await chrome.permissions.getAll();
    let last;
    for(const {id,access,button} of choices){
      const granted=grantState(access,origins)==='full';
      button.disabled=granted||!!provider&&provider!==id;
      if(!button.disabled)last=button;
    }
    if(!last)return false;
    sourceId=tabId;
    if(!$('review').hidden)ui.openInfo($('capture'),'access',false,last);
    return true;
  }
  return {chooseProvider};
}
