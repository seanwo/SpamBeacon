// Runs in the disposable setup page. Keep the YouTube artwork itself unchanged.
export async function renderReadme(source,thumbnail){
  const image=new Image();
  image.src=source;
  await image.decode();
  const canvas=document.createElement('canvas');
  canvas.width=image.width;
  canvas.height=image.height+(thumbnail?0:64);
  const ctx=canvas.getContext('2d');
  if(thumbnail){
    ctx.drawImage(image,0,0);
    const padding=46;
    ctx.translate(canvas.width-100-padding,canvas.height-70-padding);
    ctx.fillStyle='#ff0033';
    ctx.beginPath();
    ctx.roundRect(-100,-70,200,140,34);
    ctx.fill();
    ctx.fillStyle='white';
    ctx.fill(new Path2D('M-23 -37 L41 0 L-23 37 Z'));
  }else{
    // Match the Mac popup at 2x, with transparent corners on light and dark pages.
    ctx.scale(2,2);
    ctx.beginPath();
    ctx.roundRect(0,0,520,775,16);
    ctx.clip();
    ctx.fillStyle='#252525';
    ctx.fillRect(0,0,520,32);
    for(const [i,color] of ['#ff5f57','#febc2e','#28c840'].entries()){
      ctx.fillStyle=color;
      ctx.beginPath();
      ctx.arc(16+i*23,16,7,0,2*Math.PI);
      ctx.fill();
    }
    ctx.fillStyle='#aaa';
    ctx.font='bold 13px system-ui';
    ctx.fillText('SpamBeacon',84,21);
    ctx.drawImage(image,0,32,520,743);
  }
  return canvas.toDataURL('image/webp',1);
}
