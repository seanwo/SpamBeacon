import {cardHighlight,detailToggle} from './feedback.mjs';
import {symbol} from './views.mjs';
import {primary,optionalServices,manualServices} from './services.mjs';
import {optionalChoice,status as messageStatus} from './queue.mjs';

let disclosureId=0;

export function createCard(row,{ui,configure,onChoose,onRemove,showsError}){
  const card = document.createElement('article');
  card.tabIndex=-1;
  const highlight=cardHighlight(card);
  const {reports}=row;
  function part(tag,text,parent=card,style=''){
    const el = document.createElement(tag);
    el.className = style;
    el.textContent = text;
    parent.append(el);
    return el;
  }
  const top = part('div','',card,'row space top');
  part('strong',row.subject,top);
  const remove = part('button','Remove',top);
  remove.setAttribute('aria-label',remove.textContent+' '+row.subject);
  remove.onclick=()=>onRemove(row);
  part('small',row.from+' · '+(row.bytes/1000).toFixed(1)+' KB'+(row.attachment?' · Possible attachment':''));
  const details=part('details','',card,'sourceLine');
  const summary=part('summary','Review original source',details);
  summary.setAttribute('aria-label',summary.textContent+' for '+row.subject);
  summary.prepend(symbol('chevron'));
  const pre = part('pre','',details);
  details.ontoggle = () => { pre.textContent = details.open ? row.raw : ''; };
  const {outcome:badge,error}=serviceRow(primary,'About '+primary.name);
  const options=optionalServices.map(optionalControl);
  const tabs=manualServices.map(manualControl);

  function serviceRow({slot,name},infoLabel){
    const line=part('div','',card,'serviceRow');
    const label=part('span',name,line,'serviceName');
    ui.info(line,slot,infoLabel);
    const state=part('div','',line,'serviceState');
    const outcome=part('span','',state,'badge');
    outcome.setAttribute('role','status');
    outcome.setAttribute('aria-label',name);
    const message=part('div','',card,'messageLine');
    const field=part('small','',message,'errorText');
    const toggle=part('button','Details',message,'link detailToggle');
    toggle.setAttribute('aria-label',name+' error details');
    const detail=part('small','',card,'diagnostics');
    detail.id='errorDetails'+(++disclosureId);
    const error={field,update:detailToggle(toggle,detail)};
    return {line,label,state,outcome,error};
  }

  function statusLabel(slot){
    if(reports.inFlight===slot)return 'Sending…';
    if(reports[slot]==='failed')return 'Failed';
    return reports.results[slot]?.label||'Pending';
  }

  function showError({field,update},slot,enabled=true){
    const result=reports.results[slot];
    field.textContent=reports[slot]==='failed'&&result?result.label:'';
    field.hidden=!enabled||!field.textContent||!!showsError?.(row,slot,field.textContent);
    update(field.hidden?'':result.detail);
  }

  function draw(context){
    remove.disabled=context.busy;
    card.className=reports[primary.slot];
    card.setAttribute('aria-label',row.subject+', '+messageStatus(row));
    badge.textContent=statusLabel(primary.slot);
    showError(error,primary.slot);
    for(const update of options)update(context);
  }

  function optionalControl(service){
    const {slot,name,minimum,requires}=service;
    const {line,label,state,outcome,error}=serviceRow(service,'Why use '+name+'?');
    const choice=document.createElement('label');
    choice.className='choice';
    line.prepend(choice);
    const select=part('input','',choice);
    select.type='checkbox';
    const prompt=part('span','Also submit to '+name,choice);
    select.setAttribute('aria-label',prompt.textContent+' for '+row.subject);
    const config=part('button','Configure API key',state,'link');
    config.onclick=configure;
    select.onchange=()=>onChoose(row,slot,select.checked);
    return ({busy,availability})=>{
      const {ready,hasKeys}=availability[slot];
      const {tooSmall,locked,enabled,canChoose}=optionalChoice(row,service,ready);
      choice.hidden=locked;
      select.disabled=busy||!canChoose;
      select.checked=!!reports[slot];
      label.hidden=!locked;
      config.hidden=locked||tooSmall||canChoose;
      config.disabled=busy;
      config.textContent=hasKeys?'Review Settings':'Configure API key';
      outcome.hidden=!config.hidden;
      if(locked){
        const paused=reports[slot]&&reports[slot]!=='submitted'&&!enabled;
        outcome.className='badge '+(paused||!reports[slot]?'waiting':reports[slot]);
        outcome.textContent=!reports[slot]?'Not selected':paused?'Paused':statusLabel(slot);
      }else if(reports[slot]){
        const waiting=reports[requires.slot]==='failed'||reports.inFlight===requires.slot;
        outcome.className=waiting?'badge waiting':'badge pending';
        outcome.textContent=waiting?'Waiting for '+requires.name:'Pending';
      }else{
        outcome.className='optionalHint';
        outcome.textContent=tooSmall?'Minimum '+minimum+' bytes':'Optional';
      }
      showError(error,slot,enabled);
    };
  }

  function manualControl({slot,name,disclosure,createTab}){
    const line = part('div','',card,'manualRow');
    const prepare = part('button','',line,'manualButton');
    const label = part('span','',prepare);
    prepare.append(symbol('openSite'));
    ui.info(line,slot,'Why use '+name+'?');
    const status = part('span','',line,'manualStatus');
    status.setAttribute('role','status');
    status.setAttribute('aria-label',name);
    const note=part('small',disclosure,card,'manualDisclosure');
    note.prepend(symbol('eye'));
    note.id='manualDisclosure'+(++disclosureId);
    prepare.setAttribute('aria-describedby',note.id);
    const controller = createTab(row.raw, state => {
      label.textContent = state.label;
      prepare.setAttribute('aria-label',state.label+' for '+row.subject);
      prepare.disabled = state.disabled;
      prepare.className = 'manualButton'+(state.hasTab&&!state.retry?' open':'');
      status.className = 'manualStatus '+state.phase;
      status.textContent = state.message;
    });
    prepare.onclick = controller.open;
    return controller;
  }
  function dispose(){
    highlight.clear();
    for(const tab of tabs)tab.dispose();
    details.ontoggle=null;
    pre.textContent='';
    card.remove();
  }
  return {card,draw,highlight:highlight.show,dispose};
}
