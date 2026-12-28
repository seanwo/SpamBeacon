import {spawn} from 'node:child_process';
import {existsSync,globSync} from 'node:fs';
import {homedir} from 'node:os';
import {prepareRecorder} from './record.mjs';
import {play} from './play.mjs';
import {compilePointer} from './motion.mjs';
import {prepareDemo} from './prepare.mjs';
import {parseArgs,help} from './cli.mjs';

let options;
try{options=parseArgs(process.argv.slice(2))}
catch(error){
  console.error(error.message+'\n\n'+help);
  process.exit(1);
}
if(options.showHelp){
  console.log(help);
  process.exit(0);
}
const {scenario,mode}=options;
const recording=mode==='--record';
const playback=!!mode;
const pattern=homedir()+'/Library/Caches/ms-playwright/chromium-*/chrome-*/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const chrome=process.env.DEMO_CHROME||globSync(pattern).sort().at(-1);
if(!chrome||!existsSync(chrome))throw Error('Set DEMO_CHROME to the Chrome for Testing executable.');
if(recording)prepareRecorder();
const demo=await prepareDemo(scenario);
const helper=demo.profile+'/pointer';
if(playback){
  try{compilePointer(helper)}catch(error){demo.close();throw error}
  demo.args.push('--remote-debugging-pipe','--enable-unsafe-extension-debugging');
}
const browser=spawn(chrome,[...demo.args,'--user-data-dir='+demo.profile,demo.url],{
  stdio:playback?['ignore','ignore','ignore','pipe','pipe']:'ignore'
});
const stop=()=>browser.kill('SIGTERM');
process.once('SIGINT',stop);
process.once('SIGTERM',stop);
browser.once('error',error=>{console.error(error.message);process.exitCode=1});
browser.once('close',code=>{
  demo.close();
  if(code)process.exitCode=code;
});
if(playback){
  try{
    await play(browser,demo,helper,recording);
  }catch(error){
    if(browser.exitCode===null&&!browser.killed){
      console.error('Playback stopped.',error.message);
      process.exitCode=1;
    }
  }finally{
    if(browser.exitCode===null&&!browser.killed)stop();
  }
}else{
  console.log(scenario.instructions);
  console.log('Quit the demo browser or press Ctrl+C here to end the session.');
}
