// IndexedDB supports structured cloning of non-extractable Web Crypto keys.
// Both parts live in this extension's profile. This is not an OS keychain.
function record(service, action, value){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('spambeacon-settings',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('credentials');
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(Error('Database unavailable'));
  request.onsuccess=()=>{
   const db=request.result;
   try{
    const tx=db.transaction('credentials',action==='read'?'readonly':'readwrite');
    tx.onabort=()=>reject(tx.error);
    const store=tx.objectStore('credentials');
    const requestOperation=action==='read'?store.get(service):
      action==='write'?store.put(value,service):store.delete(service);
    tx.oncomplete=()=>resolve(requestOperation.result);
   }catch(e){reject(e)}
   finally{db.close()}
  };
 });
}

// Preserve the original Spamhaus keys across upgrades. Never fall back to another service.
function sessionId(service){
 if(service==='spamhaus')return 'apiKey';
 if(service==='spamorg')return 'spamorgApiKey';
 throw Error('Unknown service');
}

export class IncompleteKeyMove extends Error {
 name='IncompleteKeyMove';
}

async function stored(service){
 const id=sessionId(service);
 const [session,saved]=await Promise.all([chrome.storage.session.get(id),record(service,'read')]);
 const entry=session[id];
 if(saved?.pending)throw new IncompleteKeyMove();
 if(entry&&saved){
  // Quarantine conflicting copies left by older versions before session expiry.
  await record(service,'write',{...saved,pending:true});
  throw new IncompleteKeyMove();
 }
 return {id,entry,saved};
}

// Keep the rejection with its credential. Existing session strings remain valid.
function sessionValue(apiKey,denied){
 return denied?{apiKey,denied:true}:apiKey;
}

export async function setKeyDenied(service,denied){
 const {id,entry,saved}=await stored(service);
 if(saved){
  await record(service,'write',{...saved,denied});
 }else if(entry){
  await chrome.storage.session.set({[id]:sessionValue(entry.apiKey??entry,denied)});
 }else throw Error('Missing key');
}

export async function readKey(service='spamhaus'){
 const {entry,saved}=await stored(service);
 const status=(entry??saved)?.denied===true?{denied:true}:{};
 if(entry)return {apiKey:entry.apiKey??entry,remember:false,...status};
 if(!saved)return {remember:false};
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:saved.iv},saved.key,saved.data);
 return {apiKey:new TextDecoder().decode(plain),remember:true,...status};
}

async function encryptCredential(apiKey,denied){
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(apiKey));
 const encrypted={key,iv,data};
 if(denied)encrypted.denied=true;
 return encrypted;
}

async function restoreCredential(service,{id,entry,saved},sessionChanged){
 try{
  if(sessionChanged){
   if(entry)await chrome.storage.session.set({[id]:entry});
   else await chrome.storage.session.remove(id);
  }
  if(saved)await record(service,'write',saved);
  else await record(service,'delete');
 }catch{throw new IncompleteKeyMove('Could not restore key storage')}
}

async function moveCredential(service,previous,{entry,saved}){
 const {id}=previous;
 const session=chrome.storage.session;
 // Mark the encrypted copy before crossing stores. An interrupted move
 // stays blocked even if the browser drops the session before the next read.
 await record(service,'write',{...(saved||previous.saved),pending:true});
 let sessionChanged=false;
 try{
  if(saved)await session.remove(id);
  else await session.set({[id]:entry});
  sessionChanged=true;
  if(saved)await record(service,'write',saved);
  else await record(service,'delete');
 }catch(error){
  await restoreCredential(service,previous,sessionChanged);
  throw error;
 }
}

export async function saveKey(apiKey,remember,service='spamhaus',denied=false){
 if(!apiKey)throw Error('Missing key');
 const previous=await stored(service);
 if(remember){
  const saved=await encryptCredential(apiKey,denied);
  if(!previous.entry)return record(service,'write',saved);
  return moveCredential(service,previous,{saved});
 }
 const entry=sessionValue(apiKey,denied);
 if(!previous.saved)return chrome.storage.session.set({[previous.id]:entry});
 return moveCredential(service,previous,{entry});
}

export async function forgetKey(service='spamhaus'){
 const id=sessionId(service);
 const results=await Promise.allSettled([chrome.storage.session.remove(id),record(service,'delete')]);
 if(results.some(r=>r.status==='rejected'))throw Error('Could not clear all key storage');
}
