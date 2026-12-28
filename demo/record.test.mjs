import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parseArgs} from './cli.mjs';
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
  for(const args of [['--play'],['--auto','--record'],['bogus'],['gmail','gmail'],['../gmail']]){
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

test('scenario selection and default work in each mode',()=>{
  for(const mode of [undefined,'--auto','--record']){
    const args=mode?[mode]:[];
    assert.deepEqual(parseArgs(args),{scenario:setup,mode});
    for(const scenario of [setup,gmail,outlook,yahoo,proton]){
      assert.deepEqual(parseArgs([scenario.id,...args]),{scenario,mode});
    }
  }
});

test('help works without Chrome',()=>{
  const start=fileURLToPath(new URL('start.mjs',import.meta.url));
  for(const args of [['-h'],['--help'],['gmail','--help']]){
    const result=spawnSync(process.execPath,[start,...args],{encoding:'utf8',env:{DEMO_CHROME:'/missing'}});
    assert.equal(result.status,0);
    for(const term of ['[scenario]','default: setup','gmail','setup','outlook','yahoo','proton','--auto','--record','--help','recordings/'])assert.ok(result.stdout.includes(term));
  }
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
