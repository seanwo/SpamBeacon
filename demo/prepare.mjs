import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const demo=fileURLToPath(new URL('.',import.meta.url));
const source=join(demo,'..','extension');
const host='127.0.0.1';

function mailbox(directory,extension,scenario){
  const types={'.html':'text/html','.css':'text/css','.js':'text/javascript'};
  const files=new Map();
  for(const name of readdirSync(directory)){
    const type=types[extname(name)];
    if(type)files.set('/'+name,{type,body:readFileSync(join(directory,name))});
  }
  return createServer((req,res)=>{
    const local=host+':'+req.socket.localPort;
    if(scenario.exportMessage && req.method==='POST' && req.url==='/save' &&
       req.headers.host===local && req.headers.origin==='http://'+local){
      // Only the fixed fictional message can be saved, inside this run’s temporary folder.
      try{
        writeFileSync(join(extension,'email.eml'),scenario.exportMessage);
        res.writeHead(204).end();
      }catch{res.writeHead(500).end()}
      return;
    }
    const file=files.get(req.url.split('?')[0]);
    if(req.method!=='GET'||req.headers.host!==local||!file){
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200,{'Content-Type':file.type+'; charset=utf-8','Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'});
    res.end(file.body);
  });
}

// Keep the production toolbar and reuse logic. Change only the temporary worker's popup creation.
function positionDemoPopup(target){
  const path=join(target,'worker.js');
  const worker=readFileSync(path,'utf8');
  const create='chrome.windows.create(';
  if(worker.split(create).length!==2)throw Error('Unexpected review window creation in worker.js');
  writeFileSync(path,"importScripts('popup.js');\n"+worker.replace(create,'openDemoPopup(tab.windowId,'));
}

function buildExtension(target,scenario,originalURL,marketing){
  mkdirSync(target);
  const aliases={'webmail.mjs':'readers.mjs','services.mjs':'registry.mjs'};
  for(const name of readdirSync(source)){
    if(!/\.(png|css|js|mjs)$/.test(name))continue;
    copyFileSync(join(source,name),join(target,aliases[name]??name));
  }
  for(const name of readdirSync(join(demo,'overrides'))){
    copyFileSync(join(demo,'overrides',name),join(target,name));
  }
  positionDemoPopup(target);
  if(scenario.id==='spamcop'){
    mkdirSync(join(target,'spamcop'));
    for(const name of ['spamcop.html','spamcop.css','simulation.mjs','message.mjs','tab.mjs'])
      copyFileSync(join(demo,'spamcop',name),join(target,'spamcop',name));
  }
  if(scenario.exportMessage){
    for(const name of ['picker.mjs','finder.css'])
      copyFileSync(join(demo,scenario.id,name),join(target,name));
  }
  const targetInfo={id:scenario.id,messages:scenario.messages,firstUse:scenario.firstUse,filePicker:!!scenario.exportMessage,pathPattern:scenario.pathPattern,originalURL};
  writeFileSync(join(target,'origin.mjs'),'export const target='+JSON.stringify(targetInfo)+';\n');
  const html=readFileSync(join(source,'report.html'),'utf8');
  if(!html.includes('src="report.mjs"'))throw Error('Unexpected review page entry point');
  writeFileSync(join(target,'report.html'),html.replace('src="report.mjs"','src="demo.mjs"'));
  const {manifest_version,version,author,icons,background,minimum_chrome_version}=
    JSON.parse(readFileSync(join(source,'manifest.json')));
  const connections=scenario.exportMessage?"'self'":"'none'";
  const manifest={
    manifest_version,version:marketing?'1.0.0':version,author,icons,background,minimum_chrome_version,
    name:'SpamBeacon Demo',description:'Local fictional mailbox. No live reporting.',
    action:{default_title:'SpamBeacon Demo — Capture'},
    permissions:['activeTab','scripting','storage'],
    content_security_policy:{extension_pages:"default-src 'self'; object-src 'none'; connect-src " + connections + "; base-uri 'none'; form-action 'none'"}
  };
  writeFileSync(join(target,'manifest.json'),JSON.stringify(manifest,null,2));
}

// Chromium derives the unpacked extension ID from its canonical directory.
function pinAction(profile,extension){
  const id=createHash('sha256').update(extension).digest('hex').slice(0,32)
    .replace(/./g,n=>String.fromCharCode(97+parseInt(n,16)));
  const dir=join(profile,'Default');
  mkdirSync(dir,{recursive:true});
  writeFileSync(join(dir,'Preferences'),JSON.stringify({extensions:{pinned_extensions:[id]}}));
}

export async function prepareDemo(scenario,{marketing=false}={}){
  const root=mkdtempSync(join(realpathSync(tmpdir()),'spambeacon-demo-'));
  const profile=join(root,'profile'),extension=join(root,'extension');
  const server=mailbox(join(demo,scenario.background??scenario.id),extension,scenario);
  function close(){
    server.close();
    server.closeAllConnections();
    rmSync(root,{recursive:true,force:true,maxRetries:3,retryDelay:100});
  }
  try{
    await new Promise((resolve,reject)=>server.once('error',reject).listen(0,host,resolve));
    const origin='http://'+host+':'+server.address().port;
    const originalURL=scenario.originalPath?origin+scenario.originalPath:null;
    buildExtension(extension,scenario,originalURL,marketing);
    pinAction(profile,extension);
    const args=['--use-mock-keychain','--no-first-run','--no-default-browser-check','--disable-infobars',
      '--disable-background-networking','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--disable-extensions-except='+extension,'--load-extension='+extension];
    const url=origin+'/index.html';
    const tabs=[url];
    if(scenario.startTab)tabs.push(new URL(scenario.startTab,url).href);
    return {profile,extension,args,scenario,originalURL,url,tabs,close};
  }catch(error){close();throw error}
}
