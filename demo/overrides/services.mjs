// Keep the real batch flow, but simulate API responses without reading the message.
import {demoKeys} from './fixtures.mjs';
import {target} from './origin.mjs';
import {apiServices,manualServices} from './registry.mjs';
export * from './registry.mjs';

function simulate(result,delay){
  return new Promise(resolve=>setTimeout(()=>resolve(result),delay));
}

for(const service of apiServices){
  service.access=undefined;
  service.optionalAccess=false;
  service.check=key=>simulate(key===demoKeys[service.id]?{ok:true}:
    {ok:false,label:'Use the fictional key from the demo launcher.'},target.firstUse?950:250);
  service.prepare=()=>({
    send:()=>simulate({outcome:'submitted',label:'Submitted'},900)
  });
}
for(const service of manualServices){
  if(target.id==='spamcop'&&service.id==='spamcop'){
    service.createTab=(await import('./spamcop/tab.mjs')).createDemoTab;
    continue;
  }
  service.createTab=(_raw,update)=>{
    const state={label:'Prepare '+service.name,phase:'idle',message:'',disabled:false};
    update(state);
    return {
      open(){update({...state,message:'Demo only. No email was shared.'})},
      dispose(){}
    };
  };
}
