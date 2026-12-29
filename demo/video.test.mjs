import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {latestTake} from './takes.mjs';
import {fps,planVideo,videoInputs} from './video/plan.mjs';
import {ffmpegArgs,soundtrack} from './video/encode.mjs';
import {chapters} from './compositions/chapters.mjs';

const edit=name=>JSON.parse(readFileSync(new URL('./video/'+name+'.json',import.meta.url)));
const takes=new Map(['gmail','yahoo','outlook','setup','proton','batch','paste','spamcop'].map(id=>[id,{
  file:id+'.mov',markers:{start:0,review:3,results:35,end:45,'open-spam':1,'open-menu':5,
    'show-original':8,capture:12,export:8,save:11,import:16,'choose-file':18,'open-file':22,
    copy:2,'open-paste':10,paste:13,'select-services':8,'select-last':14,confirm:16,submit:23,dashboard:39}
}]));

test('selects highest complete take numerically and ignores orphans',t=>{
  const folder=mkdtempSync(join(tmpdir(),'video-takes-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const data=JSON.stringify({scenario:'gmail',unit:'seconds',markers:{start:0,end:10}});
  for(const name of ['999.mov','999.json','1000.mov','1000.json','1001.mov','1002.json'])
    writeFileSync(join(folder,'gmail-'+name),data);
  assert.equal(latestTake(folder,'gmail').file,join(folder,'gmail-1000.mov'));
  assert.equal(latestTake(folder,'setup'),undefined);
});

test('store runs 83 seconds with a four-second opening queue and straight cut to results',()=>{
  const {scenes,total}=planVideo(edit('store'),takes);
  assert.equal(total,83*fps);
  assert.equal(scenes[1].frames,4*fps);
  assert.equal(scenes[1].clips[0].length,3);
  assert.equal(scenes[9].fade,0);
  assert.equal(scenes[10].fade,15);
  assert.ok(!scenes.some(s=>s.clips.some(c=>c.file==='spamcop.mov')));
});

test('tutorial includes each full take once and splits the batch at results',()=>{
  const {scenes}=planVideo(edit('tutorial'),takes);
  const clips=scenes.flatMap(scene=>scene.clips);
  for(const {file} of takes.values())
    assert.equal(clips.filter(c=>c.file===file).reduce((sum,c)=>sum+c.frames,0),45*fps);
  assert.deepEqual(clips.filter(c=>c.file==='batch.mov').map(c=>c.start),[0,35]);
});

test('edit lists reference generated artwork and reject invalid timing',()=>{
  const art=new Set(chapters.map(c=>c.file+'.png'));
  for(const name of ['store','tutorial']){
    const config=edit(name);
    for(const scene of config.scenes.slice(1,-1)){
      if(scene.image)assert.ok(art.has(scene.image));
      for(const item of scene.overlays??[])assert.ok(art.has(item.image));
    }
    config.transitions.scene.type='unknown';
    assert.throws(()=>planVideo(config,takes),/Unsupported transition/);
  }
  const store=edit('store');
  store.scenes[3].overlays[0].duration=30;
  assert.throws(()=>planVideo(store,takes),/overlay timing/);
  const missingMarker=edit('store');
  missingMarker.scenes[1].clips[0].to='missing';
  assert.throws(()=>planVideo(missingMarker,takes),/Invalid clip/);
});

test('combined builds share takes and refresh only missing artwork unless rebuilding',t=>{
  const folder=mkdtempSync(join(tmpdir(),'video-art-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  mkdirSync(join(folder,'video/store'),{recursive:true});
  const edits=[edit('tutorial'),edit('store')];
  const cached=['video/store-opening.png','video/store/04-gmail.png'];
  for(const path of cached)writeFileSync(join(folder,path),'fixture');
  const {ids,graphics}=videoInputs(edits,folder,false);
  assert.deepEqual(ids,new Set(takes.keys()));
  assert.ok(graphics.has('video/store-closing.png'));
  for(const path of cached)assert.ok(!graphics.has(path));
  assert.deepEqual(videoInputs(edits,folder,true).graphics,new Set([...graphics,...cached]));
  assert.equal(videoInputs([edit('store')],folder,true).graphics.size,10);
});

test('music is optional and assigned files must be local and available',t=>{
  const folder=mkdtempSync(join(tmpdir(),'video-music-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  assert.equal(soundtrack({musicFile:null},folder),null);
  assert.throws(()=>soundtrack({musicFile:'../track.mp3'},folder),/Invalid music/);
  assert.throws(()=>soundtrack({musicFile:'missing.mp3'},folder),/Missing local music/);
  assert.ok(ffmpegArgs(planVideo(edit('store'),takes),'art','out.mp4').includes('-an'));
});

test('music trims to the planned duration and repeats with a crossfade only when needed',()=>{
  const music={file:'test track.mp3',duration:280,gain:-6};
  for(const name of ['store','tutorial']){
    const plan=planVideo(edit(name),takes);
    const args=ffmpegArgs(plan,'art','out.mp4',music);
    const graph=args[args.indexOf('-filter_complex')+1];
    assert.equal(args.filter(arg=>arg===music.file).length,name==='store'?1:2);
    assert.equal(graph.includes('acrossfade=d=3'),name==='tutorial');
    assert.ok(graph.includes('atrim=duration='+plan.total/fps+',volume=-6dB'));
    assert.ok(graph.includes('afade=t=out:st='+(plan.total/fps-3)+':d=3'));
    assert.ok(args.includes('[music]'));
  }
});

test('preflight rejects malformed edits before requesting recordings, even with cached artwork',t=>{
  const folder=mkdtempSync(join(tmpdir(),'video-check-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  mkdirSync(join(folder,'video'));
  writeFileSync(join(folder,'video/custom.png'),'cached');
  for(const [change,error] of [
    [e=>e.scenes.at(-1).image='custom.png',/Unknown video graphic/],
    [e=>delete e.scenes[3].overlays[0].image,/missing.*scene 4/],
    [e=>e.scenes[3].overlays[0].duration=30,/overlay timing/],
    [e=>e.scenes[3].recording='gmial',/Unknown scenario/],
    [e=>e.scenes[3].clips=[],/Missing clips/],
    [e=>e.scenes[3].clips[0].duration=-1,/Invalid clip/],
    [e=>e.scenes[3].transition='other',/Invalid scene transition/],
    [e=>e.transitions.end.duration=20,/Invalid scene transition/],
    [e=>delete e.transitions,/Unsupported transition/]
  ]){
    const store=edit('store');
    change(store);
    assert.throws(()=>videoInputs([edit('tutorial'),store],folder,false),error);
  }
});

test('tutorial alone requests the store opening for its thumbnail and validates the source',()=>{
  const tutorial=edit('tutorial');
  assert.equal(tutorial.thumbnail,'store-opening.png');
  assert.equal(edit('store').thumbnail,tutorial.thumbnail);
  const {graphics}=videoInputs([tutorial],'.',true);
  assert.ok(graphics.has('video/store-opening.png'));
  assert.ok(graphics.has('video/tutorial-opening.png'));
  tutorial.thumbnail='../custom.png';
  assert.throws(()=>videoInputs([tutorial],'.',true),/Unknown thumbnail/);
});
