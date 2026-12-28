'use strict';
const reading=byId('reading');
const more=byId('more');
const actions=byId('actions');
let listTop=0;

function openMessage(){
  listTop=byId('scroll').scrollTop;
  featured.unread=false;
  updateCount('Spam');
  updateStar(byId('messageStar'),featured);
  byId('position').textContent=(visible.indexOf(featured)+1)+' of '+visible.length;
  document.title=delivery.subject+' · Gmail demo';
  reading.hidden=false;
  reading.querySelector('article').scrollTop=0;
  byId('heading').focus({preventScroll:true});
}
function returnToList(){
  setMenu(false);
  render();
  byId('scroll').scrollTop=listTop;
  document.querySelector('.featured .subject')?.focus({preventScroll:true});
}
function setMenu(open){
  actions.hidden=!open;
  more.setAttribute('aria-expanded',String(open));
  if(open)actions.scrollTop=0;
}
byId('heading').textContent=byId('headline').textContent=delivery.subject;
byId('from').textContent=delivery.sender+' <'+delivery.address+'>';
byId('date').textContent=delivery.date;
byId('tracking').textContent=delivery.tracking;
byId('copy').textContent=delivery.text;
prepareDownload(byId('download'));
byId('return').onclick=returnToList;
byId('unread').onclick=()=>{
  featured.unread=true;
  updateCount('Spam');
  returnToList();
};
byId('messageStar').onclick=e=>{
  featured.star=!featured.star;
  updateStar(e.currentTarget,featured);
};
more.onclick=()=>setMenu(actions.hidden);
actions.onclick=e=>{
  if(e.target.closest('a'))setMenu(false);
};
function dismissOutside(e){
  if(!actions.hidden&&!byId('options').contains(e.target))setMenu(false);
}
document.addEventListener('pointerdown',dismissOutside);
document.addEventListener('focusin',dismissOutside);
document.addEventListener('keydown',e=>{
  if(reading.hidden||e.key!=='Escape')return;
  if(actions.hidden)returnToList();
  else {setMenu(false);more.focus()}
});
