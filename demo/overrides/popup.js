// Supply the final coordinates before Chrome paints the first frame.
async function openDemoPopup(windowId,options){
  const parent=await chrome.windows.get(windowId);
  const left=parent.left+Math.round((parent.width-options.width)/2);
  const top=parent.top+Math.max(0,Math.round((parent.height-options.height)/2));
  return chrome.windows.create({...options,left,top});
}
