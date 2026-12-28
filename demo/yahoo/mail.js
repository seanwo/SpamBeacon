'use strict';
const paths={
  edit:'M3 16L16 3l5 5L8 21H3zM14 5l5 5',
  search:'M16 16l6 6M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  filter:'M3 6h18M3 12h18M3 18h18M8 3v6M16 9v6M8 15v6',
  home:'M2 11l10-8 10 8M5 9v12h14V9M10 21v-7h4v7',
  inbox:'M2 14l3-10h14l3 10v6H2zM2 14h7l1 2h4l1-2h7',
  mail:'M14 5H2v15h20V10M2 6l10 7 5-3M22 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  send:'M2 11l20-9-9 20-3-8zM10 14l7-7',
  draft:'M4 1h11l5 5v17H4zM15 1v6h5M8 12h8M8 17h6',
  calendar:'M2 5h20v17H2zM2 9h20M7 2v5M17 2v5M7 15h9m-3-3 3 3-3 3',
  trash:'M2 5h20M5 5l1 17h12l1-17M9 5V2h6v3M10 9v9M14 9v9',
  spam:'M12 2q4 4 10 4v9l-10 7-10-7V6q6 0 10-4zM9 9l6 6M15 9l-6 6',
  archive:'M1 4h22M1 9h7a4 4 0 0 0 8 0h7v11H1z',
  folder:'M2 20V5h7l3 3h10v12z',
  plus:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12h10M12 7v10',
  more:'M4 12h.1M12 12h.1M20 12h.1',
  cloud:'M6 21a5 5 0 0 1-1-10 7 7 0 0 1 14 0 5 5 0 0 1-1 10z',
  back:'M4 12h16M11 5l-7 7 7 7',
  reply:'M3 12l7-7v4q10 0 11 11-4-6-11-5v3z',
  forward:'M21 12l-7-7v4Q4 9 3 20q4-6 11-5v3z',
  print:'M6 7V2h12v5M6 18H2V7h20v11h-4M6 13h12v9H6z',
  contact:'M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M1 21q0-7 8-7t8 7zM16 8h7M19.5 4.5v7'
};
for(const el of document.querySelectorAll('[data-icon]')){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  const path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',paths[el.dataset.icon]);
  svg.append(path);
  el.prepend(svg);
}
const inbox=[
  ['Pine Ridge Lodge','Your reservation is confirmed','We look forward to your stay.'],
  ['Sam Torres','Bike ride on Saturday','Let’s meet at the west gate.'],
  ['Maple Books','New releases this month','Our staff picks are here.'],
  ['Avery Quinn','Potluck plans','I can bring dessert.'],
  ['Neighborhood Arts','The summer show','Tickets are now available.'],
  ['Blair Ellis','Lake photos','I picked out a few favorites.'],
  ['Greenway Rentals','Your rental receipt','Thanks for visiting us.'],
  ['Taylor Brooks','Coffee next week','Does Tuesday work for you?'],
  ['Echo Theater','Your tickets','Doors open at seven.'],
  ['Field Notes','Birds of the coast','This week we visit the estuary.']
];
const spam=[
  [offer.sender,offer.subject,offer.body[0]],
  ['Lucky Drawing','Your entry was selected','Collect your prize today.'],
  ['Auto Deals','Last chance to save','This offer ends in hours.'],
  ['Bonus Points','Unused points expire soon','Verify your membership.'],
  ['Coupon Center','A surprise in your cart','Open for details.']
];
const $=id=>document.getElementById(id);
const search=document.querySelector('input');
function part(tag,cls,text){
  const el=document.createElement(tag);
  el.className=cls;
  el.textContent=text;
  return el;
}
function row([from,subject,preview],i){
  const featured=from===offer.sender;
  const el=part(featured?'button':'div',featured?'message featured':'message','');
  const initials=from.split(' ').map(word=>word[0]).join('');
  el.append(part('i','box',''),part('b','avatar',initials),part('span','name',from),
    part('span','subject',subject+' · '+preview),part('time','','Jul '+(8-Math.floor(i/2))));
  if(featured)el.onclick=()=>{
    $('list').hidden=true;
    $('reading').hidden=false;
    document.title=offer.subject+' · Yahoo Mail demo';
  };
  return el;
}
function menu(open){
  $('menu').hidden=!open;
  $('more').setAttribute('aria-expanded',String(open));
}
function render(){
  const data=$('chip').hidden?inbox:spam;
  const query=search.value.trim().toLowerCase();
  $('rows').replaceChildren(...data.filter(item=>item.join(' ').toLowerCase().includes(query)).map(row));
}
function folder(isSpam){
  menu(false);
  search.value='';
  search.placeholder=isSpam?'Search in Spam':'Search your mail';
  $('chip').hidden=$('notice').hidden=!isSpam;
  $('inbox').setAttribute('aria-current',String(!isSpam));
  $('spam').setAttribute('aria-current',String(isSpam));
  $('reading').hidden=true;
  $('list').hidden=false;
  document.title=(isSpam?'Spam':'Inbox')+' · Yahoo Mail demo';
  render();
}
$('subject').textContent=offer.subject;
$('from').textContent=offer.sender;
document.querySelector('article').append(...offer.body.map(text=>part('p','',text)));
$('inbox').onclick=$('chip').onclick=()=>folder(false);
$('spam').onclick=$('back').onclick=$('close').onclick=()=>folder(true);
$('more').onclick=()=>menu($('menu').hidden);
$('original').onclick=()=>menu(false);
search.oninput=()=>{ $('reading').hidden=true; $('list').hidden=false; render() };
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.actions'))menu(false)});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('menu').hidden){menu(false);$('more').focus()}
});
folder(false);
