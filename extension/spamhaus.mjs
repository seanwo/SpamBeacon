import {validateSource,requestTimeout} from './core.mjs';

const supportedCategories=['spam','source-of-spam'];
const api='https://submit.spamhaus.org/portal/api/v1/';
export const hausAccess={origins:[new URL(api).origin+'/*']};
export const hausReason='I received this unsolicited email and suspect it is spam.';

function requestOptions(key){
  return {credentials:'omit',redirect:'error',cache:'no-store',
    headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(requestTimeout)};
}
// Only an absent API status may inherit HTTP success. Never coerce a receipt.
function responseCode(response,data){
  if(!response.ok||data?.status===undefined)return response.status;
  return Number.isInteger(data.status)?data.status:undefined;
}

function diagnostic(status,code){
  return 'HTTP '+status+(Number.isInteger(code)&&code!==status?' / API '+code:'');
}

async function getHaus(path,operation,key){
  if(!key)return {label:'Enter your API key first.'};
  let response,data;
  try{
    response=await fetch(api+path,requestOptions(key));
    data=await response.json().catch(()=>null);
  }catch{return {connectionFailed:true,label:'Check connection and access.'}}
  const code=responseCode(response,data);
  const detail=operation+' · '+diagnostic(response.status,code);
  const denied=code===401||code===403||((code===400||code===422)&&credentialRejected(diagnosticText(data)));
  if(denied)
    return {authorizationDenied:true,label:'Access denied. Check key.',detail};
  if(code===429)return {label:'Rate limited. Retry later.',detail};
  if(response.status!==200||code!==200)return {label:operation+' failed.',detail};
  return {data};
}

// A category response alone cannot verify the key.
export async function checkHausKey(key){
  const result=await getHaus('submissions/count','Key check',key);
  if(result.label)return result;
  const {total,matched}=result.data??{};
  if(!Number.isSafeInteger(total)||!Number.isSafeInteger(matched)||matched<0||matched>total){
    return {label:'Couldn’t verify key.'};
  }
  return {ok:true};
}

// Resolve the two Spamhaus examples against the server's current list.
// Never try a second category by automatically resending a message.
export async function lookupHausCategory(key){
  const result=await getHaus('lookup/threats-types','Lookup',key);
  if(result.label)return result;
  const {data}=result;
  if(!Array.isArray(data))return {label:'Invalid category response.'};
  for(const scope of ['email','*']){
    for(const category of supportedCategories){
      if(data.some(threat=>threat?.type===scope&&threat.code===category)){
        return {category};
      }
    }
  }
  return {label:'No spam category. Use portal.'};
}

// Avoid exposing arbitrary response text. It could echo the submitted message.
function diagnosticText(data){
  const fields=[data?.message,data?.detail,data?.error?.message,data?.error,
    ...(Array.isArray(data?.detail)?data.detail.flatMap(detail=>[detail?.msg,...(Array.isArray(detail?.loc)?detail.loc:[])]):[]),
    ...Object.keys(data?.errors||{})];
  return fields.filter(value=>typeof value==='string').join(' ').toLowerCase();
}

function credentialRejected(text){
  return /unauth|not authorized|invalid (?:api[ _-]?)?(?:key|token)|(?:api[ _-]?key|token) (?:is |has )?(?:invalid|expired|revoked|rejected|not valid|not found)/.test(text);
}

function rejection(data, status, code, category){
  const text=diagnosticText(data);
  const detail=diagnostic(status,code)+' · '+category;
  if(credentialRejected(text))return {outcome:'paused',authorizationDenied:true,label:'The API key was rejected.',detail};
  // Message-specific errors need not pause unrelated reports.
  const sourceError=label=>({label,detail,outcome:'rejected'});
  let label='Rejected. Check the Spamhaus portal.';
  if(/threat[ _-]?type|category/.test(text))label='Category rejected. Check the portal.';
  else if(/too old|older than|expired (email|message)/.test(text))return sourceError('Too old. Choose a newer message.');
  else if(/reason/.test(text))label='Reason rejected. Use the portal.';
  else if(/too large|too long|size limit/.test(text))return sourceError('Size rejected. Keep the original intact.');
  else if(/parse email|source|header|mime|mail content|raw email|message body/.test(text))
    return sourceError('Source rejected. Use the complete original .eml file.');
  else if(/json|encoding|utf-?8/.test(text))return sourceError('Encoding rejected. Check the original .eml file.');
  else return {label,detail:detail+' · Unknown field',outcome:'paused'};
  return {label,detail,outcome:'paused'};
}

export async function submitHaus(key,raw,category){
  if(!supportedCategories.includes(category))throw Error('Check the email category before sending.');
  validateSource(raw);
  const payload={threat_type:category,reason:hausReason,source:{object:raw}};
  let response,data;
  try{
    const request=requestOptions(key);
    request.headers['Content-Type']='application/json';
    response=await fetch(api+'submissions/add/email',{...request,method:'POST',body:JSON.stringify(payload)});
    const body=await response.text();
    try{data=JSON.parse(body)}catch{data={message:body.slice(0,500)}}
  }catch{return {outcome:'uncertain',label:'Uncertain. Check Dashboard first.'}}
  return submissionResult(response,data,category);
}

function submissionResult(response,data,category){
  const code=responseCode(response,data);
  if(code===208)return {outcome:'submitted',label:'Already reported'};
  if(code===200 && response.ok && typeof data?.id==='string' && data.id.trim())return {outcome:'submitted',label:'Submitted'};
  if(code===400||code===422)return rejection(data,response.status,code,category);
  const detail=diagnostic(response.status,code);
  if(code===413)return {outcome:'rejected',detail,label:'Too large for Spamhaus.'};
  if(code===401||code===403)return {outcome:'paused',authorizationDenied:true,detail,label:'Access denied by Spamhaus.'};
  if(code===429)return {outcome:'paused',label:'Rate limited. Retry later.',detail};
  return {outcome:'uncertain',label:'Unconfirmed. Check Dashboard first.',detail};
}
