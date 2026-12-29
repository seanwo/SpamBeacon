import {execFileSync} from 'node:child_process';
import {lstatSync} from 'node:fs';
import {basename,join} from 'node:path';
import {fps} from './plan.mjs';

const clock='settb=1/'+fps+',setpts=N,setsar=1';
const rate='fps='+fps+':start_time=0';
const seconds=frames=>(frames/fps).toFixed(6);

export function soundtrack({musicFile,musicGainDb=-6},folder){
  if(musicFile==null)return null;
  if(typeof musicFile!=='string'||!musicFile||basename(musicFile)!==musicFile||!Number.isFinite(musicGainDb))
    throw Error('Invalid music filename or gain in video edit list.');
  const file=join(folder,musicFile);
  if(!lstatSync(file,{throwIfNoEntry:false})?.isFile())
    throw Error('Missing local music file '+file+'. Supply the file or set musicFile to null for silent video.');
  const duration=Number(execFileSync('ffprobe',['-v','error','-select_streams','a:0',
    '-show_entries','stream=duration','-of','csv=p=0',file],{encoding:'utf8'}));
  if(!Number.isFinite(duration)||duration<=0)throw Error('Cannot determine music duration for '+file);
  return {file,duration,gain:musicGainDb};
}

function addMusic(args,filters,index,{file,duration,gain},length){
  const overlap=Math.min(3,duration/4);
  const copies=1+Math.ceil(Math.max(0,length-duration)/(duration-overlap));
  let source='['+index+':a:0]';
  args.push('-i',file);
  for(let i=1;i<copies;i++){
    args.push('-i',file);
    const next='[loop'+i+']';
    filters.push(source+'['+(index+i)+':a:0]acrossfade=d='+overlap+next);
    source=next;
  }
  const fade=Math.min(3,length/2);
  filters.push(source+'aresample=48000,apad,atrim=duration='+length+',volume='+gain+'dB,'+
    'afade=t=in:d='+Math.min(1,fade)+',afade=t=out:st='+(length-fade)+':d='+fade+'[music]');
}

export function ffmpegArgs({scenes,total,fades},art,output,music){
  const args=['-hide_banner','-loglevel','error','-stats','-nostdin','-filter_complex_threads','4'];
  const filters=[];
  let inputs=0;
  function filter(source,command){
    const label='[v'+filters.length+']';
    filters.push(source+command+label);
    return label;
  }
  function input(file,image=false){
    if(image)args.push('-framerate',String(fps));
    args.push('-threads','1','-i',file);
    return '['+(inputs++)+':v]';
  }
  function still(image,frames,format){
    const source=input(join(art,image),true);
    return filter(source,'scale=out_color_matrix=bt709,format='+format+',tpad=stop_mode=clone:stop='+(frames-1)+','+clock);
  }
  function clipStream(clip){
    if(clip.image)return still(clip.image,clip.frames,'yuv444p');
    // Sample before trimming to retain static frames across sparse macOS capture timestamps.
    const start=Math.round(clip.start*fps);
    const length=Math.min(clip.frames,Math.max(1,Math.round(clip.length*fps)));
    return filter(input(clip.file),rate+',trim=start_frame='+start+':end_frame='+(start+length)+
      ',tpad=stop_mode=clone:stop='+clip.frames+',trim=end_frame='+clip.frames+',format=yuv444p,'+clock);
  }
  function concatenate(streams){
    return streams.length===1?streams[0]:filter(streams.join(''),'concat=n='+streams.length+',fps='+fps+','+clock);
  }
  function addOverlay(base,{image,offset,length}){
    let layer=still(image,length,'yuva444p');
    const n=fades.overlay;
    if(n)layer=filter(layer,'fade=in:alpha=1:n='+n+',fade=out:alpha=1:s='+(length-n)+':n='+n);
    layer=filter(layer,'setpts=PTS+'+offset);
    return filter(base+layer,'overlay=format=yuv444:eof_action=pass:repeatlast=0,'+clock);
  }
  let video;
  for(const scene of scenes){
    const body=concatenate(scene.clips.map(clipStream));
    const current=scene.overlays.reduce(addOverlay,body);
    if(!video)video=scene.fade?filter(current,'fade=in:n='+scene.fade):current;
    else if(!scene.fade)video=concatenate([video,current]);
    else{
      // Extend the outgoing frame so the dissolve consumes no extra timeline.
      const held=filter(video,'tpad=stop_mode=clone:stop='+(scene.fade+1));
      video=filter(held+current,'xfade=transition=fade:duration='+seconds(scene.fade)+':offset='+seconds(scene.start));
    }
  }
  if(fades.end)video=filter(video,'fade=out:s='+(total-fades.end-1)+':n='+fades.end);
  if(music)addMusic(args,filters,inputs,music,total/fps);
  args.push('-filter_complex',filters.join(';'),'-map',video);
  if(music)args.push('-map','[music]','-c:a','aac','-b:a','192k','-ac','2');
  else args.push('-an');
  args.push('-t',seconds(total),
    '-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-colorspace','bt709',
    '-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',output);
  return args;
}

export function encode(plan,art,output,music){
  execFileSync('ffmpeg',ffmpegArgs(plan,art,output,music),{stdio:'inherit'});
  const {streams}=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',output]));
  const [video,audio]=streams;
  if(music&&(audio?.codec_name!=='aac'||audio.channels!==2||!(Math.abs(Number(audio.duration)-plan.total/fps)<0.03)))
    throw Error('Unexpected soundtrack format or duration for '+output);
  if(streams.length!==(music?2:1)||video.codec_name!=='h264'||video.width!==1920||video.height!==1080||
    Number(video.nb_frames)!==plan.total||Math.abs(Number(video.duration)-plan.total/fps)>0.001)
    throw Error('Unexpected encoded format or frame count for '+output);
}
