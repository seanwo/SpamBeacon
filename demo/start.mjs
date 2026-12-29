import {clean,recordingFiles} from './clean.mjs';
import {spawn} from 'node:child_process';
import {chromeExecutable,connect} from './chrome.mjs';
import {prepareRecorder} from './record.mjs';
import {play} from './play.mjs';
import {compilePointer} from './motion.mjs';
import {prepareDemo} from './prepare.mjs';
import {parseArgs,help,runScenarios} from './cli.mjs';

let options;
try{
  options=parseArgs(process.argv.slice(2));
  if(options.mode==='--clean'){
    await clean(recordingFiles(options.ids),options.dryRun);
    process.exit(0);
  }
}
catch(error){
  console.error(error.message+'\n\n'+help);
  process.exit(1);
}
if(options.showHelp){
  console.log(help);
  process.exit(0);
}
const {mode}=options;
const recording=mode==='--record';
const playback=!!mode;
const chrome=chromeExecutable();
if(recording)prepareRecorder();
try{
  await runScenarios(options,runScenario);
}catch(error){
  console.error('Demo stopped.',error.message);
  process.exitCode=1;
}

async function runScenario(scenario){
  const demo=await prepareDemo(scenario,{marketing:recording});
  try{
    const helper=demo.profile+'/pointer';
    const usePipe=playback||!!scenario.startTab;
    if(usePipe)demo.args.push('--remote-debugging-pipe');
    if(playback){
      compilePointer(helper);
      demo.args.push('--enable-unsafe-extension-debugging');
    }
    const browser=spawn(chrome,[...demo.args,'--user-data-dir='+demo.profile,...demo.tabs],{
      stdio:usePipe?['ignore','ignore','ignore','pipe','pipe']:'ignore'
    });
    await runBrowser(browser,demo,helper);
  }finally{demo.close()}
}

async function runBrowser(browser,demo,helper){
  let interrupted=false,launchError;
  const closed=new Promise(resolve=>browser.once('close',resolve));
  browser.once('error',error=>{launchError=error});
  const stop=()=>{
    interrupted=true;
    browser.kill('SIGTERM');
  };
  process.once('SIGINT',stop);
  process.once('SIGTERM',stop);
  try{
    if(playback)await play(browser,demo,helper,recording);
    else{
      if(demo.scenario.startTab)await demo.scenario.beforePlayback({chrome:connect(browser),url:demo.url});
      console.log(demo.scenario.instructions);
      console.log('Quit the demo browser or press Ctrl+C here to end the session.');
    }
  }finally{
    if(browser.exitCode===null&&!browser.killed)browser.kill('SIGTERM');
    await closed;
    process.off('SIGINT',stop);
    process.off('SIGTERM',stop);
  }
  if(launchError)throw launchError;
  if(interrupted&&playback)throw Error('Playback interrupted.');
  if(browser.exitCode)throw Error('Chrome exited with code '+browser.exitCode);
}
