import {clean,cleanupArgs} from './clean.mjs';

const help=`Usage: node demo/video.mjs <tutorial | store | all> --clean [--dry-run]
  --clean    Remove only the selected MP4s in demo/videos/.
  --dry-run  List matching files without deleting them.`;

const args=process.argv.slice(2);
if(args.length===1&&['-h','--help'].includes(args[0]))console.log(help);
else try{
  const {scope,dryRun}=cleanupArgs(args);
  const videos=['tutorial','store'];
  const [id]=scope;
  if(scope.length!==1||!(id==='all'||videos.includes(id)))throw Error('Choose tutorial, store, or all.');
  const selected=id==='all'?videos:[id];
  await clean(selected.map(name=>'videos/'+name+'.mp4'),dryRun);
}catch(error){
  console.error(error.message+'\n'+help);
  process.exitCode=1;
}
