import {existsSync,readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

export const fps=30;

export function videoInputs(edits,folder,refresh){
  const ids=new Set(),graphics=new Set();
  for(const scene of edits.flatMap(edit=>edit.scenes)){
    if(scene.recording)ids.add(scene.recording);
    for(const {image} of [scene,...(scene.overlays??[])]){
      if(!image)continue;
      const path='video/'+image;
      if(refresh||!existsSync(join(folder,path)))graphics.add(path);
    }
  }
  return {ids,graphics};
}

export function latestTake(folder,id){
  const names=new Set(readdirSync(folder));
  const movie=[...names].filter(name=>name.startsWith(id+'-')&&/^[a-z]+-\d{3,}\.mov$/.test(name)
    &&names.has(name.replace(/\.mov$/,'.json'))).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).at(-1);
  if(!movie)return;
  const file=join(folder,movie);
  const data=JSON.parse(readFileSync(file.replace(/\.mov$/,'.json'),'utf8'));
  if(data.scenario!==id||data.unit!=='seconds'||data.markers?.start!==0||!Number.isFinite(data.markers.end))
    throw Error('Invalid recording markers for '+movie);
  return {file,markers:data.markers};
}

function interval(clip,{markers,file}){
  const start=markers[clip.from];
  const end=clip.to?markers[clip.to]:start+clip.duration;
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>markers.end||
     (clip.to!==undefined)===(clip.duration!==undefined))
    throw Error('Invalid clip '+JSON.stringify(clip)+' in '+file);
  const duration=clip.holdUntil??(end-start);
  if(duration<end-start)throw Error('Hold ends before clip in '+file);
  return {file,start,duration,length:end-start};
}

function transitionFrames(transitions){
  const frames={};
  for(const [name,type] of Object.entries({opening:'fadeFromBlack',scene:'crossfade',action:'cut',
    overlay:'fade',closing:'crossfade',end:'fadeToBlack'})){
    const transition=transitions[name];
    if(transition?.type!==type&&transition?.type!=='cut')throw Error('Unsupported transition for '+name);
    const {duration}=transition;
    if(!Number.isFinite(duration)||duration<0||(transition.type==='cut'&&duration!==0))
      throw Error('Invalid transition duration for '+name);
    frames[name]=Math.round(duration*fps);
  }
  return frames;
}

export function planVideo(edit,takes){
  if(edit.unit!=='seconds'||!edit.scenes.length)throw Error('Expected scenes timed in seconds.');
  const fades=transitionFrames(edit.transitions);
  // Round absolute boundaries so fractional clip lengths never accumulate drift.
  let seconds=0,total=0;
  const scenes=edit.scenes.map((scene,index)=>{
    const start=total;
    const clips=scene.image?[{image:scene.image,duration:scene.duration}]:
      scene.clips.map(clip=>interval(clip,takes.get(scene.recording)));
    for(const clip of clips){
      seconds+=clip.duration;
      const next=Math.round(seconds*fps);
      if(!Number.isFinite(clip.duration)||next<=total)throw Error('Invalid clip length in scene '+(index+1));
      clip.frames=next-total;
      total=next;
    }
    const frames=total-start;
    const incoming=scene.transition??(index===edit.scenes.length-1?'closing':'scene');
    const fade=index===0?fades.opening:fades[incoming];
    if(!frames||!['action','scene','closing'].includes(incoming)||fade>=frames||
       (index===edit.scenes.length-1&&fade+fades.end>=frames))throw Error('Invalid scene transition '+(index+1));
    const overlays=(scene.overlays??[]).map(item=>{
      const offset=Math.round(item.start*fps),length=Math.round(item.duration*fps);
      if(!Number.isFinite(offset+length)||offset<0||length<=0||offset+length>frames||length<2*fades.overlay)
        throw Error('Invalid overlay timing for '+item.image);
      return {image:item.image,offset,length};
    });
    return {start,frames,clips,overlays,fade};
  });
  return {scenes,fades,total};
}
