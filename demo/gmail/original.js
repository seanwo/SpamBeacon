'use strict';
const field=id=>document.getElementById(id);
field('messageId').textContent=delivery.id;
field('created').textContent=delivery.date+' (Delivered after 2 seconds)';
field('sender').textContent=delivery.sender+' <'+delivery.address+'>';
field('recipient').textContent=delivery.recipient;
field('subject').textContent=delivery.subject;
const source=field('raw_message_text');
source.textContent=originalSource();
prepareDownload(field('download'));
const copy=field('copy');
let timer;
copy.onclick=async()=>{
  try{
    await navigator.clipboard.writeText(source.textContent);
    copy.textContent='Copied!';
  }catch{
    window.getSelection().selectAllChildren(source);
    copy.textContent='Selected — copy manually';
  }
  clearTimeout(timer);
  timer=setTimeout(()=>copy.textContent='Copy to clipboard',2500);
};
