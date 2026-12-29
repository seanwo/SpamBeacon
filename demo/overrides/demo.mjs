import {target} from './origin.mjs';
import {demoKeys} from './fixtures.mjs';

if(!target.firstUse){
  await chrome.storage.local.set({
    privacyNoticeV1:true,spamhausTermsAccepted:true,spamorgTermsAccepted:true
  });
  await chrome.storage.session.set({apiKey:demoKeys.spamhaus,spamorgApiKey:demoKeys.spamorg});
  document.getElementById('webmailAccess').hidden=true;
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
if(!target.firstUse)for(const input of document.querySelectorAll('input[type=password]')){
  input.disabled=true;
  input.placeholder='Demo credentials only';
}
