import {lstatSync,readdirSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline';

const root=fileURLToPath(new URL('.',import.meta.url));

export function cleanupArgs(args){
  if(!args.includes('--clean'))throw Error('Cleanup requires --clean.');
  if(new Set(args).size!==args.length)throw Error('Duplicate cleanup argument.');
  return {
    dryRun:args.includes('--dry-run'),
    scope:args.filter(arg=>arg!=='--clean'&&arg!=='--dry-run')
  };
}

// Only touch regular files under the demo directory, including when a parent is a symlink.
function regularPath(name,directory=false){
  let path=root;
  const parts=name.split('/');
  for(const [index,part] of parts.entries()){
    if(!part||part==='.'||part==='..')throw Error('Invalid cleanup path.');
    path=join(path,part);
    const stat=lstatSync(path,{throwIfNoEntry:false});
    if(!stat)return false;
    if(stat.isSymbolicLink())throw Error('Refusing to follow a symbolic link at '+path);
    if(directory||index<parts.length-1){
      if(!stat.isDirectory())throw Error('Expected a directory at '+path);
    }else if(!stat.isFile())throw Error('Expected a file at '+path);
  }
  return true;
}

export function recordingFiles(ids){
  if(!regularPath('recordings',true))return [];
  return readdirSync(join(root,'recordings')).filter(name=>{
    const match=/^([a-z0-9]+)-[0-9]{3,}\.(mov|json)$/.exec(name);
    return match&&ids.includes(match[1]);
  }).map(name=>'recordings/'+name);
}

async function confirmRecordings(){
  const lines=createInterface({input:process.stdin,output:process.stdout});
  try{
    console.log('Type DELETE to delete the listed recordings and markers. Anything else cancels.');
    for await(const line of lines)return line==='DELETE';
    return false;
  }finally{lines.close()}
}

export async function clean(names,dryRun){
  const files=names.filter(name=>regularPath(name));
  if(!files.length)return console.log('No matching files.');
  for(const file of files)console.log(dryRun?'Would delete':'Selected','demo/'+file);
  if(dryRun)return;
  if(files.some(file=>file.startsWith('recordings/'))&&!await confirmRecordings())
    return console.log('Cancelled.');
  for(const file of files){
    if(regularPath(file))unlinkSync(join(root,file));
  }
  console.log('Deleted',files.length,'files.');
}
