import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {clean,cleanupArgs} from './clean.mjs';
import {fps,latestTake,planVideo,videoInputs} from './video/plan.mjs';
import {generate} from './graphics.mjs';
import {encode,soundtrack} from './video/encode.mjs';

const help=`Usage: node demo/video.mjs <tutorial | store | all> [--rebuild]
       node demo/video.mjs <tutorial | store | all> --clean [--dry-run]

  Build 1080p MP4s in demo/videos/ with FFmpeg and FFprobe.
  Set musicFile in each edit list to a local demo/music/ filename or null for silence.
  Reuse the newest complete MOV/JSON pairs and existing video graphics.
  Generate missing inputs only. Recording moves the mouse on macOS.
  --rebuild  Record fresh takes and regenerate graphics for the selected videos.
  --clean    Remove only the selected MP4s and exit.
  --dry-run  Preview cleanup without deleting files.`;

const root=fileURLToPath(new URL('.',import.meta.url));
const videos=['tutorial','store'];

function recordings(ids,refresh){
  const folder=join(root,'recordings');
  mkdirSync(folder,{recursive:true});
  const takes=new Map();
  for(const id of ids){
    if(!/^[a-z]+$/.test(id)||id==='all')throw Error('Invalid scenario '+id);
    let take=refresh?null:latestTake(folder,id);
    if(!take){
      execFileSync(process.execPath,[join(root,'recordings.mjs'),id,'--record'],{stdio:'inherit'});
      take=latestTake(folder,id);
    }
    if(!take)throw Error('Missing recording for '+id);
    console.log('Using',take.file);
    takes.set(id,take);
  }
  return takes;
}

async function build(selected,refresh){
  for(const tool of ['ffmpeg','ffprobe'])execFileSync(tool,['-version'],{stdio:'ignore'});
  const edits=selected.map(id=>JSON.parse(readFileSync(join(root,'video',id+'.json'),'utf8')));
  const music=edits.map(edit=>soundtrack(edit,join(root,'music')));
  const {ids,graphics}=videoInputs(edits,join(root,'screenshots'),refresh);
  const takes=recordings(ids,refresh);
  const plans=edits.map(edit=>planVideo(edit,takes));
  await generate('--video',graphics);
  const folder=join(root,'videos');
  mkdirSync(folder,{recursive:true});
  const temp=mkdtempSync(join(folder,'.render-'));
  try{
    for(const [i,id] of selected.entries()){
      const name=id+'.mp4';
      console.log('Rendering',name,(plans[i].total/fps).toFixed(2),'seconds');
      encode(plans[i],join(root,'screenshots/video'),join(temp,name),music[i]);
      renameSync(join(temp,name),join(folder,name));
      console.log('Saved',join(folder,name));
    }
  }finally{rmSync(temp,{recursive:true,force:true})}
}

async function main(args){
  if(args.length===1&&['-h','--help'].includes(args[0]))return console.log(help);
  const cleaning=args.includes('--clean');
  const {scope,dryRun}=cleaning?cleanupArgs(args):{scope:args};
  const [id,option]=scope;
  if(!(id==='all'||videos.includes(id))||!(scope.length===1||(!cleaning&&scope.length===2&&option==='--rebuild')))
    throw Error(help);
  const selected=id==='all'?videos:[id];
  if(cleaning)return clean(selected.map(name=>'videos/'+name+'.mp4'),dryRun);
  await build(selected,option==='--rebuild');
}

try{await main(process.argv.slice(2))}
catch(error){
  console.error(error.message.split(' -filter_complex ')[0]);
  process.exitCode=1;
}
