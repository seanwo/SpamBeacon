import {clean,cleanupArgs} from './clean.mjs';
import {generate,groups} from './graphics.mjs';

function cleanGraphics(args){
  const {scope,dryRun}=cleanupArgs(args);
  if(scope.length>1||scope.length&&!groups.has(scope[0]))throw Error('Choose one graphics group or omit it for all.');
  const names=scope.length?groups.get(scope[0]):[...groups.values()].flat();
  clean(names.map(name=>'screenshots/'+name),dryRun);
}

const args=process.argv.slice(2);
if(args.includes('--clean')){
  try{cleanGraphics(args)}
  catch(error){console.error(error.message);process.exitCode=1}
}else if(args.length<=1&&groups.has(args[0]??'--store'))await generate(args[0]??'--store');
else{
  console.log(`Usage: node demo/screenshots.mjs [--store | --video] [--clean [--dry-run]]
  --store    Render five screenshots and both promotional tiles in screenshots/store/
             with clean captures in store/raw/ (default).
  --video    Render openings, chapters, overlays, and closings in screenshots/video/.
  --clean    Delete the selected group immediately, or both groups if omitted.
  --dry-run  Preview cleanup without deleting files.`);
  if(args.length!==1||!['--help','-h'].includes(args[0]))process.exitCode=1;
}
