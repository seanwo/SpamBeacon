import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import {createRow,findDuplicate,plan,submitButton,queueSummary} from '../extension/queue.mjs';
import {original} from './helpers/messages.mjs';

test('repeat comparisons reuse normalized originals only while their rows are queued',t=>{
  const example=original('Cache').replaceAll('\r\n','\n');
  const row=createRow(example,'file');
  const variant=example.replaceAll('\n','\r\n');
  const replace=String.prototype.replace;
  let normalizations=0;
  t.mock.method(String.prototype,'replace',function(...args){
    if(this===example)normalizations++;
    return replace.apply(this,args);
  });
  assert.equal(findDuplicate([row],variant,'paste'),row);
  const first=normalizations;
  assert.ok(first>0);
  assert.equal(findDuplicate([row],variant,'paste'),row);
  assert.equal(normalizations,first);
  assert.equal(findDuplicate([],variant,'paste'),undefined);
});

test('eight messages count once each and only outstanding destinations enter the snapshot',()=>{
 const rows=[
  ...Array.from({length:3},()=>({haus:'submitted',org:'submitted'})),
  ...Array.from({length:2},()=>({haus:'submitted',org:'failed'})),
  {haus:'pending',org:'pending'},{haus:'pending'},{haus:'pending'}
 ].map(reports=>({reports}));
 const batch=plan(rows,{org:{ready:true}});
 assert.deepEqual(batch.counts,{submitted:3,failed:2,pending:3});
 assert.deepEqual(batch.calls.haus,{fresh:3,retry:0,waiting:0,paused:0});
 assert.deepEqual(batch.calls.org,{fresh:1,retry:2,waiting:1,paused:0});
 assert.deepEqual(batch.work.map(item=>item.steps.map(service=>service.slot)),
  [['org'],['org'],['haus','org'],['haus'],['haus']]);
 assert.equal(submitButton(batch,true,false).label,'Submit Reports');
 rows.push({reports:{haus:'pending'}});
 assert.equal(batch.work.length,5);
 assert.equal(plan(rows,{org:{ready:true}}).work.length,6);
});

test('the queue summary counts paused pending and failed second steps only once',()=>{
 const rows=[
  {haus:'submitted',org:'submitted'},{haus:'submitted'},
  {haus:'failed',org:'pending'},{haus:'pending'},
  {haus:'submitted',org:'failed'},{haus:'submitted',org:'pending'}
 ].map(reports=>({reports}));
 assert.deepEqual(queueSummary(plan(rows,{org:{ready:false}})),{text:'2 submitted · 1 failed · 2 paused · 1 pending',tone:'error'});
 assert.deepEqual(queueSummary(plan(rows,{org:{ready:true}})),{text:'2 submitted · 2 failed · 2 pending',tone:'error'});
});
