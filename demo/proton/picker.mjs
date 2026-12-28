// Prevent the native chooser even if the demo file is unavailable.
const input=document.getElementById('files');
input.addEventListener('click',event=>{
  event.preventDefault();
  showFiles();
});
const style=document.createElement('link');
style.rel='stylesheet';
style.href='finder.css';
const sheet=document.createElement('dialog');
sheet.className='finder';
sheet.id='openSheet';
sheet.innerHTML=`
  <div class="files">
    <div class="location">〈　〉　 ☷<span>📁 Downloads　　 ﹀</span>　⚲ Search</div>
    <div class="columns">Name<span>Kind</span></div>
    <div class="stripes"><button id="emlRow" aria-pressed="false">✉　email.eml<span>Email message</span></button></div>
    <div class="buttons"><button id="cancelFile">Cancel</button><button id="openFile" disabled>Open</button></div>
  </div>`;
document.head.append(style);
document.body.append(sheet);
const row=sheet.querySelector('#emlRow');
const open=sheet.querySelector('#openFile');
sheet.querySelector('#cancelFile').onclick=()=>sheet.close();
row.onclick=()=>{
  row.setAttribute('aria-pressed','true');
  open.disabled=false;
};
async function showFiles(){
  row.hidden=open.disabled=true;
  row.setAttribute('aria-pressed','false');
  sheet.showModal();
  const response=await fetch('email.eml',{cache:'no-store'}).catch(()=>null);
  if(!response?.ok)return;
  const file=new File([await response.blob()],'email.eml',{type:'message/rfc822'});
  row.hidden=false;
  open.onclick=()=>{
    sheet.close();
    const transfer=new DataTransfer();
    transfer.items.add(file);
    input.files=transfer.files;
    input.dispatchEvent(new Event('change',{bubbles:true}));
  };
}
