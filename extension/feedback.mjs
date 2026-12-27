import {IncompleteSourceError} from './core.mjs';
import {dashboards} from './services.mjs';
import {queueSummary} from './queue.mjs';

export const plural=(n,word,multiple=word+'s')=>n+' '+(n===1?word:multiple);

// Each timed message owns its close button and cancels its previous timeout.
export function timedDismiss(button,returnFocus){
  let timer;
  return (duration,clear)=>{
    clearTimeout(timer);
    button.hidden=!duration;
    button.onclick=null;
    if(!duration)return;
    function dismiss(){
      const focused=document.activeElement===button;
      clearTimeout(timer);
      button.hidden=true;
      button.onclick=null;
      clear();
      if(focused)returnFocus();
    }
    button.onclick=dismiss;
    timer=setTimeout(dismiss,duration);
  };
}

const feedbackDuration=3000,detailDuration=5000;

export function cardHighlight(card){
  let timer;
  function clear(){
    clearTimeout(timer);
    card.removeAttribute('data-capture');
  }
  function show(tone){
    clearTimeout(timer);
    card.setAttribute('data-capture',tone);
    timer=setTimeout(clear,feedbackDuration);
  }
  return {show,clear};
}

// Keep expanded diagnostics open across redraws of the same result.
export function detailToggle(button,body){
  button.setAttribute('aria-controls',body.id);
  function expand(open){
    button.setAttribute('aria-expanded',String(open));
    body.hidden=!open;
  }
  button.onclick=()=>expand(body.hidden);
  return (text='')=>{
    if(body.textContent===text&&button.hidden===!text)return;
    body.textContent=text;
    button.hidden=!text;
    expand(false);
  };
}

function deliveryMessage({issues,summary}){
  if(!issues.length)return {text:summary};
  if(issues.length===1)return issues[0];
  const uncertain=issues.filter(issue=>issue.uncertain);
  const action=uncertain.length?'Check '+dashboards(uncertain)+' before retrying.':'Review details before retrying.';
  return {
    text:plural(issues.length,'issue')+' · '+action,
    detail:issues.map(issue=>[issue.text,issue.detail].filter(Boolean).join(' ')).join('\n')
  };
}

export function feedback($){
  const noticeDetails=detailToggle($('noticeToggle'),$('noticeDetails'));
  const warningDetails=detailToggle($('warningToggle'),$('warningDetails'));
  let delivery=null,failedCheck;
  const dismiss=timedDismiss($('dismissNotice'),()=>{
    let target=$('capture').disabled?'pasteToggle':'capture';
    if(!$('pastePanel').hidden)target='paste';
    else if(!$('filePanel').hidden)target='choose';
    $(target).focus({preventScroll:true});
  });
  // The timed banner and the latest delivery result have independent lifetimes.
  function showWarning(){
    const {text,detail}=delivery&&!delivery.inline?deliveryMessage(delivery):{text:''};
    $('deliveryWarning').textContent=text;
    warningDetails(detail);
  }
  function notice(message,tone='',duration,detail){
    if(delivery)delivery.inline=false;
    showWarning();
    displayNotice(message,tone,duration,detail);
  }
  function checkFailed(service,label,detail){
    notice(service.name+' · '+label+' No email sent.','error',0,detail);
    failedCheck=service;
  }
  function reset(){
    delivery=null;
    notice('');
  }
  function removed(row){
    if(delivery){
      for(const issue of delivery.issues)issue.affected.delete(row);
      delivery.issues=delivery.issues.filter(issue=>issue.affected.size);
    }
    // Removing a failed card is not a successful submission. Recompute any
    // remaining failures in the warning area on the next queue refresh.
    if(!delivery?.inline||!delivery.issues.length)notice('');
  }
  $('dismissImport').onclick=()=>{
    displayNotice('','');
    ($('filePanel').hidden?$('fileToggle'):$('choose')).focus();
  };
  function displayNotice(message,tone,duration,detail){
    noticeDetails(detail);
    failedCheck=undefined;
    $('dismissImport').hidden=true;
    const icon=tone==='ok'?'statusCheck':tone==='hint'||tone==='duplicate'?'information':'statusAlert';
    $('noticeIcon').setAttribute('href',message?'#'+icon:'#information');
    $('notice').className = tone;
    $('notice').textContent = message;
    dismiss(duration,()=>displayNotice('',''));
  }
  function ingestionHint(message){
    notice(message,'hint',feedbackDuration);
  }
  function ingestionError(message,duration=detailDuration){
    notice(message,'error',duration);
  }
  function ingestionResult({added=0,duplicate=0},errors=[]){
    if(added+duplicate+errors.length===1){
      if(errors.length)ingestionError(errors[0].message,errors[0] instanceof IncompleteSourceError?feedbackDuration:detailDuration);
      else if(duplicate)notice('Already added.','duplicate',feedbackDuration);
      else notice('Message added.','ok',feedbackDuration);
      return;
    }
    const counts=[];
    if(added)counts.push(added+' added');
    if(duplicate)counts.push(plural(duplicate,'duplicate'));
    if(!errors.length)return notice(counts.join(' · '),added?'ok':'duplicate',feedbackDuration);
    const reasons=new Map();
    for(const error of errors)reasons.set(error.message,(reasons.get(error.message)||0)+1);
    const reason=reasons.size===1?errors[0].summary:'invalid';
    counts.push(errors.length+' '+(reason||'invalid'));
    const detail=Array.from(reasons,([message,count])=>count+' · '+message).join('\n');
    notice(counts.join(' · '),'error',0,detail);
    $('dismissImport').hidden=false;
  }
  function finish(issues){
    delivery={issues,inline:true,summary:''};
    showWarning();
  }
  function showsError(row,slot,label){
    return delivery?.issues.some(issue=>issue.slot===slot&&issue.label===label&&issue.affected.has(row));
  }
  function update(batch,ready,blockedService){
    if(failedCheck&&failedCheck!==blockedService)displayNotice('','');
    if(!delivery)return;
    pruneResolvedIssues(ready);
    const summary=updateDeliverySummary(batch);
    renderDeliveryFeedback(summary);
    clearResolvedDelivery(summary);
  }
  function pruneResolvedIssues(ready){
    // A deselected step no longer belongs to the pause, even if selected again later.
    for(const {slot,affected} of delivery.issues){
      if(!slot)continue;
      for(const row of affected){
        if(!row.reports[slot]||row.reports[slot]==='submitted')affected.delete(row);
      }
    }
    delivery.issues=delivery.issues.filter(issue=>issue.affected.size&&
      (!issue.authorizationDenied||!ready(issue.slot)));
  }
  function updateDeliverySummary(batch){
    const summary=queueSummary(batch);
    const unresolved=batch.summary.failed||batch.summary.paused;
    delivery.summary=unresolved?summary.text:'';
    return {...summary,unresolved};
  }
  function renderDeliveryFeedback(summary){
    if(!delivery.inline)return showWarning();
    if(delivery.issues.length){
      const {text,detail}=deliveryMessage(delivery);
      displayNotice(text,'error',0,detail);
    }else if(summary.unresolved)displayNotice(summary.text,summary.tone);
    else displayNotice(summary.text,summary.tone,summary.tone==='ok'?detailDuration:0);
  }
  function clearResolvedDelivery({unresolved}){
    // A refresh must not restart a successful banner or claim new arrivals were sent.
    if(!unresolved&&!delivery.issues.length)delivery=null;
  }
  return {notice,checkFailed,reset,removed,ingestionHint,ingestionResult,ingestionError,finish,showsError,update};
}
