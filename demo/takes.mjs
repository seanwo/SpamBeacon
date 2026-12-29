import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

export const markerFile=movie=>movie.replace(/\.mov$/,'.json');

export function parseTake(name,reserve=false){
  const match=/^([a-z0-9]+)-([0-9]+)\.(mov|json)$/.exec(reserve?name.toLowerCase():name);
  if(!match||(!reserve&&match[2].length<3))return;
  return {id:match[1],number:Number(match[2]),type:match[3]};
}

export function nextTake(files,id){
  let highest=0;
  for(const name of files){
    // Reserve nonstandard names too, including case variants on macOS.
    const take=parseTake(name,true);
    if(take?.id===id)highest=Math.max(highest,take.number);
  }
  if(!Number.isSafeInteger(highest+1))throw Error('Recording number too large');
  return id+'-'+String(highest+1).padStart(3,'0')+'.mov';
}

export function latestTake(folder,id){
  const names=new Set(readdirSync(folder));
  let movie,highest=-1;
  for(const name of names){
    const take=parseTake(name);
    if(take?.id===id&&take.type==='mov'&&take.number>highest&&names.has(markerFile(name))){
      movie=name;
      highest=take.number;
    }
  }
  if(!movie)return;
  const file=join(folder,movie);
  const data=JSON.parse(readFileSync(markerFile(file),'utf8'));
  if(data.scenario!==id||data.unit!=='seconds'||data.markers?.start!==0||!Number.isFinite(data.markers.end))
    throw Error('Invalid recording markers for '+movie);
  return {file,markers:data.markers};
}
