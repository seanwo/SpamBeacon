import {spawn,execFileSync} from 'node:child_process';
import {existsSync,linkSync,mkdirSync,mkdtempSync,readdirSync,rmSync,statSync} from 'node:fs';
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

export function nextTake(files,id){
  let highest=0;
  for(const name of files){
    const match=/^([a-z0-9]+)-([0-9]+)\.mov$/i.exec(name);
    if(match?.[1].toLowerCase()===id)highest=Math.max(highest,Number(match[2]));
  }
  if(!Number.isSafeInteger(highest+1))throw Error('Recording number too large');
  return id+'-'+String(highest+1).padStart(3,'0')+'.mov';
}

export function saveTake(file,directory,id){
  // Publish only a complete recording. Never overwrite a concurrent take.
  for(;;){
    const target=join(directory,nextTake(readdirSync(directory),id));
    try{linkSync(file,target);return target}
    catch(error){if(error.code!=='EEXIST')throw error}
  }
}

export async function recordTake(browser,frame,scenario,play){
  const temp=mkdtempSync(join(recordings,'.take-'));
  const file=join(temp,'capture.mov');
  const {left,top,width,height}=frame;
  const child=spawn(recorder,[browser.pid,left,top,width,height,file],{stdio:['pipe','pipe','inherit']});
  const done=new Promise((resolve,reject)=>{
    child.once('error',reject);
    child.once('close',(code,signal)=>{
      if(code===0)resolve();
      else reject(Error(signal?'Recorder terminated by '+signal+'.':'Recorder exited with code '+code+'.'));
    });
  });
  const stop=()=>child.stdin.end();
  browser.once('exit',stop);
  try{
    const earlyExit=done.then(()=>{throw Error('Recorder stopped before playback finished.')});
    await Promise.race([new Promise(resolve=>child.stdout.once('data',resolve)),earlyExit]);
    console.log('Recording '+scenario.name+' at 1920 × 1080.');
    await Promise.race([play(),earlyExit]);
    stop();
    await done;
    console.log('Saved',saveTake(file,recordings,scenario.id));
  }finally{
    browser.off('exit',stop);
    if(!child.stdin.writableEnded)stop();
    const timeout=setTimeout(()=>child.kill(),5000);
    await done.catch(()=>{});
    clearTimeout(timeout);
    rmSync(temp,{recursive:true,force:true});
  }
}
