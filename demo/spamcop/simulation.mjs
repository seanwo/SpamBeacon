import {original,recipient,ip,body,sender,subject} from './message.mjs';

const $=id=>document.getElementById(id);
for(const node of document.querySelectorAll('.recipient'))node.textContent=recipient;
for(const node of document.querySelectorAll('.ip'))node.textContent=ip;
$('spam').value=original;
$('full').textContent=original;
$('snippet').textContent='From: '+sender+' ('+subject+')\n Content-Type: text/plain; charset=UTF-8\n '+body;

function show(id){
  for(const section of document.querySelectorAll('section'))section.hidden=section.id!==id;
  window.scrollTo(0,0);
}
function clear(){
  $('spam').value='';
  $('process').disabled=true;
  $('technical').checked=false;
}
$('clear').onclick=clear;
$('process').onclick=()=>{
  if($('spam').value!==original)return;
  show('delay');
  setTimeout(()=>{
    document.querySelector('details').open=$('technical').checked;
    show('review');
  },7000);
};
$('include').onchange=()=>{
  $('send').disabled=$('preview').disabled=!$('include').checked;
  $('previewText').hidden=true;
};
$('notesLink').onclick=()=>$('comments').focus();
$('return').onclick=()=>window.scrollTo(0,0);
$('preview').onclick=()=>{
  $('previewText').textContent=['To: '+recipient,subject,$('notes').value,$('comments').value].join('\n');
  $('previewText').hidden=!$('previewText').hidden;
};
$('cancel').onclick=()=>show('entry');
$('send').onclick=()=>{
  if(!$('include').checked)return;
  clear();
  $('news').hidden=true;
  $('result').hidden=false;
  show('entry');
};
