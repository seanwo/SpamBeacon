import * as gmail from './scenarios/gmail.mjs';
import * as outlook from './scenarios/outlook.mjs';
import * as proton from './scenarios/proton.mjs';
import * as yahoo from './scenarios/yahoo.mjs';
import * as spamcop from './scenarios/spamcop.mjs';
import * as setup from './scenarios/setup.mjs';

const defaultScenario=setup;
const scenarios=[defaultScenario,gmail,outlook,yahoo,proton,spamcop];

export const help=`SpamBeacon local demo
Usage: node demo/start.mjs [scenario] [--auto | --record]

Available scenarios: ${scenarios.map(p=>p.id).join(', ')} (default: ${defaultScenario.id})

  No switch      Explore the demo manually. Quit the browser or press Ctrl+C.
  --auto         Play the walkthrough and close the demo.
  --record       Play, save a silent 1920 × 1080 movie, then close the demo.
  -h, --help     Show this help without opening Chrome.

Examples:
  node demo/start.mjs
  node demo/start.mjs --record
  node demo/start.mjs gmail --auto
  node demo/start.mjs gmail --record
  node demo/start.mjs outlook --record
  node demo/start.mjs yahoo --record
  node demo/start.mjs proton --record
  node demo/start.mjs spamcop --record

Movies: demo/recordings/<scenario>-001.mov, -002.mov, ...
Each scenario has its own sequence. Recording requires macOS screen capture access.
Playback moves your pointer. API checks and reports are simulated.`;

export function parseArgs(args){
  let scenario,mode;
  for(const arg of args){
    if(arg==='--help'||arg==='-h')return {showHelp:true};
    if(arg==='--auto'||arg==='--record'){
      if(mode)throw Error('Choose only one playback mode.');
      mode=arg;
    }else{
      if(arg.startsWith('-'))throw Error('Unknown option '+arg);
      if(scenario)throw Error('Choose one scenario per run.');
      scenario=scenarios.find(p=>p.id===arg.toLowerCase());
      if(!scenario)throw Error('Unknown scenario '+arg);
    }
  }
  return {scenario:scenario??defaultScenario,mode};
}
