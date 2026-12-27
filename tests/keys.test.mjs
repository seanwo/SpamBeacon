import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import {readKey,saveKey,forgetKey} from '../extension/keys.mjs';
import {setupStorage} from './helpers/storage-mock.mjs';

test('remembered keys use distinct records in the SpamBeacon v1 credentials store',async()=>{
 const state=setupStorage();
 await saveKey('saved-for-tests',true);
 await saveKey('secondary',true,'spamorg');
 assert.deepEqual([...state.records.keys()].sort(),['spamhaus','spamorg']);
 for(const service of ['spamhaus','spamorg']){
  assert.equal((await readKey(service)).apiKey,service==='spamhaus'?'saved-for-tests':'secondary');
 }
});
test('blocked opens, failed opens and aborted reads never bypass the credential conflict check',async()=>{
 const state=setupStorage();
 await saveKey('session-only',false);
 for(const [flag,error,expected] of [
  ['blocked',true,/Database unavailable/],
  ['openError',Error('Open failed'),/Open failed/],
  ['abortRead',true,/Read transaction aborted/]
 ]){
  state[flag]=error;
  await assert.rejects(readKey(),expected);
  await assert.rejects(saveKey('replacement',true),expected);
  assert.deepEqual(state.session,{apiKey:'session-only'});
  assert.equal(state.records.size,0);
  delete state[flag];
  assert.deepEqual(await readKey(),{apiKey:'session-only',remember:false});
 }
});

test('aborted device writes and deletes preserve the committed credential',async()=>{
 const state=setupStorage();
 await saveKey('previous',true);
 const committed=state.record;
 state.abortNextWrite=true;
 await assert.rejects(saveKey('replacement',true),/Write transaction aborted/);
 assert.equal(state.record,committed);
 state.abortNextWrite=true;
 await assert.rejects(forgetKey(),/Could not clear all key storage/);
 assert.equal(state.record,committed);
 assert.deepEqual(await readKey(),{apiKey:'previous',remember:true});
 await forgetKey();
 assert.equal(state.record,undefined);
});

test('aborted final transaction rolls back a storage move in either direction',async()=>{
 for(const remember of [true,false]){
  const state=setupStorage();
  await saveKey('previous',!remember);
  await saveKey('independent',true,'spamorg');
  const session=chrome.storage.session;
  const action=remember?'remove':'set';
  const change=session[action];
  session[action]=async value=>{
   await change(value);
   state.abortNextWrite=true;
  };
  await assert.rejects(saveKey('replacement',remember),/Write transaction aborted/);
  assert.deepEqual(await readKey(),{apiKey:'previous',remember:!remember});
  assert.deepEqual(await readKey('spamorg'),{apiKey:'independent',remember:true});
  assert.deepEqual(state.session,remember?{apiKey:'previous'}:{});
  assert.equal(!!state.record,!remember);
 }
});

test('session default leaves no persistent credential',async()=>{
 const state=setupStorage();
 await saveKey('session-only',false);
 assert.equal(state.record,undefined);
 assert.deepEqual(await readKey(),{apiKey:'session-only',remember:false});
 delete state.session.apiKey;
 assert.deepEqual(await readKey(),{remember:false});
});
test('moving to device and back preserves the key across reload and clears the previous store',async()=>{
 const state=setupStorage();
 await saveKey('first',false);
 await saveKey('saved-for-tests',true);
 assert.deepEqual(state.session,{});
 assert.equal(state.record.key.extractable,false);
 assert.deepEqual(Object.keys(state.record).sort(),['data','iv','key']);
 const reopened=await import('../extension/keys.mjs?after-reload');
 assert.deepEqual(await reopened.readKey(),{apiKey:'saved-for-tests',remember:true});
 await saveKey('new',true);
 assert.equal((await readKey()).apiKey,'new');
 await saveKey('temporary',false);
 assert.equal(state.record,undefined);
 assert.equal((await readKey()).apiKey,'temporary');
});
test('Forget removes both stores and reports failed deletion',async()=>{
 const state=setupStorage();
 await saveKey('saved',true);
 state.session.apiKey='temporary';
 state.failDelete=true;
 await assert.rejects(forgetKey());
 assert.deepEqual(state.session,{});
 state.failDelete=false;
 await forgetKey();
 assert.deepEqual(await readKey(),{remember:false});
});
test('failed save never silently persists an unencrypted token',async()=>{
 const state=setupStorage();
 state.failWrite=true;
 await assert.rejects(saveKey('private',true));
 assert.equal(state.record,undefined);
 assert.deepEqual(state.session,{});
});

test('the two services retain separate session and encrypted keys across upgrades',async()=>{
 const state=setupStorage();
 state.session.apiKey='existing';
 await saveKey('secondary',false,'spamorg');
 assert.equal((await readKey()).apiKey,'existing');
 assert.equal((await readKey('spamorg')).apiKey,'secondary');
 await saveKey('saved-primary',true);
 await saveKey('saved-secondary',true,'spamorg');
 assert.deepEqual(state.session,{});
 assert.equal(state.orgRecord.key.extractable,false);
 assert.notEqual(state.record.key,state.orgRecord.key);
 assert.equal((await readKey('spamorg')).apiKey,'saved-secondary');
 await forgetKey('spamorg');
 assert.equal((await readKey()).apiKey,'saved-primary');
 assert.equal((await readKey('spamorg')).apiKey,undefined);
 await assert.rejects(readKey('unknown'));
});

test('failed storage moves preserve the original key and remove the attempted copy',async()=>{
 const state=setupStorage();
 await saveKey('old',false);
 state.failWrite=true;
 await assert.rejects(saveKey('new',true));
 assert.deepEqual(await readKey(),{apiKey:'old',remember:false});
 state.failWrite=false;
 const session=chrome.storage.session,remove=session.remove,set=session.set;
 session.remove=async()=>{throw Error('session cleanup failed')};
 await assert.rejects(saveKey('new',true));
 assert.equal(state.record,undefined);
 assert.equal(state.session.apiKey,'old');
 session.remove=remove;
 await saveKey('old',true);
 session.set=async()=>{throw Error('session write failed')};
 await assert.rejects(saveKey('new',false));
 assert.deepEqual(await readKey(),{apiKey:'old',remember:true});
 session.set=set;
 state.failDelete=true;
 await assert.rejects(saveKey('new',false));
 assert.deepEqual(state.session,{});
 assert.deepEqual(await readKey(),{apiKey:'old',remember:true});
});

test('a conflict stays blocked after session expiry and is isolated to the affected service',async()=>{
 const state=setupStorage();
 await saveKey('primary',false);
 await saveKey('secondary',true,'spamorg');
 state.session.spamorgApiKey='conflicting';
 await assert.rejects(readKey('spamorg'),{name:'IncompleteKeyMove'});
 delete state.session.spamorgApiKey;
 await assert.rejects(readKey('spamorg'),{name:'IncompleteKeyMove'});
 assert.equal((await readKey()).apiKey,'primary');
 await forgetKey('spamorg');
 assert.deepEqual(await readKey('spamorg'),{remember:false});
});

test('a failed move back to session cannot silently reactivate a remembered key',async()=>{
 const state=setupStorage();
 await saveKey('saved',true);
 state.failDelete=true;
 chrome.storage.session.remove=async()=>{throw Error('rollback failed')};
 await assert.rejects(saveKey('saved',false));
 delete state.session.apiKey;
 await assert.rejects(readKey(),{name:'IncompleteKeyMove'});
});

test('failed final device write restores the previous session key',async()=>{
 const state=setupStorage();
 await saveKey('previous',false);
 const session=chrome.storage.session;
 const remove=session.remove;
 session.remove=async id=>{
  await remove(id);
  state.failWrite=true;
 };
 await assert.rejects(saveKey('replacement',true));
 assert.equal(state.record,undefined);
 assert.deepEqual(await readKey(),{apiKey:'previous',remember:false});
});
