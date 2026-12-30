import {clean,cleanupArgs} from './clean.mjs';
import {generateReadmeGraphics,generateStoreGraphics,generateVideoGraphics,groups} from './graphics.mjs';

const help=`Usage: node demo/screenshots.mjs [all | --store | --video] [--clean [--dry-run]]
       node demo/screenshots.mjs --readme
  --readme   Refresh the three tracked WebP images in docs/images/ (excluded from all and --clean).
  all        Render both store and video graphics.
  --store    Render five screenshots and both promotional tiles in screenshots/store/ (default).
  --video    Render openings, chapters, overlays, and closings in screenshots/video/.
  --clean    Delete the selected group immediately, or both groups if omitted.
  --dry-run  Preview cleanup without deleting files.`;

async function main(args){
  if(args.length===1&&['--help','-h'].includes(args[0]))return console.log(help);
  if(args.length===1&&args[0]==='--readme')return generateReadmeGraphics();
  const cleaning=args.includes('--clean');
  const {scope,dryRun}=cleaning?cleanupArgs(args):{scope:args};
  const [target=cleaning?'all':'--store']=scope;
  if(scope.length>1||target!=='all'&&!groups.has(target))throw Error(help);
  const selected=target==='all'?[...groups.keys()]:[target];
  if(cleaning){
    const names=selected.flatMap(group=>groups.get(group));
    return clean(names.map(name=>'screenshots/'+name),dryRun);
  }
  if(selected.includes('--store'))await generateStoreGraphics();
  if(selected.includes('--video'))await generateVideoGraphics();
}

try{await main(process.argv.slice(2))}
catch(error){console.error(error.message);process.exitCode=1}
