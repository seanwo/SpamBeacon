import {scenarios} from '../scenarios.mjs';
import {videoPaths} from './art.mjs';
import {existsSync} from 'node:fs';
import {join} from 'node:path';

export const fps=30;

export function videoInputs(edits,folder,refresh){
  const ids=new Set(),graphics=new Set();
  function requireGraphic(image){
    const path='video/'+image;
    if(refresh||!existsSync(join(folder,path)))graphics.add(path);
  }
  for(const edit of edits){
    if(typeof edit?.thumbnail!=='string'||!videoPaths.includes('video/'+edit.thumbnail))
      throw Error('Unknown thumbnail graphic '+edit?.thumbnail);
    requireGraphic(edit.thumbnail);
    for(const scene of validateEdit(edit).scenes){
      if(scene.recording)ids.add(scene.recording);
      if(scene.image)requireGraphic(scene.image);
      for(const overlay of scene.overlays)requireGraphic(overlay.image);
    }
  }
  return {ids,graphics};
}

function interval(clip,{markers,file}){
  const start=markers[clip.from];
  const end=clip.to?markers[clip.to]:start+clip.duration;
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>markers.end)
    throw Error('Invalid clip '+JSON.stringify(clip)+' in '+file);
  const duration=clip.holdUntil??(end-start);
  if(duration<end-start)throw Error('Hold ends before clip in '+file);
  return {file,start,duration,length:end-start};
}

function transitionFrames(transitions){
  const frames={};
  for(const [name,type] of Object.entries({opening:'fadeFromBlack',scene:'crossfade',action:'cut',
    overlay:'fade',closing:'crossfade',end:'fadeToBlack'})){
    const transition=transitions?.[name];
    if(transition?.type!==type&&transition?.type!=='cut')throw Error('Unsupported transition for '+name);
    const {duration}=transition;
    if(!Number.isFinite(duration)||duration<0||(transition.type==='cut'&&duration!==0))
      throw Error('Invalid transition duration for '+name);
    frames[name]=Math.round(duration*fps);
  }
  return frames;
}

function checkImage(image,index){
  if(typeof image!=='string'||!videoPaths.includes('video/'+image))
    throw Error('Unknown video graphic '+(image||'(missing)')+' in scene '+(index+1));
}

const positive=value=>Number.isFinite(value)&&value*fps>=1;
const marker=value=>typeof value==='string'&&/^[a-z][a-z0-9-]*$/.test(value);

function sceneDuration(scene,index){
  if(scene?.image!==undefined){
    checkImage(scene.image,index);
    if(scene.recording!==undefined||scene.clips!==undefined||!positive(scene.duration))
      throw Error('Invalid image scene '+(index+1));
    return scene.duration;
  }
  if(!scenarios.some(item=>item.id===scene?.recording))throw Error('Unknown scenario '+scene?.recording+' in scene '+(index+1));
  if(!Array.isArray(scene.clips)||!scene.clips.length)throw Error('Missing clips in scene '+(index+1));
  let duration=0;
  for(const clip of scene.clips){
    const byDuration=clip?.to===undefined&&positive(clip?.duration);
    const byMarker=marker(clip?.to)&&clip.duration===undefined&&clip.to!==clip.from;
    const validHold=clip?.holdUntil===undefined||positive(clip.holdUntil)&&clip.holdUntil>=(clip.duration??0);
    if(!marker(clip?.from)||!(byDuration||byMarker)||!validHold)
      throw Error('Invalid clip in scene '+(index+1));
    // Marker-based lengths without a hold are only known after recording.
    duration+=clip.holdUntil??clip.duration??Infinity;
  }
  return duration;
}

function checkBounds({fade,overlays},frames,endFade,index){
  if(fade+endFade>=frames)throw Error('Invalid scene transition '+(index+1));
  for(const item of overlays)if(item.offset+item.length>frames)throw Error('Invalid overlay timing for '+item.image);
}

function validateEdit(edit){
  if(edit?.unit!=='seconds'||!Array.isArray(edit.scenes)||!edit.scenes.length)throw Error('Expected scenes timed in seconds.');
  const fades=transitionFrames(edit.transitions);
  const scenes=edit.scenes.map((scene,index)=>{
    const duration=sceneDuration(scene,index);
    const last=index===edit.scenes.length-1;
    const incoming=scene.transition??(last?'closing':'scene');
    if(!['action','scene','closing'].includes(incoming))throw Error('Invalid scene transition '+(index+1));
    const fade=index===0?fades.opening:fades[incoming];
    if(!Array.isArray(scene.overlays??[]))throw Error('Invalid overlays in scene '+(index+1));
    const overlays=(scene.overlays??[]).map(item=>{
      checkImage(item?.image,index);
      const length=Math.round(item.duration*fps);
      if(!Number.isFinite(item.start)||item.start<0||!positive(item.duration)||length<2*fades.overlay)
        throw Error('Invalid overlay timing for '+item.image);
      return {image:item.image,offset:Math.round(item.start*fps),length};
    });
    const checked={...scene,fade,overlays};
    checkBounds(checked,Math.ceil(duration*fps),last?fades.end:0,index);
    return checked;
  });
  return {scenes,fades};
}

export function planVideo(edit,takes){
  const {scenes:checked,fades}=validateEdit(edit);
  // Round absolute boundaries so fractional clip lengths never accumulate drift.
  let seconds=0,total=0;
  const scenes=checked.map((scene,index)=>{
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
    checkBounds(scene,frames,index===checked.length-1?fades.end:0,index);
    const {fade,overlays}=scene;
    return {start,frames,clips,overlays,fade};
  });
  return {scenes,fades,total};
}
