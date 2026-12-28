import {offer} from './offer.js';
const $=id=>document.getElementById(id);
const inbox=[
  ['Morgan Lee','Photos from the weekend'],['Orchard Library','Your hold is ready'],
  ['Kai Reed','Lunch on Friday?'],['Studio North','Spring workshop schedule'],
  ['Harbor Theater','Your tickets are confirmed'],['Dana Lane','Trail maps'],
  ['Juniper Market','Saturday market hours'],['Riley Gray','Revised itinerary'],
  ['Parkside Club','Garden tour signups'],['Lane Books','July reading list']
];
const spam=[[offer.sender,offer.subject],['Fast Funds','Your instant cash offer'],
  ['Holiday Deals','A free cruise for two'],['Survey Desk','Collect your reward today'],
  ['Parcel Office','Unclaimed package waiting']];
const icons={
  Inbox:'M2 14l4-10h12l4 10v6H2zM2 14h6l2 3h4l2-3h6',
  Drafts:'M4 2h11l5 5v15H4zM14 2v6h6M8 12h8M8 16h6',
  Sent:'M2 10l20-8-8 20-4-8zM10 14L22 2',
  Star:'M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z',
  Archive:'M2 3h20v5H2zM4 8v13h16V8M9 12h6',
  Spam:'M10 2c5 2 6 6 4 10q4-1 4-4c10 16-18 19-13 5 1-3 6-5 5-11z',
  Trash:'M3 6h18M5 6l1 15h12l1-15M9 6V3h6v3M10 9v9M14 9v9',
  Mail:'M2 5h20v14H2zM2 6l10 7 10-7',
  Export:'M6 10H3v11h18V10h-3M12 15V2m-5 5 5-5 5 5',
  Print:'M6 8V2h12v6M6 18H2V8h20v10h-4M6 13h12v9H6z',
  Move:'M2 20V5h7l3 3h10v12zM5 14h10m-3-3 3 3-3 3',
  Tag:'M2 3h10l10 10-9 9L2 12zM6 7h2',
  Filter:'M2 3h20l-8 10v8l-4-2v-6z',
  Down:'M7 10l5 5 5-5'
};
function icon(key){
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[key]+'"/></svg>';
}
function navigation(){
  const folders=['Inbox','Drafts','Sent','Starred','Less','Archive','Spam','Trash','All mail','Views','Mailing lists','Folders','Labels'];
  const symbols={Starred:'Star',Less:'Down','All mail':'Mail','Mailing lists':'Mail'};
  $('folders').innerHTML=folders.map(name=>{
    const key=symbols[name]||name;
    const id=name==='Folders'?'folders-section':name.toLowerCase().replace(' ','-');
    const active=['Inbox','Spam'].includes(name);
    return '<button id="'+id+'" '+(active?'':'disabled')+'>'+icon(icons[key]?key:'Down')+name+'</button>';
  }).join('');
  $('inbox').onclick=()=>showFolder(false);
  $('spam').onclick=()=>showFolder(true);
}
function showFolder(junk){
  const name=junk?'Spam':'Inbox';
  document.title=name+' | Proton Mail';
  $('folder').textContent=name;
  $('inbox').classList.toggle('selected',!junk);
  $('spam').classList.toggle('selected',junk);
  $('actions').hidden=$('reading').hidden=true;
  $('search').hidden=$('list').hidden=false;
  $('notice').hidden=!junk;
  $('rows').innerHTML=(junk?spam:inbox).map(([sender,subject],i)=>{
    const initials=sender.split(' ').map(s=>s[0]).join('');
    return '<button class="message '+(junk&&!i?'featured"':'')+'"><span>'+initials+'</span>'+icon('Star')+
      sender+'<span class="subject">'+subject+'</span><time>Jul '+(8-Math.floor(i/2))+'</time></button>';
  }).join('');
  if(junk)document.querySelector('.featured').onclick=()=>{
    $('actions').hidden=$('reading').hidden=false;
    $('search').hidden=$('list').hidden=true;
  };
}
function reader(){
  for(const [key,value] of Object.entries(offer))$(key).textContent=value;
  $('address').textContent='<'+offer.address+'>';
  $('account').textContent=offer.recipient;
  $('back').onclick=()=>showFolder(true);
  $('tools').innerHTML=['Spam','Trash','Move','Tag','Filter'].map(icon).join('')+
    '<button id="more" aria-label="More" aria-expanded="false">…</button>';
  const actions=['Star','Archive','Mark as unread','Export','Print','View message details','View headers','View HTML','Report phishing'];
  const symbols=['Star','Archive','Mail','Export','Print','Drafts','Move','Tag','Spam'];
  $('menu').innerHTML=actions.map((name,i)=>'<button '+(name==='Export'?'id="export"':'disabled')+'>'+icon(symbols[i])+name+'</button>').join('');
  function toggle(open){
    $('menu').hidden=!open;
    $('more').setAttribute('aria-expanded',String(open));
  }
  document.addEventListener('click',e=>toggle(e.target===$('more')&&$('menu').hidden));
  document.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false)});
  $('export').onclick=()=>$('saveSheet').showModal();
  $('cancel').onclick=()=>$('saveSheet').close();
  $('save').onclick=async()=>{
    const response=await fetch('/save',{method:'POST'});
    if(!response.ok)throw Error('Demo export failed');
    $('saveSheet').close();
    $('saved').hidden=false;
    setTimeout(()=>$('saved').hidden=true,2200);
  };
}
navigation();
reader();
showFolder(false);
