// Model the single-key reads and removals used by the extension. Snapshot
// writes at the call site, then commit on an asynchronous boundary.
function storageArea(values){
 return {
  async set(items){
   const copy=structuredClone(items);
   await Promise.resolve();
   Object.assign(values,copy);
  },
  async get(id){
   await Promise.resolve();
   return Object.hasOwn(values,id)?{[id]:structuredClone(values[id])}:{};
  },
  async remove(id){
   await Promise.resolve();
   delete values[id];
  }
 };
}

// Model only the supported credential schema. Reject other database versions,
// stores and keys instead of silently routing them to an existing credential.
export function setupStorage(){
 const session={},local={},records=new Map();
 const state={session,local,records,failWrite:false,failDelete:false,abortNextWrite:false,
  get record(){return records.get('spamhaus')},
  get orgRecord(){return records.get('spamorg')}
 };
 global.chrome={runtime:{onMessage:{addListener(){}}},storage:{
  session:storageArea(session),local:storageArea(local)
 }};
 let created=false;
 global.indexedDB={open(name,version){
  if(name!=='spambeacon-settings'||version!==1)throw Error('Unexpected database or version');
  const db={
   close(){},
   createObjectStore(store){
    if(created||store!=='credentials')throw Error('Unexpected store');
    created=true;
   },
   transaction(store,mode){
    if(!created||store!=='credentials')throw Error('No store');
    // A request can succeed before its transaction aborts. Publish only on commit.
    const staged=new Map();
    function check(key,write=false){
     if(key!=='spamhaus'&&key!=='spamorg')throw Error('Unknown credential');
     if(write&&mode!=='readwrite')throw Error('Read-only transaction');
    }
    const tx={objectStore(id){
     if(id!==store)throw Error('Store outside transaction');
     return {
      get(key){
       check(key);
       return {result:structuredClone(staged.has(key)?staged.get(key):records.get(key))};
      },
      put(value,key){
       check(key,true);
       if(state.failWrite)throw Error('Write failed');
       staged.set(key,structuredClone(value));
       return {};
      },
      delete(key){
       check(key,true);
       if(state.failDelete)throw Error('Delete failed');
       staged.set(key,undefined);
       return {};
      }
     };
    }};
    queueMicrotask(()=>{
     if(state.abortRead&&mode==='readonly'){
      tx.error=Error('Read transaction aborted');
      tx.onabort();
     }else if(staged.size&&state.abortNextWrite){
      state.abortNextWrite=false;
      tx.error=Error('Write transaction aborted');
      tx.onabort();
     }else{
      for(const [key,value] of staged){
       if(value===undefined)records.delete(key);
       else records.set(key,value);
      }
      tx.oncomplete?.();
     }
    });
    return tx;
   }
  };
  const req={result:db};
  queueMicrotask(()=>{
   if(state.blocked)return req.onblocked();
   if(state.openError){
    req.error=state.openError;
    return req.onerror();
   }
   if(!created)req.onupgradeneeded();
   req.onsuccess();
  });
  return req;
 }};
 return state;
}
