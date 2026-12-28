import {messageSizeLabel} from './limits.mjs';
import {webmailProviders} from './webmail.mjs';
import {readFile} from './core.mjs';
import {captureControls} from './capture.mjs';

// Every input uses the same queue insertion and duplicate check.
export function ingestionControls($,{ui,add,messages,onImportChange}){
  for(const provider of webmailProviders)$(provider.id+'Name').textContent=provider.name;
  $('fileLimit').textContent=messageSizeLabel;
  $('importLimit').textContent=messageSizeLabel;
  const {ingestionResult}=messages;
  let imports=0;

  function panel(button,section,open){
    $(section).hidden = !open;
    $(button).setAttribute('aria-expanded',String(open));
  }

  function ingest(raw,input='paste'){
    try{
      const result=add(raw,input);
      ingestionResult({[result]:1});
      return true;
    }catch(e){
      ingestionResult({},[e]);
      return false;
    }
  }
  const {capture}=captureControls($,raw=>ingest(raw,'capture'),messages,ui);

  function pastePanel(open){
    panel('pasteToggle','pastePanel',open);
    if(open){
      panel('fileToggle','filePanel',false);
      $('paste').focus();
    }
  }
  $('pasteToggle').onclick = () => $('pastePanel').hidden?pastePanel(true):closePaste();
  $('paste').onkeydown=e=>{
    // The panel follows the whole toolbar in the tab order.
    if(e.key!=='Tab'||!e.shiftKey||e.ctrlKey||e.altKey||e.metaKey)return;
    e.preventDefault();
    $('pasteToggle').focus();
  };
  $('fileToggle').onclick = () => {
    pastePanel(false);
    panel('fileToggle','filePanel',$('filePanel').hidden);
  };
  function clearPaste(){ $('paste').value='' }
  function closePaste(){
    clearPaste();
    pastePanel(false);
    $('pasteToggle').focus();
  }
  document.onpaste = e => {
    const inPanel=e.target===$('paste');
    if($('review').hidden||(!inPanel&&e.target?.closest?.('input,textarea,[contenteditable],dialog')))return;
    const text=e.clipboardData?.getData('text/plain');
    if(!text)return;
    e.preventDefault();
    const accepted=ingest(text);
    if(!inPanel)return;
    if(accepted)closePaste();
    else{
      clearPaste();
      $('paste').focus();
    }
  };

  $('choose').onclick = () => $('files').click();
  async function load(files){
    if(!files.length)return;
    imports++;
    onImportChange();
    const counts={added:0,duplicate:0},errors=[];
    try{
      for(const file of files){
        try{counts[add(await readFile(file),'file')]++}
        catch(e){errors.push(e)}
      }
      if(!errors.length)panel('fileToggle','filePanel',false);
      ingestionResult(counts,errors);
    }finally{imports--;onImportChange()}
  }
  $('files').onchange = () => {
    const files=Array.from($('files').files);
    $('files').value='';
    return load(files);
  };
  function drag(over){
    $('drop').classList.toggle('over',over);
    $('fileToggle').classList.toggle('over',over);
  }
  document.ondragover = e => {e.preventDefault();drag(!$('review').hidden)};
  document.ondragleave = () => drag(false);
  document.ondrop = e => {e.preventDefault();drag(false);if(!$('review').hidden)return load(Array.from(e.dataTransfer.files))};

  return {
    capture,clearPaste,
    get importing(){return imports>0}
  };
}
