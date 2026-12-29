import {nextTake,markerFile} from './takes.mjs';
import {spawn,execFileSync} from 'node:child_process';
import {existsSync,linkSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,writeFileSync,rmSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('.',import.meta.url));
const recordings=join(root,'recordings');
const recorder=join(root,'.build','recorder');

export function prepareRecorder(){
  const source=join(root,'record.swift');
  mkdirSync(join(root,'.build'),{recursive:true});
  if(!existsSync(recorder)||statSync(source).mtimeMs>statSync(recorder).mtimeMs)
    execFileSync('swiftc',[source,'-o',recorder],{stdio:'inherit'});
  mkdirSync(recordings,{recursive:true});
}

export function timeline(now=()=>performance.now()){
  const start=now();
  const markers={start:0};
  function mark(name){
    if(!/^[a-z][a-z0-9-]*$/.test(name)||name==='end'||Object.hasOwn(markers,name))
      throw Error('Invalid or repeated recording marker '+name);
    markers[name]=Math.round(now()-start)/1000;
  }
  function finish(duration){
    if(!Number.isFinite(duration)||duration<=Object.values(markers).at(-1))
      throw Error('Invalid movie duration or marker outside the recording.');
    return {...markers,end:duration};
  }
  return {mark,finish};
}

export function saveTake(file,directory,id,markers){
  const metadata=file+'.json';
  writeFileSync(metadata,JSON.stringify({scenario:id,unit:'seconds',markers},null,2)+'\n');
  // Reserve the sidecar first so a published movie always has its markers.
  for(;;){
    const target=join(directory,nextTake(readdirSync(directory),id));
    const sidecar=markerFile(target);
    try{linkSync(metadata,sidecar)}
    catch(error){if(error.code==='EEXIST')continue;throw error}
    try{linkSync(file,target);return target}
    catch(error){
      rmSync(sidecar);
      if(error.code!=='EEXIST')throw error;
    }
  }
}

async function capture(child,browser,play,{startup=30000,shutdown=5000}={}){
  let timer,timedOut;
  function deadline(phase,ms){
    clearTimeout(timer);
    timer=setTimeout(()=>{
      timedOut=Error('Recorder timed out during '+phase+'.');
      child.kill('SIGKILL');
    },ms);
  }
  const done=new Promise((resolve,reject)=>{
    child.once('error',reject);
    child.once('close',(code,signal)=>{
      if(timedOut)reject(timedOut);
      else if(code===0)resolve();
      else reject(Error(signal?'Recorder terminated by '+signal+'.':'Recorder exited with code '+code+'.'));
    });
  });
  function stop(){
    if(child.stdin.writableEnded)return;
    deadline('shutdown',shutdown);
    child.stdin.end();
  }
  browser.once('exit',stop);
  try{
    deadline('startup',startup);
    const earlyExit=done.then(()=>{throw Error('Recorder stopped before playback finished.')});
    await Promise.race([new Promise(resolve=>child.stdout.once('data',resolve)),earlyExit]);
    if(!child.stdin.writableEnded)clearTimeout(timer);
    const {mark,finish}=timeline();
    await Promise.race([play(mark),earlyExit]);
    stop();
    await done;
    return finish;
  }finally{
    browser.off('exit',stop);
    stop();
    await done.catch(()=>{});
    clearTimeout(timer);
  }
}

export async function recordTake(browser,frame,scenario,play,timeouts){
  const temp=mkdtempSync(join(recordings,'.take-'));
  const file=join(temp,'capture.mov');
  const {left,top,width,height}=frame;
  const child=spawn(recorder,[browser.pid,left,top,width,height,file],{stdio:['pipe','pipe','inherit']});
  try{
    const finish=await capture(child,browser,mark=>{
      console.log('Recording '+scenario.name+' at 1920 × 1080.');
      return play(mark);
    },timeouts);
    if(browser.exitCode!=null||browser.signalCode||browser.killed)throw Error('Browser closed during recording.');
    const duration=Number(readFileSync(file+'.duration','utf8'));
    console.log('Saved movie and markers for',saveTake(file,recordings,scenario.id,finish(duration)));
  }finally{rmSync(temp,{recursive:true,force:true})}
}
