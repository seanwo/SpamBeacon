// Keep production extraction, but allow only this run's fictional original.
import {webmailProviders as providers} from './readers.mjs';
import {target} from './origin.mjs';
export {visibleSource} from './readers.mjs';

export const webmailProviders=target.firstUse||target.id==='readme'?providers:providers.map(({id,name})=>({id,name,origins:[]}));

export function webmailTarget(url){
  const {originalURL,id,pathPattern}=target;
  if(!originalURL||url!==originalURL)return;
  return {id,origin:new URL(originalURL).origin,pathPattern};
}
