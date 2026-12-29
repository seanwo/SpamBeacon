import {spawn,execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';
import {until} from './chrome.mjs';

export function compilePointer(path){
  const source=fileURLToPath(new URL('./pointer.c',import.meta.url));
  execFileSync('clang',[source,'-framework','ApplicationServices','-o',path]);
}

const vary=(min,max)=>min+Math.random()*(max-min);
export const pause=ms=>sleep(ms*vary(.94,1.06));

export function pointer(path){
  const helper=spawn(path,[],{stdio:['pipe','pipe','inherit']});
  async function position(){
    if(helper.stdin.writableEnded||helper.exitCode!==null)throw Error('Pointer helper stopped');
    const data=once(helper.stdout,'data',{signal:AbortSignal.timeout(1500)});
    helper.stdin.write('?\n');
    const [x,y]=String((await data)[0]).trim().split(' ').map(Number);
    return {x,y};
  }
  async function move(end,page,frame){
    const start=await position();
    const dx=end.x-start.x,dy=end.y-start.y;
    const distance=Math.hypot(dx,dy);
    if(distance<2)return;
    const bend=vary(.045,.105)*(Math.random()<.5?-1:1);
    const duration=(255+20*Math.sqrt(distance))*vary(.93,1.09);
    const began=performance.now();
    for(;;){
      if(helper.stdin.writableEnded||helper.exitCode!==null)throw Error('Pointer helper stopped');
      const t=Math.min(1,(performance.now()-began)/duration);
      // Minimum-jerk speed profile with a shallow, slightly asymmetric arc.
      const u=t*t*t*(10+t*(-15+6*t));
      const curve=bend*4*u*(1-u)*(1.2-.4*u);
      const x=Math.round(start.x+dx*u-dy*curve);
      const y=Math.round(start.y+dy*u+dx*curve);
      helper.stdin.write(x+' '+y+'\n');
      if(page&&x>=frame.left&&y>=frame.top&&x<frame.right&&y<frame.bottom){
        await page.mouse({type:'mouseMoved',x:x-frame.left,y:y-frame.top});
      }
      if(t===1)break;
      await sleep(12);
    }
    await pause(vary(145,265));
    const actual=await position();
    if(Math.hypot(actual.x-end.x,actual.y-end.y)>6)
      throw Error('Pointer moved off target. Keep the mouse still during playback.');
  }
  async function hover(page,selector){
    const query=JSON.stringify(selector);
    const rect=await until(()=>page.evaluate(`(()=>{
      const el=document.querySelector(${query});
      if(!el||el.disabled||!el.getClientRects().length)return;
      el.scrollIntoView({block:'nearest',inline:'nearest'});
      const {x,y,width,height}=el.getBoundingClientRect();
      const top=screenY+outerHeight-innerHeight;
      return {x,y,width,height,left:screenX,top,right:screenX+innerWidth,bottom:top+innerHeight};
    })()`),selector);
    const x=Math.round(rect.x+rect.width*vary(.39,.57));
    const y=Math.round(rect.y+rect.height*vary(.43,.57));
    await move({x:x+rect.left,y:y+rect.top},page,rect);
    if(!await page.evaluate(`document.querySelector(${query})?.contains(document.elementFromPoint(${x},${y}))`))
      throw Error('Control moved or obscured '+selector);
    return {x,y};
  }
  async function click(page,selector){
    const event={...await hover(page,selector),button:'left',clickCount:1};
    await page.mouse({...event,type:'mousePressed',buttons:1});
    await sleep(vary(76,119));
    await page.mouse({...event,type:'mouseReleased',buttons:0});
  }
  return {position,move,hover,click,close:()=>{if(!helper.stdin.writableEnded)helper.stdin.end()}};
}
