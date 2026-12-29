import {cleanupArgs} from './clean.mjs';
import * as gmail from './scenarios/gmail.mjs';
import * as outlook from './scenarios/outlook.mjs';
import * as paste from './scenarios/paste.mjs';
import * as proton from './scenarios/proton.mjs';
import * as yahoo from './scenarios/yahoo.mjs';
import * as batch from './scenarios/batch.mjs';
import * as spamcop from './scenarios/spamcop.mjs';
import * as setup from './scenarios/setup.mjs';

const scenarios=[setup,gmail,outlook,yahoo,paste,proton,batch,spamcop];

export const help=`SpamBeacon local demo
Usage: node demo/recordings.mjs <scenario> [--auto | --record]
       node demo/recordings.mjs all --record
       node demo/recordings.mjs <scenario | all> --clean [--dry-run]
       node demo/recordings.mjs --help

Available scenarios: ${scenarios.map(p=>p.id).join(', ')}

  No switch      Explore the demo manually. Quit the browser or press Ctrl+C.
  --auto         Play the walkthrough and close the demo.
  --record       Play, save a silent 1920 × 1080 movie, then close the demo.
  all --record   Record each scenario separately in order.
  --clean        Delete matching movies and markers immediately.
  --dry-run      Preview cleanup without deleting files or prompting.
  -h, --help     Show this help without opening Chrome.

Examples:
  node demo/recordings.mjs setup
  node demo/recordings.mjs all --record
  node demo/recordings.mjs setup --record
  node demo/recordings.mjs gmail --auto
  node demo/recordings.mjs gmail --record
  node demo/recordings.mjs outlook --record
  node demo/recordings.mjs yahoo --record
  node demo/recordings.mjs paste --record
  node demo/recordings.mjs proton --record
  node demo/recordings.mjs batch --record
  node demo/recordings.mjs spamcop --record

Movies: demo/recordings/<scenario>-001.mov, -002.mov, ...
Each movie has a matching .json file with editing markers in seconds.
Each scenario has its own sequence. Recording requires macOS screen capture access.
Playback moves your pointer. API checks and reports are simulated.`;

function parseCleanup(args){
  const {scope,dryRun}=cleanupArgs(args);
  const ids=scenarios.map(item=>item.id);
  const id=scope[0]?.toLowerCase();
  if(scope.length!==1||!(id==='all'||ids.includes(id)))throw Error('Choose one scenario or all.');
  return {mode:'--clean',ids:id==='all'?ids:[id],dryRun};
}

export function parseArgs(args){
  if(args.includes('--clean'))return parseCleanup(args);
  let scenario,mode;
  for(const arg of args){
    if(arg==='--help'||arg==='-h')return {showHelp:true};
    if(arg==='--auto'||arg==='--record'){
      if(mode)throw Error('Choose only one playback mode.');
      mode=arg;
    }else{
      if(arg.startsWith('-'))throw Error('Unknown option '+arg);
      if(scenario)throw Error('Choose one scenario per run.');
      const id=arg.toLowerCase();
      scenario=id==='all'?'all':scenarios.find(p=>p.id===id);
      if(!scenario)throw Error('Unknown scenario '+arg);
    }
  }
  if(!scenario)throw Error('Specify a scenario, for example setup or gmail.');
  if(scenario==='all'&&mode!=='--record')throw Error('Use all with --record.');
  return {scenario,mode};
}

export async function runScenarios({scenario},run){
  if(scenario!=='all')return run(scenario);
  for(const [index,item] of scenarios.entries()){
    console.log(`[${index+1}/${scenarios.length}] ${item.name}`);
    await run(item);
  }
}
