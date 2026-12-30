import {target} from './origin.mjs';
import {demoKeys} from './fixtures.mjs';

if(!target.firstUse){
  await chrome.storage.local.set({
    privacyNoticeV1:true,spamhausTermsAccepted:true,spamorgTermsAccepted:true
  });
  if(target.id==='readme'){
    const {saveKey}=await import('./keys.mjs');
    for(const [id,key] of Object.entries(demoKeys))await saveKey(key,true,id);
    // Simulate the three grants without requesting access to any real inbox.
    const {webmailProviders}=await import('./webmail.mjs');
    const origins=webmailProviders.flatMap(p=>p.origins.map(origin=>origin+'/*'));
    chrome.permissions.getAll=async()=>({origins});
  }else{
    await chrome.storage.session.set({apiKey:demoKeys.spamhaus,spamorgApiKey:demoKeys.spamorg});
    document.getElementById('webmailAccess').hidden=true;
  }
}
document.addEventListener('click',e=>{
  if(e.target.closest('a,#webmailAccess'))e.preventDefault();
},true);
if(target.filePicker)await import('./picker.mjs');
await import('./report.mjs');
const messages=target.id==='spamcop'?[(await import('./spamcop/message.mjs')).original]:target.messages??[];
// Each paste prepends a row, so insert the last visible message first.
for(const original of messages.toReversed()){
  const clipboardData=new DataTransfer();
  clipboardData.setData('text/plain',original);
  document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
}
if(!target.firstUse&&target.id!=='readme')for(const input of document.querySelectorAll('input[type=password]')){
  input.disabled=true;
  input.placeholder='Demo credentials only';
}
