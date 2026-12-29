import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parseArgs,runScenarios} from './cli.mjs';
import * as spamcop from './scenarios/spamcop.mjs';
import * as setup from './scenarios/setup.mjs';
import * as outlook from './scenarios/outlook.mjs';
import * as proton from './scenarios/proton.mjs';
import * as yahoo from './scenarios/yahoo.mjs';
import * as gmail from './scenarios/gmail.mjs';
import {nextTake,saveTake} from './record.mjs';

test('number after the highest remaining Gmail take',()=>{
  for(const [numbers,next] of [
    [[], '001'],[[1],'002'],[[1,2,3],'004'],[[1,3],'004'],[[1,2],'003'],[[999],'1000']
  ]){
    const files=numbers.map(n=>'gmail-'+String(n).padStart(3,'0')+'.mov');
    files.push('outlook-010.mov','gmail-055.mov.tmp','.take-001','gmail-unknown.mov');
    assert.equal(nextTake(files,'gmail'),'gmail-'+next+'.mov');
  }
});

test('saving a new take preserves existing files',t=>{
  const folder=mkdtempSync(join(tmpdir(),'demo-takes-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const old=join(folder,'gmail-001.mov'),source=join(folder,'capture.mov');
  writeFileSync(old,'old');
  writeFileSync(source,'new');
  const saved=saveTake(source,folder,'gmail');
  assert.equal(saved,join(folder,'gmail-002.mov'));
  assert.equal(readFileSync(old,'utf8'),'old');
  assert.equal(readFileSync(saved,'utf8'),'new');
});

test('retired and conflicting options fail before launch',()=>{
  const start=fileURLToPath(new URL('start.mjs',import.meta.url));
  for(const args of [['--play'],['--auto','--record'],['bogus'],['gmail','gmail'],['../gmail'],['all'],['all','--auto'],['gmail','all','--record']]){
    const result=spawnSync(process.execPath,[start,...args],{encoding:'utf8'});
    assert.equal(result.status,1);
    assert.match(result.stderr,/Usage/);
  }
});

test('recorder waits for readiness and finalization, then discards cancelled takes',async t=>{
  const {copyFileSync,mkdirSync,readdirSync}=await import('node:fs');
  const {EventEmitter}=await import('node:events');
  const {pathToFileURL}=await import('node:url');
  const folder=mkdtempSync(join(tmpdir(),'demo-recorder-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const module=join(folder,'record.mjs'),output=join(folder,'recordings');
  copyFileSync(new URL('./record.mjs',import.meta.url),module);
  mkdirSync(join(folder,'.build'));
  mkdirSync(output);
  writeFileSync(join(folder,'.build','recorder'),`#!/bin/sh
set -eu
echo starting > "$6"
echo ready
read -r line || true
echo finished >> "$6"
`,{mode:0o700});
  const {recordTake}=await import(pathToFileURL(module));
  const browser=Object.assign(new EventEmitter(),{pid:1});
  const frame={top:0,left:0,width:1920,height:1080};
  await recordTake(browser,frame,gmail,async()=>{
    const [temp]=readdirSync(output);
    assert.equal(readFileSync(join(output,temp,'capture.mov'),'utf8').trim(),'starting');
  });
  assert.equal(readFileSync(join(output,'gmail-001.mov'),'utf8'),'starting\nfinished\n');
  await assert.rejects(recordTake(browser,frame,gmail,async()=>{throw Error('cancelled')}),/cancelled/);
  writeFileSync(join(folder,'.build','recorder'),'#!/bin/sh\necho ready\nkill -TERM $$\n');
  await assert.rejects(recordTake(browser,frame,setup,async()=>{}),/Recorder terminated by SIGTERM/);
  writeFileSync(join(folder,'.build','recorder'),'#!/bin/sh\nexit 7\n');
  await assert.rejects(recordTake(browser,frame,setup,async()=>{}),/Recorder exited with code 7/);
  assert.deepEqual(readdirSync(output),['gmail-001.mov']);
});

test('recordings are numbered independently per scenario',()=>{
  const files=['gmail-005.mov','outlook-010.mov','yahoo-001.mov'];
  assert.equal(nextTake(files,'gmail'),'gmail-006.mov');
  assert.equal(nextTake(files,'outlook'),'outlook-011.mov');
  assert.equal(nextTake(files,'yahoo'),'yahoo-002.mov');
  assert.equal(nextTake(files,'setup'),'setup-001.mov');
  assert.equal(nextTake(files,'proton'),'proton-001.mov');
});

test('each mode requires an explicit scenario',()=>{
  for(const mode of [undefined,'--auto','--record']){
    const args=mode?[mode]:[];
    assert.throws(()=>parseArgs(args),/Specify a scenario/);
    for(const scenario of [setup,gmail,outlook,yahoo,proton,spamcop]){
      assert.deepEqual(parseArgs([scenario.id,...args]),{scenario,mode});
    }
  }
});

test('all --record finishes each scenario before starting the next',async()=>{
  const completed=[];
  let active=false;
  await runScenarios(parseArgs(['all','--record']),async scenario=>{
    assert.equal(active,false);
    active=true;
    await Promise.resolve();
    completed.push(scenario.id);
    active=false;
  });
  assert.deepEqual(completed,['setup','gmail','outlook','yahoo','proton','spamcop']);
});

test('a stopped batch skips later scenarios and individual retakes stay separate',async()=>{
  const attempted=[];
  async function record(scenario){
    attempted.push(scenario.id);
    if(scenario===gmail)throw Error('cancelled');
  }
  await assert.rejects(runScenarios(parseArgs(['--record','all']),record),/cancelled/);
  assert.deepEqual(attempted,['setup','gmail']);
  await runScenarios(parseArgs(['outlook','--record']),record);
  assert.deepEqual(attempted,['setup','gmail','outlook']);
});

test('help works without Chrome',()=>{
  const start=fileURLToPath(new URL('start.mjs',import.meta.url));
  for(const args of [['-h'],['--help'],['gmail','--help']]){
    const result=spawnSync(process.execPath,[start,...args],{encoding:'utf8',env:{DEMO_CHROME:'/missing'}});
    assert.equal(result.status,0);
    assert.doesNotMatch(result.stdout,/default: setup/);
    for(const term of ['<scenario>','setup --record','gmail','setup','outlook','yahoo','proton','spamcop','--auto','--record','all --record','--help','recordings/'])assert.ok(result.stdout.includes(term));
  }
});

test('recordings and screenshots share a fixed version while previews use the project version',async()=>{
  const {prepareDemo}=await import('./prepare.mjs');
  const project=JSON.parse(readFileSync(new URL('../extension/manifest.json',import.meta.url),'utf8'));
  const scenarios=[setup,gmail,outlook,yahoo,proton,spamcop,{id:'review',background:'setup'}];
  for(const scenario of scenarios){
    const demo=await prepareDemo(scenario,{marketing:true});
    try{
      const manifest=JSON.parse(readFileSync(join(demo.extension,'manifest.json'),'utf8'));
      assert.equal(manifest.version,'1.0.0',scenario.id);
    }finally{demo.close()}
  }
  const preview=await prepareDemo(setup);
  try{
    assert.equal(JSON.parse(readFileSync(join(preview.extension,'manifest.json'),'utf8')).version,project.version);
  }finally{preview.close()}
});

test('Proton saves only the fictional export for this run and has no capture URL',async t=>{
  const {prepareDemo}=await import('./prepare.mjs');
  const {existsSync}=await import('node:fs');
  const demo=await prepareDemo(proton);
  t.after(demo.close);
  const file=join(demo.extension,'email.eml');
  assert.equal(demo.originalURL,null);
  const url=new URL('/save',demo.url);
  const save=origin=>fetch(url,{method:'POST',headers:{origin},body:'ignored'});
  assert.equal((await save('https://other.invalid')).status,404);
  assert.equal(existsSync(file),false);
  assert.equal((await save(url.origin)).status,204);
  assert.equal(readFileSync(file,'utf8'),proton.exportMessage);
  assert.equal((await fetch(new URL('/email.eml',demo.url))).status,404);
});

test('demo worker opens the popup centered on the clicked browser in a single call',async t=>{
  const {runInNewContext}=await import('node:vm');
  const {prepareDemo}=await import('./prepare.mjs');
  const demo=await prepareDemo(setup);
  t.after(demo.close);
  const calls=[];
  let click;
  const chrome={
    action:{onClicked:{addListener:handler=>{click=handler}}},
    runtime:{getURL:path=>path,getContexts:async()=>[]},
    windows:{
      get:async id=>{
        assert.equal(id,7);
        return {left:-1920,top:80,width:1920,height:1080};
      },
      create:options=>calls.push({...options})
    }
  };
  const context={chrome,importScripts:load};
  function load(name){
    runInNewContext(readFileSync(join(demo.extension,name),'utf8'),context);
  }
  load('worker.js');
  click({windowId:7,id:23});
  await runInNewContext('pending',context);
  assert.deepEqual(calls,[{url:'report.html#23',type:'popup',width:520,height:775,
    focused:true,left:-1220,top:233}]);
});

test('SpamCop uses its own offline pages without replacing the production module',async t=>{
  const {prepareDemo}=await import('./prepare.mjs');
  const demo=await prepareDemo(spamcop);
  t.after(demo.close);
  const read=name=>readFileSync(join(demo.extension,name),'utf8');
  assert.equal(read('spamcop.mjs'),readFileSync(new URL('../extension/spamcop.mjs',import.meta.url),'utf8'));
  assert.match(read('spamcop/spamcop.html'),/Send Spam Report\(s\) Now/);
  const manifest=JSON.parse(read('manifest.json'));
  assert.equal(manifest.host_permissions,undefined);
  assert.equal(manifest.optional_host_permissions,undefined);
  assert.match(manifest.content_security_policy.extension_pages,/connect-src 'none'/);
  assert.match(manifest.content_security_policy.extension_pages,/form-action 'none'/);
});
