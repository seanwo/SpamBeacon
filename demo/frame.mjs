import {until} from './chrome.mjs';

// Native Chrome view bounds are relative to the parent. Names can span lines.
export function toolbarIcon(tree,frame){
  const stack=[];
  for(const row of tree.split(/\n(?=\+*id=\d+)/)){
    const node=row.match(/^(\+*)id=\d+/);
    if(!node)continue;
    const depth=node[1].length;
    while(stack.length&&stack.at(-1).depth>=depth)stack.pop();
    const bounds=row.match(/\((-?\d+), (-?\d+)\)-\((\d+), (\d+)\)/);
    if(!bounds)continue;
    const [,dx,dy,w,h]=bounds.map(Number);
    const x=(stack.at(-1)?.x??frame.left)+dx;
    const y=(stack.at(-1)?.y??frame.top)+dy;
    stack.push({x,y,depth});
    if(row.includes('class_name=ToolbarActionView name=SpamBeacon Demo')&&w&&h){
      return {x:Math.round(x+w/2),y:Math.round(y+h/2)};
    }
  }
  throw Error('Cannot locate the SpamBeacon icon.');
}

export async function recordingFrame(inbox){
  const screen=await inbox.evaluate('({left:screen.availLeft,top:screen.availTop,width:screen.availWidth,height:screen.availHeight})');
  const unit=Math.min(120,Math.floor(screen.width/16),Math.floor(screen.height/9));
  const width=16*unit,height=9*unit;
  const left=screen.left+Math.floor((screen.width-width)/2);
  const top=screen.top+Math.floor((screen.height-height)/2);
  await inbox.setBounds({left,top,width,height});
  const frame=await until(()=>inbox.evaluate(`outerWidth===${width}&&outerHeight===${height}&&
    ({left:screenX,top:screenY,width:outerWidth,height:outerHeight,contentTop:screenY+outerHeight-innerHeight})`),'16:9 browser frame');
  console.log('Recording frame',frame);
  return frame;
}

export async function centerReview(review,frame){
  const {width,height}=await review.evaluate('({width:outerWidth,height:outerHeight})');
  const left=frame.left+Math.round((frame.width-width)/2);
  const top=frame.top+Math.max(0,Math.round((frame.height-height)/2));
  await review.setBounds({left,top});
  console.log('Review window',await review.evaluate('[outerWidth,outerHeight,screenX,screenY]'));
}
