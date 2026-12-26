import {spamOrgMinBytes} from './limits.mjs';
import {checkHausKey,lookupHausCategory,hausAccess,hausReason,submitHaus} from './spamhaus.mjs';
import {checkOrg,orgAccess,orgReason,submitOrg} from './spamorg.mjs';
import {spamCopTab} from './spamcop.mjs';

// id identifies stored credentials. slot preserves the existing queue and DOM names.
// Only bundled integrations supply actions. Permissions and disclosures stay explicit.
export const primary={
  id:'spamhaus',slot:'haus',name:'Spamhaus',method:'api',
  dashboard:'https://submit.spamhaus.org/dashboard/',dashboardTitle:'Dashboard',
  account:'https://auth.spamhaus.org/',keyUrl:'https://auth.spamhaus.org/account',
  terms:'https://submit.spamhaus.org/terms-conditions/',
  title:'Improve spam detection',
  description:'Help identify spam campaigns and improve email filtering worldwide.',
  access:hausAccess,reason:hausReason,
  check:checkHausKey,
  preparationLabel:'Checking Spamhaus categories…',
  async prepare(key){
    const result=await lookupHausCategory(key);
    return result.category?{send:raw=>submitHaus(key,raw,result.category)}:result;
  }
};

export const complaint={
  id:'spamorg',slot:'org',name:'Spam.org',method:'api',requires:primary,
  dashboard:'https://www.spam.org/complaints?f=mine',dashboardTitle:'My Complaints',
  account:'https://spam.org/register',keyUrl:'https://www.spam.org/api',
  terms:'https://spam.org/tos',privacy:'https://www.spam.org/privacy',
  title:'File abuse complaints',
  description:'File trackable complaints about email you never subscribed to.',
  caution:'Your email may be shared with the sender and the subject made public.',
  check:checkOrg,access:orgAccess,optionalAccess:true,minimum:spamOrgMinBytes,reason:orgReason,
  prepare:key=>({send:raw=>submitOrg(key,raw)})
};

export const services=[primary,complaint,{
  id:'spamcop',slot:'cop',name:'SpamCop',method:'manual',createTab:spamCopTab,
  title:'Report unsolicited bulk email',
  description:'Help notify network administrators and contribute to SpamCop’s blocking list.',
  disclosure:'SpamCop can read the email as soon as its form is filled.',
  preparation:' copies the complete original email to SpamCop’s website for your review and submission.'
}];
export const apiServices=services.filter(service=>service.method==='api');
export const optionalServices=apiServices.filter(service=>service.requires);
export const manualServices=services.filter(service=>service.method==='manual');
export const dashboardLabel=service=>service.name+' '+service.dashboardTitle;

export function dashboards(destinations){
  return destinations.length>1?'both dashboards':destinations[0].dashboardTitle;
}
