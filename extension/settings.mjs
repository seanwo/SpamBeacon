import {readKey,saveKey,forgetKey,setKeyDenied,IncompleteKeyMove} from './keys.mjs';
import {symbol} from './views.mjs';
import {timedDismiss} from './feedback.mjs';
import {validToken} from './core.mjs';

const moveError='Possible duplicate keys. Select Forget Key, then re-enter it.';

function bindTermsPreference(serviceId,{termsAccepted:termsCheckbox,termsInfo},runExclusive){
  const termsId=serviceId+'TermsAccepted';
  async function loadTerms(){
    termsCheckbox.checked=false;
    try{
      termsCheckbox.checked=(await chrome.storage.local.get(termsId))[termsId]===true;
    }catch{
      termsInfo.textContent='Could not read this preference. Check the terms again.';
    }
  }
  async function saveTerms(){
    try{
      if(termsCheckbox.checked)await chrome.storage.local.set({[termsId]:true});
      else await chrome.storage.local.remove(termsId);
      termsInfo.className='';
      termsInfo.textContent='';
    }catch{
      termsInfo.className='error';
      termsInfo.textContent='Could not save this change. Your choice only applies to this window.';
    }
  }
  termsCheckbox.onchange=()=>runExclusive(saveTerms);
  return loadTerms;
}

function keyFeedback({key,lookup,dismissKey,keyText,checkStatus,keyInfo},returnFocus){
  let badgeTimer;
  const dismiss=timedDismiss(dismissKey,returnFocus);
  function showBadge(text=''){
    clearTimeout(badgeTimer);
    keyText.hidden=!!text;
    checkStatus.hidden=!text;
    checkStatus.textContent=text;
    checkStatus.className='keystate';
    checkStatus.title='';
    // The format error belongs to the input even after the badge expires.
    if(!key.validationMessage)lookup.textContent='';
  }
  function showResult(text,detail=''){
    showBadge(text);
    checkStatus.className='keystate '+(detail?'invalid':'saved');
    checkStatus.prepend(symbol(detail?'statusClose':'statusCheck'));
    checkStatus.title=lookup.textContent=detail;
    badgeTimer=setTimeout(showBadge,3000);
  }
  function showRemoval(){
    keyInfo.textContent='API key removed.';
    keyInfo.prepend(symbol('statusCheck'));
    dismiss(3000,()=>{keyInfo.textContent=''});
  }
  function resetLookup(){
    dismiss();
    key.setCustomValidity('');
    key.removeAttribute('aria-invalid');
    key.removeAttribute('aria-describedby');
    showBadge();
  }
  return {showResult,showRemoval,resetLookup,showBadge};
}

// Each controller owns only its service's settings. Keys are read on demand.
export function keyPanel({id:serviceId,access,optionalAccess,check:checkKey},fields,runExclusive){
  const {key:keyInput,remember,keyInfo,termsAccepted:termsCheckbox,save,check:recheck,forget,keyText}=fields;
  let hasSavedKey=false,remembered=false,storageError=false,accessGranted=!access;
  // A service denial is independent of browser permissions and key storage.
  let authorizationDenied=false,statusWriteFailed=false;
  const loadTerms=bindTermsPreference(serviceId,fields,runExclusive);
  const {showResult,showRemoval,resetLookup,showBadge}=keyFeedback(fields,()=>{
    (hasSavedKey?recheck:keyInput).focus({preventScroll:true});
  });

  function resetInput(clearFeedback=true){
    keyInput.value='';
    remember.checked=remembered;
    keyInput.placeholder=hasSavedKey?'Paste a new API key to replace the current key':'Paste your API key';
    if(clearFeedback)resetLookup();
    if(!storageError){
      if(statusWriteFailed)showStatusWarning();
      else if(hasSavedKey&&!accessGranted)showAccessHint();
      else keyInfo.textContent='';
    }
  }
  function updateKeyStatus(){
    if(storageError)keyText.textContent='Storage error';
    else if(authorizationDenied){
      keyText.textContent='Key invalid';
      keyText.prepend(symbol('statusClose'));
      keyText.className='keystate invalid';
      return;
    }else if(!hasSavedKey)keyText.textContent='Not configured';
    else keyText.textContent=remembered?'Saved on this device':'Saved for this session';
    keyText.className='keystate'+(hasSavedKey&&!storageError&&!authorizationDenied?' saved':'');
  }
  function update(busy){
    updateKeyStatus();
    const hasDraft=!!keyInput.value.trim();
    forget.hidden=!hasSavedKey&&!storageError;
    forget.disabled=busy||forget.hidden;
    recheck.hidden=!hasSavedKey||hasDraft;
    recheck.disabled=busy||recheck.hidden||storageError;
    save.hidden=!recheck.hidden;
    save.disabled=busy||!hasDraft||storageError;
    remember.disabled=busy||storageError;
    keyInput.disabled=termsCheckbox.disabled=busy;
  }
  function showStatusWarning(){
    keyInfo.textContent='Could not save the key status. Recheck the key before reporting.';
  }
  async function saveDeniedState(denied){
    try{
      await setKeyDenied(serviceId,denied);
      authorizationDenied=denied;
      statusWriteFailed=false;
      return true;
    }catch{
      statusWriteFailed=true;
      showStatusWarning();
      return false;
    }
  }
  async function rejectKey(){
    invalidate('denied');
    await saveDeniedState(true);
  }
  function invalidate(reason){
    if(reason==='key'){
      hasSavedKey=false;
      remembered=false;
      authorizationDenied=false;
    }
    if(reason==='denied'){
      showBadge();
      authorizationDenied=true;
    }
    if(reason==='access')accessGranted=false;
  }
  function configured(){return hasSavedKey&&termsCheckbox.checked&&accessGranted&&!storageError}
  function ready(){return configured()&&!authorizationDenied}
  function focus(){
    if(storageError)forget.focus();
    else if(!hasSavedKey)keyInput.focus();
    else if(!termsCheckbox.checked)termsCheckbox.focus();
    else recheck.focus();
  }
  function showAccessHint(){
    const host=new URL(access.origins[0]).hostname;
    keyInfo.textContent=optionalAccess?'Access to '+host+' is needed. Try again and allow access.':
      'Allow '+host+' in extension settings and retry.';
  }
  // Request directly from the button click, before reading a saved key.
  async function requestAccess(){
    const granted=await chrome.permissions.request(access).catch(()=>false);
    if(!granted){
      accessGranted=false;
      showAccessHint();
    }
    return granted;
  }
  async function checkAccess(){
    accessGranted=await chrome.permissions.contains(access).catch(()=>false);
    if(!accessGranted)showAccessHint();
    return accessGranted;
  }
  async function loadKey(){
    keyInfo.textContent='';
    try{
      const saved=await readKey(serviceId);
      hasSavedKey=!!saved.apiKey;
      remembered=saved.remember;
      authorizationDenied=!!saved.denied||(statusWriteFailed&&authorizationDenied);
      storageError=false;
    }catch(error){
      hasSavedKey=remembered=false;
      storageError=true;
      keyInfo.textContent=error instanceof IncompleteKeyMove?moveError:'Could not read the stored key. Try Forget Key and enter it again.';
    }
    if(!hasSavedKey)authorizationDenied=false;
    if(access&&hasSavedKey)await checkAccess();
    resetInput();
  }
  async function init(){
    await loadKey();
    await loadTerms();
  }
  function draftChanged(){
    if(!storageError)keyInfo.textContent='';
    resetLookup();
    update(false);
  }
  function showStorageFailure(error,message){
    if(error instanceof IncompleteKeyMove){
      storageError=true;
      resetInput();
      keyInfo.textContent=moveError;
    }else if(!storageError)keyInfo.textContent=message;
  }
  async function changeStorage(){
    if(!hasSavedKey||remember.checked===remembered)return;
    // A replacement in the input has not been checked yet.
    try{
      const current=await readKey(serviceId);
      if(!current.apiKey){await loadKey();return}
      await saveKey(current.apiKey,remember.checked,serviceId,authorizationDenied);
      statusWriteFailed=false;
      remembered=remember.checked;
      keyInfo.textContent='';
    }catch(error){
      remember.checked=remembered;
      showStorageFailure(error,'Could not change key storage. Check the key status and try again.');
    }
  }
  async function saveDraft(){
    const token=keyInput.value.trim();
    if(!token||storageError)return;
    resetLookup();
    if(!validToken(token)){
      showResult('Check failed','Paste only the API key, without spaces or the Bearer prefix.');
      keyInput.setCustomValidity(fields.lookup.textContent);
      keyInput.setAttribute('aria-invalid','true');
      keyInput.setAttribute('aria-describedby',fields.lookup.id);
      return;
    }
    if(optionalAccess&&!await requestAccess())return;
    const result=await validateKey(token);
    if(result?.ok===true)await storeVerifiedKey(token);
    else if(result)showFailure(result,hasSavedKey?' Your previous API key is unchanged.':' No API key was saved.');
  }
  async function storeVerifiedKey(token){
    try{
      await saveKey(token,remember.checked,serviceId);
      hasSavedKey=true;
      authorizationDenied=statusWriteFailed=false;
      remembered=remember.checked;
      resetInput(false);
      showResult('Check passed');
    }catch(error){
      await loadKey();
      showStorageFailure(error,'Could not save this key. Check the key status and try again.');
    }
  }
  async function removeKey(){
    try{
      await forgetKey(serviceId);
      invalidate('key');
      statusWriteFailed=storageError=false;
      resetInput();
      showRemoval();
    }catch{
      await loadKey();
      storageError=true;
      keyInfo.textContent='Removal incomplete. Try Forget Key again.';
    }
  }
  async function validateKey(token){
    if(access&&!await checkAccess())return;
    keyInfo.textContent='';
    showBadge('Checking API…');
    return checkKey(token);
  }
  function showFailure(result,extra=''){
    showResult(result.connectionFailed?'Connection failed':'Check failed',result.label+(result.detail?' '+result.detail+'.':'')+extra);
  }
  async function checkSavedKey(){
    if(!hasSavedKey||storageError||keyInput.value.trim())return;
    resetLookup();
    if(optionalAccess&&!await requestAccess())return;
    try{
      const {apiKey}=await readKey(serviceId);
      if(!apiKey){await loadKey();return}
      const result=await validateKey(apiKey);
      if(!result)return;
      if(result.authorizationDenied)return rejectKey();
      if(result.ok!==true)return showFailure(result);
      if(authorizationDenied&&!await saveDeniedState(false))return showBadge();
      showResult('Check passed');
    }catch(error){
      if(error instanceof IncompleteKeyMove)return showStorageFailure(error);
      showResult('Check failed','Unable to verify the API key. No email sent.');
    }
  }
  keyInput.oninput=draftChanged;
  remember.onchange=()=>runExclusive(changeStorage);
  save.onclick=async()=>{
    await runExclusive(saveDraft);
    // Native validation can focus the input once it is enabled again.
    if(keyInput.validationMessage)keyInput.reportValidity();
  };
  forget.onclick=()=>runExclusive(removeKey);
  recheck.onclick=()=>runExclusive(checkSavedKey);
  return {init,invalidate,rejectKey,configured,ready,focus,resetInput,update,hasKey:()=>hasSavedKey};
}
