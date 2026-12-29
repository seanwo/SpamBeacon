import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readdirSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

function sandbox(t,files){
  const root=mkdtempSync(join(tmpdir(),'demo-clean-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const source=fileURLToPath(new URL('.',import.meta.url));
  for(const dir of ['','scenarios','compositions','proton','overrides']){
    mkdirSync(join(root,dir),{recursive:true});
    for(const name of readdirSync(join(source,dir))){
      if(name.endsWith('.mjs')||name==='offer.js')copyFileSync(join(source,dir,name),join(root,dir,name));
    }
  }
  for(const file of files){
    mkdirSync(dirname(join(root,file)),{recursive:true});
    writeFileSync(join(root,file),'fixture');
  }
  function run(command,input='',status=0){
    const [script,...args]=command.split(' ');
    const result=spawnSync(process.execPath,[join(root,script+'.mjs'),...args],{input,encoding:'utf8',timeout:5000});
    assert.equal(result.status,status,result.stderr||command);
    return result.stdout;
  }
  return {root,run,remaining:()=>files.filter(file=>existsSync(join(root,file)))};
}

test('recordings require confirmation, match all scenario files and leave unrelated files alone',t=>{
  const files=['gmail-001.mov','gmail-001.json','gmail-002.mov','outlook-001.json','notes.mov','gmail-001.mov.tmp']
    .map(name=>'recordings/'+name);
  const {run,remaining}=sandbox(t,files);
  const single='start gmail --clean';
  assert.match(run(single+' --dry-run','DELETE\n'),/Would delete/);
  run(single,'no\n');
  run('start all --clean');
  assert.deepEqual(remaining(),files);
  run(single,'DELETE\n');
  assert.deepEqual(remaining(),files.slice(3));
  run('start all --clean','DELETE\n');
  assert.deepEqual(remaining(),files.slice(4));
});

test('graphics cleanup respects each group and ignores custom files',t=>{
  const files=['raw/review.png','store/01-review.png','promo/small-tile.png','video/tutorial-opening.png',
    'video/store-closing.png','video/tutorial/01-accounts.png','video/store/04-gmail.png','video/store-preview.png',
    'raw/custom.png'].map(file=>'screenshots/'+file);
  const {run,remaining}=sandbox(t,files);
  run('screenshots --clean --dry-run');
  assert.deepEqual(remaining(),files);
  for(const [group,count] of [['store',2],['promo',3],['opening',4],['closing',5],['chapters',8]]){
    run('screenshots --'+group+' --clean');
    assert.deepEqual(remaining(),files.slice(count));
  }
  run('screenshots --clean');
  assert.deepEqual(remaining(),files.slice(-1));
});

test('video cleanup preserves configuration, graphics, recordings, and custom movies',t=>{
  const files=['videos/store.mp4','videos/tutorial.mp4','videos/custom.mp4','video/store.json','recordings/gmail-001.mov','screenshots/video/store-opening.png'];
  const {run,remaining}=sandbox(t,files);
  run('video all --clean --dry-run');
  assert.deepEqual(remaining(),files);
  run('video store --clean');
  assert.deepEqual(remaining(),files.slice(1));
  run('video all --clean');
  assert.deepEqual(remaining(),files.slice(2));
});

test('invalid cleanup options and symlinked output directories fail without deletion',t=>{
  const files=['recordings/gmail-001.mov','screenshots/raw/review.png','elsewhere/store.mp4'];
  const {root,run,remaining}=sandbox(t,files);
  symlinkSync(join(root,'elsewhere'),join(root,'videos'),'dir');
  for(const command of ['start gmail --clean --take 001','start gmail --clean --record',
    'screenshots --clean --unknown','screenshots --clean --store --promo','video --clean','video all --clean']){
    run(command,'DELETE\n',1);
  }
  assert.deepEqual(remaining(),files);
});
