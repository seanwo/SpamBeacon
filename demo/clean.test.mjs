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
  for(const dir of ['','scenarios','compositions','proton','overrides','video']){
    mkdirSync(join(root,dir),{recursive:true});
    for(const name of readdirSync(join(source,dir))){
      if(name.endsWith('.mjs')||name==='offer.js')copyFileSync(join(source,dir,name),join(root,dir,name));
    }
  }
  for(const file of files){
    mkdirSync(dirname(join(root,file)),{recursive:true});
    writeFileSync(join(root,file),'fixture');
  }
  function run(command,status=0){
    const [script,...args]=command.split(' ');
    const result=spawnSync(process.execPath,[join(root,script+'.mjs'),...args],{input:'',encoding:'utf8',timeout:5000});
    assert.equal(result.status,status,result.stderr||command);
    return result.stdout;
  }
  return {root,run,remaining:()=>files.filter(file=>existsSync(join(root,file)))};
}

test('recordings clean immediately, match all scenario files and leave unrelated files alone',t=>{
  const files=['gmail-001.mov','gmail-001.json','gmail-002.mov','outlook-001.json','notes.mov','gmail-001.mov.tmp']
    .map(name=>'recordings/'+name);
  const {run,remaining}=sandbox(t,files);
  const single='recordings gmail --clean';
  assert.match(run(single+' --dry-run'),/Would delete/);
  assert.deepEqual(remaining(),files);
  run(single);
  assert.deepEqual(remaining(),files.slice(3));
  run('recordings all --clean');
  assert.deepEqual(remaining(),files.slice(4));
});

test('graphics cleanup respects each group and ignores custom files',t=>{
  const files=['store/marquee-tile.png','store/01-review.png','store/small-tile.png','video/tutorial-opening.png',
    'video/store-closing.png','video/tutorial/01-accounts.png','video/store/04-gmail.png','video/store-preview.png',
    'store/custom.png'].map(file=>'screenshots/'+file);
  const {run,remaining}=sandbox(t,files);
  assert.equal(run('screenshots all --clean --dry-run'),run('screenshots --clean --dry-run'));
  assert.deepEqual(remaining(),files);
  for(const [group,count] of [['store',3],['video',8]]){
    run('screenshots --'+group+' --clean');
    assert.deepEqual(remaining(),files.slice(count));
  }
  run('screenshots all --clean');
  assert.deepEqual(remaining(),files.slice(-1));
});

test('video cleanup preserves configuration, graphics, recordings, and custom movies',t=>{
  const files=['videos/store.mp4','videos/store-thumbnail.png','videos/tutorial.mp4','videos/tutorial-thumbnail.png',
    'videos/youtube-thumbnail.png','videos/custom.mp4','video/store.json','recordings/gmail-001.mov','screenshots/video/store-opening.png'];
  const {run,remaining}=sandbox(t,files);
  run('video all --clean --dry-run');
  assert.deepEqual(remaining(),files);
  run('video store --clean');
  assert.deepEqual(remaining(),files.slice(2));
  run('video all --clean');
  assert.deepEqual(remaining(),files.slice(5));
});

test('invalid cleanup options and symlinked output directories fail without deletion',t=>{
  const files=['recordings/gmail-001.mov','screenshots/store/01-review.png','elsewhere/store.mp4'];
  const {root,run,remaining}=sandbox(t,files);
  symlinkSync(join(root,'elsewhere'),join(root,'videos'),'dir');
  for(const command of ['recordings gmail --clean --take 001','recordings gmail --clean --record',
    'screenshots all --store --clean','screenshots --clean --unknown','screenshots --clean --store --video','screenshots --promo','screenshots --opening','video all --clean --rebuild','video --clean','video all --clean']){
    run(command,1);
  }
  assert.deepEqual(remaining(),files);
});

test('screenshots all runs each generator once and keeps the store default',t=>{
  const {root,run}=sandbox(t,[]);
  writeFileSync(join(root,'graphics.mjs'),`
    export const groups=new Map([['--store',[]],['--video',[]]]);
    export function generateReadmeGraphics(){console.log('readme')}
    export function generateStoreGraphics(){console.log('store')}
    export function generateVideoGraphics(){console.log('video')}
  `);
  assert.equal(run('screenshots all'),'store\nvideo\n');
  assert.equal(run('screenshots'),'store\n');
  assert.equal(run('screenshots --video'),'video\n');
  assert.equal(run('screenshots --readme'),'readme\n');
  run('screenshots --readme --clean',1);
  run('screenshots all --video',1);
});

test('cleanup.sh previews and clears all marketing outputs from another directory',t=>{
  const files=['recordings/gmail-001.mov','recordings/gmail-001.json','screenshots/store/01-review.png',
    'screenshots/video/store-opening.png','videos/store.mp4','videos/tutorial.mp4',
    'music/track.mp3','videos/store-youtube.md','video/store.json'];
  const {root,remaining}=sandbox(t,files);
  const script=join(root,'cleanup.sh');
  copyFileSync(new URL('./cleanup.sh',import.meta.url),script);
  function run(...args){
    return spawnSync('bash',[script,...args],{cwd:tmpdir(),encoding:'utf8',timeout:10000});
  }
  assert.equal(run('--dry-run','extra').status,2);
  const preview=run('--dry-run');
  assert.equal(preview.status,0,preview.stderr);
  for(const file of files.slice(0,6))assert.ok(preview.stdout.includes(file));
  assert.deepEqual(remaining(),files);
  const cleanup=run();
  assert.equal(cleanup.status,0,cleanup.stderr);
  assert.deepEqual(remaining(),files.slice(6));
});
