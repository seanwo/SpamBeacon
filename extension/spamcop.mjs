import {spamCopMaxUnits} from './limits.mjs';

// The review window owns each tab association. No stored messages, cookies or passwords.
const home = 'https://www.spamcop.net/';
const sites = [home, 'https://members.spamcop.net/'];
const access = {origins:sites.map(site => site+'*')};

// SpamCop's formval measures the normalized textarea value in JS string units.
export const tooLarge = raw => raw.replace(/\r\n?/g,'\n').length > spamCopMaxUnits;

// Executed in the isolated world of the top document. Keep self-contained.
// Probe without the source, then validate again on the same document before filling.
export function reportingPage(raw,maxUnits){
  const origin = location.origin;
  if(!['https://www.spamcop.net','https://members.spamcop.net'].includes(origin))return 'unknown';
  const logout = document.querySelector('#login input[type="submit"][value="Log Out"]');
  const forms = document.querySelectorAll('form[name="submitspam"]');
  if(!logout && !forms.length){
    const login = document.querySelector('input[type="password"], a[href*="action=loginform"]');
    return login ? 'login' : 'unknown';
  }
  if(!logout || forms.length!==1)return 'unknown';
  const form = forms[0];
  // SpamCop includes <input name="action">, which shadows form.action.
  const action = new URL(form.getAttribute('action') || '/',document.baseURI).href;
  if(form.getAttribute('method')?.toLowerCase()!=='post' ||
     !['https://www.spamcop.net/sc','https://members.spamcop.net/sc'].includes(action) ||
     !form.querySelector('input[type="submit"][value="Process Spam"]'))return 'unknown';
  const boxes = form.querySelectorAll('textarea');
  if([...boxes].some(box=>box.value!==''))return 'occupied';
  if(form.querySelector('[name="headers"],[name="outhouse"]'))return 'split';
  const box = boxes[0];
  if(boxes.length!==1 || box.name!=='spam' || box.disabled || box.readOnly ||
     !box.getClientRects().length || getComputedStyle(box).visibility!=='visible')return 'unknown';
  if(raw===undefined)return 'ready';
  return fillTextarea(form,box);

  function fillTextarea(form,box){
    const text = raw.replace(/\r\n?/g,'\n');
    const limit = form.getAttribute('onsubmit')?.match(/formval\(\s*(\d+)\s*\)/);
    if(!Number.isSafeInteger(maxUnits) || maxUnits<1 || text.length>maxUnits || (limit && text.length>Number(limit[1])) ||
       (box.maxLength>=0 && text.length>box.maxLength))return 'large';
    box.value = text;
    return box.value===text ? 'filled' : 'unknown';
  }
}

function isReportingSite(url){
  try{return sites.includes(new URL(url).origin+'/')}catch{return false}
}

// One controller per card. Only the first verified fill is armed, including across login.
export function spamCopTab(raw, render, api=chrome){
  let tabId, phase='idle', revision=0, openingTab=false, disposed=false;
  const exceedsLimit=tooLarge(raw);
  const canRetry=()=>phase==='failed'||phase==='occupied';
  function show(next, message){
    phase=next;
    const retry=canRetry();
    const hasTab=tabId!==undefined;
    if(!disposed)render({
      hasTab,retry,
      label: retry ? 'Retry SpamCop' :
        hasTab ? 'View SpamCop' : 'Prepare SpamCop',
      message, phase, disabled:next==='large' || (next==='opening' && !hasTab)
    });
  }
  function detachTab(){
    revision++;
    if(tabId!==undefined){
      api.tabs.onUpdated.removeListener(onTabUpdated);
      api.tabs.onRemoved.removeListener(onTabRemoved);
      tabId=undefined;
    }
  }
  function reset(){
    detachTab();
    if(exceedsLimit)show('large','Message exceeds SpamCop’s size limit');
    else show('idle','Optional');
  }
  function onTabRemoved(id){if(id===tabId)reset()}
  function onTabUpdated(id,change,tab){
    if(id!==tabId)return;
    if(change.status==='loading'){
      revision++;
      if(phase==='filling')show('failed','Page changed. Check form before retrying.');
    }
    if(change.status!=='complete')return;
    if(!isReportingSite(tab.url)){reset();return}
    if(['opening','login','split'].includes(phase))void checkForm(tab);
  }
  function showFormResult(result){
    switch(result){
      case 'filled': return show('filled','Form ready for review');
      case 'login': return show('login','Waiting for sign-in');
      case 'split': return show('split','Select the all-in-one form in SpamCop');
      case 'occupied': return show('occupied','The form already contains text');
      case 'large': return show('large','Message exceeds SpamCop’s size limit');
      default: show('failed','SpamCop form unavailable');
    }
  }
  async function checkForm(tab){
    if(disposed || tab.id!==tabId || tab.status!=='complete' || tab.pendingUrl)return;
    if(!isReportingSite(tab.url)){reset();return}
    const checkRevision=++revision;
    try{
      const [probe]=await api.scripting.executeScript({target:{tabId},func:reportingPage});
      if(checkRevision!==revision)return;
      let result=probe?.result;
      if(result==='ready' && probe.documentId && probe.frameId===0){
        const granted=await api.permissions.contains(access);
        if(checkRevision!==revision)return;
        if(!granted){show('failed','Allow site access to prepare the form');return}
        // Disarm automatic checks before handing the original to this document.
        show('filling','Preparing form…');
        const [write]=await api.scripting.executeScript({
          target:{tabId,documentIds:[probe.documentId]},func:reportingPage,args:[raw,spamCopMaxUnits]
        });
        if(checkRevision!==revision)return;
        result=write?.result;
      }
      showFormResult(result);
    }catch{
      if(checkRevision===revision)show('failed','SpamCop form unavailable');
    }
  }

  async function focusExistingTab(id){
    const tab=await api.tabs.get(id);
    if(disposed||tabId!==id)return;
    if(tab.status==='complete'&&!isReportingSite(tab.url)){reset();return}
    await api.tabs.update(id,{active:true});
    await api.windows.update(tab.windowId,{focused:true});
  }

  async function retryForm(id,expectedRevision){
    if(disposed||tabId!==id||revision!==expectedRevision)return;
    const tab=await api.tabs.get(id);
    if(disposed||tabId!==id||revision!==expectedRevision)return;
    show('opening','Checking form…');
    await checkForm(tab);
  }

  // The extension itself is a popup. Open in a regular browsing window.
  async function createReportingTab(){
    const browserWindow=await api.windows.getLastFocused({windowTypes:['normal']}).catch(()=>null);
    if(disposed)return;
    if(browserWindow?.type==='normal'&&!browserWindow.incognito){
      return api.tabs.create({windowId:browserWindow.id,url:home,active:true});
    }
    const created=await api.windows.create({url:home,type:'normal',focused:true});
    return created.tabs?.[0]??(await api.tabs.query({windowId:created.id,active:true}))[0];
  }

  async function watchTab(tab){
    if(!Number.isInteger(tab?.id))throw Error();
    tabId=tab.id;
    api.tabs.onUpdated.addListener(onTabUpdated);
    api.tabs.onRemoved.addListener(onTabRemoved);
    show('opening','Opening…');
    void api.windows.update(tab.windowId,{focused:true}).catch(()=>{});
    // Catch completion before listener registration, without racing the event.
    const initialRevision=revision;
    const current=await api.tabs.get(tab.id);
    if(!disposed&&initialRevision===revision)await checkForm(current);
  }

  async function openNewTab(){
    const tab=await createReportingTab();
    if(!disposed)await watchTab(tab);
  }

  async function open(){
    if(disposed||openingTab||phase==='large')return;
    openingTab=true;
    const openRevision=revision;
    try{
      const retry=canRetry();
      if(tabId===undefined||retry){
        if(tabId===undefined)show('opening','Opening…');
        const granted=await api.permissions.request(access).catch(()=>false);
        if(disposed||openRevision!==revision)return;
        if(!granted){show('failed','Allow site access to prepare the form');return}
      }
      if(tabId===undefined)await openNewTab();
      else{
        // A View click must stay focus-only even if navigation changes the phase.
        const id=tabId;
        await focusExistingTab(id);
        if(retry)await retryForm(id,openRevision);
      }
    }catch{
      if(disposed||openRevision!==revision)return;
      if(phase==='filled'){show('filled','Unable to switch to the SpamCop tab');return}
      show('failed','Unable to open SpamCop');
    }finally{openingTab=false}
  }
  reset();
  return {open,dispose(){disposed=true;detachTab()}};
}
