'use strict';
const byId = id => document.getElementById(id);
const labels = ['Events','Outdoors','Reading','Receipts','Recipes','Studio','Travel'];
const folders = [
  ['Inbox','inbox'],['Starred','star'],['Snoozed','clock'],['Important','important'],
  ['Sent','sent'],['Drafts','draft'],['All Mail','mail'],['Spam','spam'],['Trash','trash'],['More','down']
];
const mail = [...inbox,...spam].map(([sender,subject,date,label,flags=''],i)=>({
  sender,subject,date,label,folder:i<inbox.length?'Inbox':'Spam',
  unread:flags.includes('new'),star:flags.includes('star'),clip:flags.includes('clip')
}));
const featured=mail[inbox.length];
const nav = new Map();
const selected = new Set();
let current='Inbox';
let visible=[];

function node(tag,cls='',text=''){
  const el=document.createElement(tag);
  el.className=cls;
  el.textContent=text;
  return el;
}
function icon(name){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const use=document.createElementNS(svg.namespaceURI,'use');
  use.setAttribute('href','#'+name);
  svg.setAttribute('aria-hidden','true');
  svg.append(use);
  return svg;
}
function addFolder(name,symbol){
  const enabled=['Inbox','Spam','Starred','All Mail'].includes(name)||labels.includes(name);
  const link=node(enabled?'button':'div','folder');
  link.append(icon(symbol),node('span','',name));
  if(enabled){
    link.setAttribute('aria-label',name);
    link.onclick=()=>openFolder(name);
    nav.set(name,link);
  }
  if(enabled)updateCount(name);
  byId(symbol==='label'?'tags':'folders').append(link);
}
function updateCount(name){
  const link=nav.get(name);
  link.querySelector('small')?.remove();
  const unread=mail.filter(m=>m.folder===name&&m.unread).length;
  if(unread)link.append(node('small','',unread));
}
function openFolder(name){
  current=name;
  for(const [folder,link] of nav)link.setAttribute('aria-current',String(folder===name));
  byId('query').value=name==='Spam'?'in:spam':'';
  byId('warning').hidden=name!=='Spam';
  render();
}
function inFolder(message){
  if(current==='Starred')return message.star;
  if(current==='All Mail')return message.folder!=='Spam';
  return message.folder===current||message.label===current;
}
function syncSelection(){
  const all=byId('all');
  all.disabled=!visible.length;
  all.checked=!!visible.length&&selected.size===visible.length;
  all.indeterminate=selected.size>0&&!all.checked;
}
function updateStar(button,message){
  button.setAttribute('aria-pressed',String(message.star));
  button.setAttribute('aria-label',(message.star?'Unstar ':'Star ')+message.subject);
}
function messageRow(m){
  const row=node('div','message'+(m.unread?' unread':''));
  const check=node('input');
  check.type='checkbox';
  check.setAttribute('aria-label','Select '+m.subject);
  check.onchange=()=>{
    if(check.checked)selected.add(m);
    else selected.delete(m);
    syncSelection();
  };
  const star=node('button','star');
  star.append(icon('star'));
  updateStar(star,m);
  star.onclick=()=>{
    m.star=!m.star;
    updateStar(star,m);
    if(current==='Starred')render();
  };
  const title=node(m===featured?'button':'div','subject');
  if(m===featured){
    row.classList.add('featured');
    row.onclick=e=>{
      if(!e.target.closest('input,.star'))openMessage();
    };
  }
  if(m.label)title.append(node('span','tag color'+labels.indexOf(m.label),m.label));
  title.append(document.createTextNode(m.subject));
  const attachment=node('span','attachment');
  if(m.clip)attachment.append(icon('clip'));
  row.append(check,star,icon('important'),node('span','sender',m.sender),title,attachment,node('small','',m.date));
  return row;
}
function render(){
  byId('reading').hidden=true;
  document.title=current+' · Gmail demo';
  const value=byId('query').value;
  const term=value.replace(/^in:spam\b/i,'').trim().toLowerCase();
  byId('clear').hidden=!value;
  byId('filters').hidden=current!=='Spam'&&!term;
  visible=mail.filter(m=>inFolder(m)&&(m.sender+' '+m.subject).toLowerCase().includes(term));
  byId('count').textContent=visible.length?'1–'+visible.length+' of '+visible.length:'0 of 0';
  byId('rows').replaceChildren(...visible.map(messageRow));
  if(!visible.length)byId('rows').append(node('p','empty','No matching messages.'));
  byId('scroll').scrollTop=0;
  selected.clear();
  syncSelection();
}
folders.forEach(([name,symbol])=>addFolder(name,symbol));
labels.forEach((name,i)=>{addFolder(name,'label');nav.get(name).classList.add('color'+i)});
byId('all').onchange=()=>{
  const checked=byId('all').checked;
  for(const box of document.querySelectorAll('.message input'))if(box.checked!==checked)box.click();
};
byId('query').oninput=render;
byId('clear').onclick=()=>{openFolder('Inbox');byId('query').focus()};
byId('reload').onclick=render;
byId('collapse').onclick=()=>{
  const compact=document.body.classList.toggle('compact');
  byId('collapse').setAttribute('aria-expanded',String(!compact));
};
openFolder('Inbox');
