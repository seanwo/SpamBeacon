import {apiServices,services,primary,dashboardLabel} from './services.mjs';
import {symbol} from './views.mjs';

function add(parent,tag,text='',className='',id=''){
  const el=document.createElement(tag);
  if(id)el.id=id;
  if(className)el.className=className;
  if(text)el.textContent=text;
  parent.append(el);
  return el;
}
function link(parent,url,text){
  const anchor=add(parent,'a',text);
  anchor.href=url;
  anchor.target='_blank';
  anchor.rel='noopener noreferrer';
  return anchor;
}

function settingsFields(parent,service){
  const {name,slot,account,keyUrl,terms,privacy}=service;
  const fields={};
  function field(container,tag,key,text='',style=''){
    // Preserve the existing ok and orgOk control IDs.
    const idKey=key==='termsAccepted'?'ok':key;
    const id=service===primary?idKey:slot+idKey[0].toUpperCase()+idKey.slice(1);
    return fields[key]=add(container,tag,text,style,id);
  }
  const header=add(parent,'div','','row space keyLabel');
  const label=add(header,'label',name+' API key');
  if(service!==primary)add(label,'span',' · Optional');
  field(header,'span','keyText','Not configured','keystate').setAttribute('role','status');
  const checkStatus=field(header,'span','checkStatus','','keystate');
  checkStatus.setAttribute('role','status');
  checkStatus.hidden=true;
  const links=add(parent,'div','','row keylinks');
  link(links,account,'Create account ↗').setAttribute('aria-label','Create account for '+name);
  link(links,keyUrl,'Get API key ↗').setAttribute('aria-label','Get API key for '+name);
  const key=field(parent,'input','key');
  Object.assign(key,{type:'password',autocomplete:'off',spellcheck:false,placeholder:'Paste your API key'});
  label.htmlFor=key.id;
  const remember=add(parent,'label','','choice');
  field(remember,'input','remember').type='checkbox';
  remember.append('Remember on this device');
  fields.remember.setAttribute('aria-label',remember.textContent+' ('+name+')');
  const actions=add(parent,'div','','pair keyActions');
  field(actions,'button','save','Save & Check Key','primary').disabled=true;
  field(actions,'button','check','Check API','primary').hidden=true;
  field(actions,'button','forget','Forget Key','danger').hidden=true;
  for(const button of actions.children)button.setAttribute('aria-label',button.textContent+' for '+name);
  const feedback=add(parent,'div','','keyFeedback');
  const messages=add(feedback,'div');
  field(messages,'small','keyInfo').setAttribute('role','status');
  const detail=field(messages,'span','lookup');
  detail.hidden=true;
  checkStatus.setAttribute('aria-describedby',detail.id);
  const dismiss=field(feedback,'button','dismissKey','','dismiss');
  dismiss.hidden=true;
  dismiss.setAttribute('aria-label','Dismiss '+name+' confirmation');
  dismiss.append(symbol('statusClose'));
  add(parent,'hr');
  const choice=add(parent,'label','','choice');
  Object.assign(field(choice,'input','termsAccepted'),{type:'checkbox',autocomplete:'off'});
  const consent=add(choice,'span','I accept the ');
  link(consent,terms,name+' terms');
  if(privacy){
    consent.append(' and acknowledge the ');
    link(consent,privacy,'privacy policy');
  }
  field(parent,'small','termsInfo').setAttribute('role','status');
  return fields;
}

function serviceTip(parent,service){
  const {slot,name,title,description,caution,preparation}=service;
  const tip=add(parent,'div','','',slot+'Tip');
  tip.hidden=true;
  add(tip,'h3',name+' — '+title);
  add(tip,'p',description);
  if(caution)add(tip,'p',caution,'caution');
  if(preparation){
    const note=add(tip,'p');
    add(note,'b','Prepare '+name);
    note.append(preparation);
  }
}

export function renderServices($){
  for(const service of services){
    if(service.dashboard){
      const anchor=link($('dashMenu'),service.dashboard,dashboardLabel(service)+' ↗');
      if(service===primary)anchor.id='dashboard';
    }
    serviceTip($('serviceTips'),service);
  }
  $('serviceNames').textContent=new Intl.ListFormat('en',{type:'disjunction'}).format(services.map(s=>s.name));
  const fields={};
  for(const service of apiServices){
    const {slot,name}=service;
    if(service!==primary)add($('keyPanels'),'hr','','divider');
    const group=add($('keyPanels'),'div');
    group.setAttribute('role','group');
    group.setAttribute('aria-label',name);
    fields[slot]=settingsFields(group,service);
    const row=add($('serviceRows'),'tr','','',slot+'Line');
    add(row,'th',name);
    for(const column of ['New','Retry','Total'])add(row,'td','','',slot+column);
    const terms=service===primary?$('reportTerms'):add($('reportTerms'),'span',' and ','',slot+'Consent');
    link(terms,service.terms,name+' terms');
  }
  return fields;
}
