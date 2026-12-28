'use strict';
const $=id=>document.getElementById(id);
const dialog=document.querySelector('dialog');
let junk=false;
function element(tag,text,style){
  const node=document.createElement(tag);
  node.className=style;
  node.textContent=text;
  return node;
}
function messageRow([from,subject,preview,time,extra],index){
  const featured=junk&&index===0;
  const row=element(featured?'button':'div','','row message');
  const sender=element('span','','from');
  sender.append(element('span',from+(junk?' <'+extra+'>':''),'address'));
  const initials=from.split(' ').slice(0,2).map(word=>word[0]).join('');
  sender.prepend(element('span',initials,'avatar'));
  const title=element('span',subject,'subject');
  title.append(element('span',preview,'preview'));
  if(!junk&&extra)title.append(element('small','▧　'+extra,'attachment'));
  row.append(sender,title,element('small',time,'time'));
  if(featured){
    row.id='featured';
    row.onclick=()=>{
      $('list').hidden=true;
      $('reading').hidden=false;
      document.querySelector('main').scrollTop=0;
      document.title=reward.subject+' · Outlook demo';
    };
  }
  return row;
}
function folder(isJunk){
  junk=isJunk;
  renderRibbon(junk);
  closeMenu();
  $('list').hidden=false;
  $('reading').hidden=true;
  $('inbox').setAttribute('aria-current',String(!junk));
  $('junk').setAttribute('aria-current',String(junk));
  $('folder').textContent=junk?'Junk Email':'Inbox';
  $('expiration').hidden=!junk;
  document.title=$('folder').textContent+' · Outlook demo';
  const rows=$('rows');
  rows.replaceChildren();
  (junk?junkRows:inboxRows).forEach((entry,index)=>{
    if(junk&&(index===0||index===2))rows.append(element('div',index?'﹀　Yesterday':'﹀　Today','day'));
    rows.append(messageRow(entry,index));
  });
  document.querySelector('main').scrollTop=0;
}
function showMenu(id,trigger,open){
  const panel=$(id);
  panel.hidden=!open;
  trigger.setAttribute('aria-expanded',String(open));
  if(open){
    const rect=trigger.getBoundingClientRect();
    const submenu=id==='submenu';
    panel.style.top=Math.max(4,Math.min(submenu?rect.top:rect.bottom,innerHeight-panel.offsetHeight-10))+'px';
    panel.style.left=Math.max(4,(submenu?rect.left+5:rect.right)-panel.offsetWidth)+'px';
  }
}
function closeMenu(){
  showMenu('submenu',$('view'),false);
  showMenu('menu',$('more'),false);
}
$('more').onclick=()=> $('menu').hidden?showMenu('menu',$('more'),true):closeMenu();
$('view').onmouseenter=$('view').onclick=()=>showMenu('submenu',$('view'),true);
$('showSource').onclick=()=>{
  closeMenu();
  history.replaceState(null,'','?source');
  dialog.querySelector('pre').textContent=messageSource();
  dialog.showModal();
  dialog.querySelector('pre').scrollTop=0;
};
dialog.onclose=()=>{
  dialog.querySelector('pre').textContent='';
  history.replaceState(null,'',location.pathname);
  $('more').focus();
};
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#more,#menu,#submenu'))closeMenu();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!dialog.open)closeMenu();
});
window.addEventListener('resize',closeMenu);
$('inbox').onclick=()=>folder(false);
$('junk').onclick=$('back').onclick=()=>folder(true);
$('topic').textContent=reward.subject;
$('sender').textContent=reward.from+' <'+reward.address+'>';
for(const field of ['headline','intro','details','action'])$(field).textContent=reward[field];
folder(false);
