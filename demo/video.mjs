import {videos} from './video/art.mjs';
import {execFileSync} from 'node:child_process';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {clean,cleanupArgs} from './clean.mjs';
import {latestTake} from './takes.mjs';
import {fps,planVideo,videoInputs} from './video/plan.mjs';
import {generateVideoGraphics} from './graphics.mjs';
import {encode,soundtrack} from './video/encode.mjs';

const help=`Usage: node demo/video.mjs <tutorial | store | all> [--rebuild]
       node demo/video.mjs <tutorial | store | all> --clean [--dry-run]

  Build 1080p MP4s and matching PNG thumbnails in demo/videos/ with FFmpeg and FFprobe.
  Set musicFile in each edit list to a local demo/music/ filename or null for silence.
  Reuse the newest complete MOV/JSON pairs and existing video graphics.
  Generate missing inputs only. Recording moves the mouse on macOS.
  --rebuild  Record fresh takes and regenerate graphics for the selected videos.
  --clean    Remove the selected MP4s and their thumbnails.
  --dry-run  Preview cleanup without deleting files.`;

const root=fileURLToPath(new URL('.',import.meta.url));

function recordings(ids,refresh){
  const folder=join(root,'recordings');
  mkdirSync(folder,{recursive:true});
  const takes=new Map();
  for(const id of ids){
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
  const jobs=selected.map(id=>{
    const edit=JSON.parse(readFileSync(join(root,'video',id+'.json'),'utf8'));
    return {id,edit,music:soundtrack(edit,join(root,'music'))};
  });
  const {ids,graphics}=videoInputs(jobs.map(job=>job.edit),join(root,'screenshots'),refresh);
  const takes=recordings(ids,refresh);
  for(const job of jobs)job.plan=planVideo(job.edit,takes);
  await generateVideoGraphics(graphics);
  renderVideos(jobs);
}

const thumbnailName=id=>id+'-thumbnail.png';

function renderVideos(jobs){
  const art=join(root,'screenshots/video');
  const folder=join(root,'videos');
  mkdirSync(folder,{recursive:true});
  const temp=mkdtempSync(join(folder,'.render-'));
  try{
    for(const {id,edit,plan,music} of jobs){
      const name=id+'.mp4';
      console.log('Rendering',name,(plan.total/fps).toFixed(2),'seconds');
      const thumbnail=thumbnailName(id);
      copyFileSync(join(art,edit.thumbnail),join(temp,thumbnail));
      encode(plan,art,join(temp,name),music);
      renameSync(join(temp,name),join(folder,name));
      renameSync(join(temp,thumbnail),join(folder,thumbnail));
      console.log('Saved',join(folder,name),'and',thumbnail);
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
  if(cleaning){
    const files=selected.flatMap(name=>['videos/'+name+'.mp4','videos/'+thumbnailName(name)]);
    if(id==='all')files.push('videos/youtube-thumbnail.png');
    return clean(files,dryRun);
  }
  await build(selected,option==='--rebuild');
}

try{await main(process.argv.slice(2))}
catch(error){
  console.error(error.message.split(' -filter_complex ')[0]);
  process.exitCode=1;
}
