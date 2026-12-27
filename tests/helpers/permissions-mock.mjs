import {browserEvent} from './browser-mock.mjs';

export function installPermissions(ctx,manifest){
  const grants=ctx.state.grants??=new Set();
  const onAdded=browserEvent(),onRemoved=browserEvent();
  ctx.permissions=[];
  ctx.onAdded=(change={})=>onAdded.emit(change);
  ctx.onRemoved=(change={})=>onRemoved.emit(change);
  chrome.permissions={
    onAdded,onRemoved,
    getAll:async()=>({origins:[...grants]}),
    remove:async access=>{
      for(const origin of access.origins)grants.delete(origin);
      return true;
    },
    request:async access=>{
      ctx.permissions.push(access);
      if(access.origins.includes(ctx.deniedOrigin))return false;
      for(const origin of access.origins)grants.add(origin);
      return true;
    },
    contains:async access=>access.origins.every(origin=>origin!==ctx.deniedOrigin&&
      (manifest.host_permissions.includes(origin)||grants.has(origin)))
  };
}
