export function symbol(name){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('class',name);
  const use=document.createElementNS(ns,'use');
  use.setAttribute('href','#'+name);
  svg.append(use);
  return svg;
}

export function setupAbout($){
  const {version,author}=chrome.runtime.getManifest();
  $('developerName').textContent=author;
  $('footerVersion').textContent=$('aboutVersion').textContent='v'+version;
  $('openAbout').onclick=()=>$('about').showModal();
  $('dismissAbout').onclick=$('closeAbout').onclick=()=>$('about').close();
  $('about').onclose=()=>$('openAbout').focus();
}

// One shared, viewport-positioned popover. Never insert message content here.
export function views($,resetKeys,onViewChange){
  const popup=$('infoPanel'),list=$('list');
  let trigger,content,last,returnTo,scroll=0;
  function closeInfo(focus=false){
    if(!trigger)return;
    popup.hidden=content.hidden=true;
    trigger.setAttribute('aria-expanded','false');
    if(focus)trigger.focus({preventScroll:true});
    trigger=null;
  }
  function wire(button,name,guide=false){
    button.setAttribute('aria-controls','infoPanel');
    button.setAttribute('aria-expanded','false');
    button.onclick=()=>openInfo(button,name,guide);
  }
  function openInfo(button,name,guide,finalControl){
    last=finalControl||(guide?$('guide'):$('dismissInfo'));
    const same=trigger===button;
    closeInfo();
    if(same)return;
    trigger=button;
    content=$(name+'Tip');
    button.setAttribute('aria-expanded','true');
    $('guide').hidden=!guide;
    popup.hidden=content.hidden=false;
    popup.scrollTop=0;
    const r=button.getBoundingClientRect();
    const left=Math.max(8,Math.min(r.left+r.width/2-popup.offsetWidth/2,innerWidth-popup.offsetWidth-8));
    const below=r.bottom+8,above=r.top-popup.offsetHeight-8;
    const top=below+popup.offsetHeight<=innerHeight-8?below:above;
    popup.style.left=left+'px';
    popup.style.top=Math.max(8,Math.min(top,innerHeight-popup.offsetHeight-8))+'px';
    $('dismissInfo').focus({preventScroll:true});
  }
  function info(parent,name,label){
    const button=document.createElement('button');
    button.className='info';
    button.setAttribute('aria-label',label);
    button.append(symbol('information'));
    wire(button,name);
    parent.append(button);
  }
  for(const name of ['capture','paste','file'])wire($(name+'Info'),name,true);
  $('dismissInfo').onclick=()=>closeInfo(true);
  popup.onkeydown=e=>{
    if(e.key!=='Tab')return;
    if(e.shiftKey&&e.target===$('dismissInfo')||!e.shiftKey&&e.target===last){
      e.preventDefault();
      closeInfo(true);
    }
  };
  $('review').onscroll=list.onscroll=()=>closeInfo();
  globalThis.onresize=()=>closeInfo();
  function menu(open){
    $('dashMenu').hidden=!open;
    $('dashToggle').setAttribute('aria-expanded',String(open));
  }
  $('dashToggle').onclick=()=>menu($('dashMenu').hidden);
  document.addEventListener('focusin',({target})=>{
    if(!$('dashMenu').hidden&&target!==$('dashToggle')&&!$('dashMenu').contains(target))menu(false);
  });
  document.onclick=e=>{
    if(!e.target.closest?.('#dashToggle'))menu(false);
    if(trigger&&!trigger.contains(e.target)&&!popup.contains(e.target))closeInfo();
  };
  function view(name,from){
    closeInfo();
    menu(false);
    const help=name==='help',settings=name==='settings';
    if(!$('review').hidden&&name){scroll=list.scrollTop;returnTo=from}
    const leavingSettings=!$('settings').hidden&&!settings;
    if(settings||leavingSettings)resetKeys();
    $('review').hidden=!!name;
    $('settings').hidden=!settings;
    $('help').hidden=!help;
    $('keyToggle').hidden=!!name;
    $('keyToggle').setAttribute('aria-expanded',String(settings));
    $('done').hidden=!name;
    $('identity').hidden=$('dashToggle').hidden=help;
    $('helpTitle').hidden=!help;
    onViewChange(leavingSettings);
    if(name){
      $(name).scrollTop=0;
      $('done').focus();
    }else{
      list.scrollTop=scroll;
      // A toolbar capture can hide the empty queue while instructions are open.
      if(returnTo===$('emptyGuide')&&$('empty').hidden)returnTo=$('captureInfo');
      returnTo?.focus({preventScroll:true});
      returnTo=null;
    }
  }
  $('keyToggle').onclick=()=>view('settings',$('keyToggle'));
  const instructions=$('help').querySelectorAll('details');
  for(const section of instructions){
    section.ontoggle=()=>{
      if(!section.open)return;
      for(const otherSection of instructions)if(otherSection!==section)otherSection.open=false;
    };
  }
  $('guide').onclick=()=>view('help',trigger);
  $('emptyGuide').onclick=()=>view('help',$('emptyGuide'));
  $('done').onclick=()=>view(null);
  document.onkeydown=e=>{
    if(e.key!=='Escape'||e.target?.closest?.('dialog'))return;
    if(!$('dashMenu').hidden){menu(false);$('dashToggle').focus()}
    else if(trigger)closeInfo(true);
    else if(!$('done').hidden&&!$('done').disabled)view(null);
  };
  return {info,openInfo,closeInfo,settings:()=>view('settings',$('keyToggle'))};
}
