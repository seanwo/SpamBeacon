import {spamOrgMinBytes} from './limits.mjs';
import {validateSource,requestTimeout,validToken} from './core.mjs';

const endpoint = 'https://api.spam.org/v1/report';
export const orgAccess = {origins:['https://api.spam.org/*']};
export const orgReason = 'Not Subscribed';
const emptyBody = 'Empty request body. Post the raw message with Content-Type: message/rfc822.';

async function post(key, body){
  const headers = {'Content-Type':'message/rfc822',Authorization:'Bearer '+key};
  if(body)headers['X-Report-Reason'] = orgReason;
  const response = await fetch(endpoint,{
    method:'POST',headers,body,credentials:'omit',redirect:'error',cache:'no-store',
    referrerPolicy:'no-referrer',signal:AbortSignal.timeout(requestTimeout)
  });
  return {status:response.status,data:await response.json().catch(()=>null)};
}

function accessError(status){
  const detail='HTTP '+status;
  if(status===401)return {authorizationDenied:true,label:'Invalid key. Review Settings.',detail};
  if(status===403)return {authorizationDenied:true,label:'Account inactive or access denied.',detail};
  if(status===429)return {label:'Rate limited. Retry later.',detail};
}

// The public ping is anonymous. Only the specific observed empty-body rejection
// suggests the key passed authentication. Never submit a sample to check access.
export async function checkOrg(key){
  if(!validToken(key))return {label:'Enter a Spam.org key.'};
  try{
    const {status,data}=await post(key,'');
    if(status===400 && data?.success===false && data.message===emptyBody)
      return {ok:true,label:'Spam.org API key appears valid. No email sent.'};
    return accessError(status)||{label:'Couldn’t verify key.',detail:'HTTP '+status};
  }catch{return {connectionFailed:true,label:'Check connection and access.'}}
}

export async function submitOrg(key,raw){
  if(!validToken(key))return {outcome:'paused',label:'Check your Spam.org API key.'};
  if(validateSource(raw).bytes<spamOrgMinBytes)return {outcome:'rejected',label:'Spam.org requires at least '+spamOrgMinBytes+' bytes.'};
  let detail;
  try{
    const {status,data}=await post(key,raw);
    detail='HTTP '+status;
    const result=data?.results;
    if(status===200 && data?.success===true && typeof result?.hash==='string' && result.hash.trim()){
      if(result.duplicate===true)return {outcome:'submitted',label:'Already reported'};
      if(result.duplicate===false && typeof result.report_id==='string' && result.report_id.trim())
        return {outcome:'submitted',label:'Submitted'};
    }
    const error=accessError(status);
    if(error)return {outcome:'paused',...error};
    if(status===400 || status===413)return {outcome:'rejected',label:'Message rejected. Check the original.',detail};
  }catch{
    // Do not display raw server responses, exceptions or credentials.
  }
  return {outcome:'uncertain',detail,label:'Uncertain. Check My Complaints first.'};
}
