import {visibleSource,webmailTarget} from '../extension/webmail.mjs';
import {messageMaxBytes} from '../extension/limits.mjs';
import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import {capturePatterns,inspect,readFile} from '../extension/core.mjs';
import {foldedMessage as raw,message} from './helpers/messages.mjs';

test('keeps message verbatim and unfolds summary',async()=>{
 assert.equal(inspect(raw).subject,'Example continued');
 assert.equal(await readFile(new File([raw],'demo.eml')),raw);
 assert.throws(()=>inspect('Hello world'));
 assert.throws(()=>inspect(raw.split('\r\n\r\n')[0]));
 assert.throws(()=>inspect(raw+'é'.repeat(75000)),{message:'Message exceeds the 150 KB limit.'});
 await assert.rejects(readFile(new File([raw],'demo.msg')),{message:'Select an .eml file.'});
 await assert.rejects(readFile(new File(['x'.repeat(150001)],'large.eml')),{message:'Message exceeds the 150 KB limit.'});
 await assert.rejects(readFile({name:'demo.eml',size:1,arrayBuffer:async()=>{throw Error('read failed')}}),{message:'Unable to read this file.'});
 await assert.rejects(readFile(new File([new Uint8Array([255])],'demo.eml')),{message:'Select a UTF-8 .eml file.'});
});
const encoded=text=>'=?UTF-8?B?'+Buffer.from(text).toString('base64')+'?=';

test('decodes UTF-8 Base64 for both labels without changing the original or size',()=>{
 const original=message(encoded('Updates for 東京 ✨'),encoded('André López')+' <test@example.invalid>');
 const row=inspect(original);
 assert.equal(row.subject,'Updates for 東京 ✨');
 assert.equal(row.from,'André López <test@example.invalid>');
 assert.equal(row.raw,original);
 assert.equal(row.bytes,Buffer.byteLength(original));
});
test('joins adjacent encoded words across folded lines and preserves plain text',()=>{
 const title='Re: =?utf-8?q?Caf=c3=a9_?=\r\n\t'+encoded('☕')+'  =?UTF-8?Q?=5F=3F?= today';
 assert.equal(inspect(message(title)).subject,'Re: Café ☕_? today');
 assert.equal(inspect(message('=?ISO-8859-1?Q?Ol=E1_mundo?=')).subject,'Olá mundo');
 assert.equal(inspect(message('=?windows-1252?B?gA==?=')).subject,'€');
});
test('malformed words remain literal without hiding adjacent valid words',()=>{
 for(const bad of ['=?unknown-charset?Q?Hi?=','=?UTF-8?Q?bad=ZZ?=','=?UTF-8?B?!!!?=',
   '=?UTF-8?B?/w==?=','=?UTF-8?Q?bad=F?=','=?UTF-8?B?unfinished']){
   const title=encoded('One')+' '+bad+' '+encoded('Two');
   assert.equal(inspect(message(title)).subject,'One '+bad+' Two');
 }
});
test('filters control characters after decoding and keeps literal addresses',()=>{
 const name='=?UTF-8?Q?Test=E2=80=AE_Team?=';
 const row=inspect(message(encoded('A\u202eB\nC\u2069'),name+' <test@example.invalid>'));
 assert.equal(row.subject,'AB C');
 assert.equal(row.from,'Test Team <test@example.invalid>');
 const address='=?UTF-8?Q?user?=@example.invalid';
 assert.equal(inspect(message('Plain text',address)).from,address);
 assert.equal(inspect(message('')).subject,'(No subject)');
});
test('limits decoded labels without breaking emoji or dropping the sender address',()=>{
 const long=Array(7).fill(encoded('a'.repeat(30))).join(' ');
 const row=inspect(message(long+' '+encoded('123456789😀'),long+' '+long+' <test@example.invalid>'));
 assert.equal(row.subject,'a'.repeat(210)+'123456789');
 assert.ok(row.from.length<=220);
 assert.ok(row.from.endsWith(' <test@example.invalid>'));
});

function simulateSource({selection,origin='https://outlook.live.com',search='',nodes=[],activeElement=null,dialogs=[]}={}){
 global.location={origin,search};
 global.document={getSelection:()=>selection,activeElement,querySelectorAll:selector=>{
  if(origin==='https://mail.google.com'){
   const selectors=selector.split(',').map(s=>s.trim());
   return nodes.filter(node=>selectors.includes(node.tagName?.toLowerCase())||node.id&&selectors.includes('#'+node.id));
  }
  return selector.startsWith('[role=')?dialogs:nodes;
 }};
 return visibleSource(webmailTarget(origin),messageMaxBytes,capturePatterns);
}
test('capture rejects stale origins and invalid reader settings before accessing the DOM',()=>{
 const origin='https://mail.google.com';
 const target=webmailTarget(origin);
 global.location={origin};
 global.document={get activeElement(){assert.fail('read page before validation')}};
 for(const limit of [undefined,NaN,0,-1,1.5])assert.deepEqual(visibleSource(target,limit,capturePatterns),{});
 assert.deepEqual(visibleSource({id:'unknown',origin},messageMaxBytes,capturePatterns),{});
 assert.deepEqual(visibleSource(webmailTarget('https://outlook.live.com'),messageMaxBytes,capturePatterns),{});
});
test('automatic capture skips hidden text and requires a supported source view',()=>{
 const origin='https://mail.google.com';
 const hidden={tagName:'PRE',getClientRects:()=>[],textContent:raw+' hidden'};
 const nodes=[hidden,{tagName:'PRE',getClientRects:()=>[1],textContent:raw}];
 assert.equal(simulateSource({nodes,origin,search:'?view=om'}).raw,raw);
 assert.deepEqual(simulateSource({nodes,origin}),{});
 assert.equal(simulateSource({nodes,origin,selection:raw+' selected'}).raw,raw+' selected');
 assert.equal(simulateSource({nodes}).raw,raw);
 assert.deepEqual(simulateSource({nodes,origin:'https://example.invalid'}),{});
});
test('Gmail Show original finds each supported source element and skips unrelated text',()=>{
 const page={origin:'https://mail.google.com',search:'?view=om'};
 const other={tagName:'DIV',getClientRects:()=>[1],textContent:raw+' unrelated'};
 assert.deepEqual(simulateSource({...page,nodes:[other]}),{});
 for(const node of [
  {tagName:'DIV',id:'raw_message_text',textContent:raw},
  {tagName:'PRE',textContent:raw},
  {tagName:'TEXTAREA',value:raw}
 ]){
  const nodes=[other,{...node,getClientRects:()=>[1]}];
  assert.deepEqual(simulateSource({...page,nodes}),{raw});
 }
});
test('Outlook ignores editable dialogs and hidden frames, and reads visible source textareas',()=>{
 const node={getClientRects:()=>[1],textContent:raw};
 const draft={getClientRects:()=>[1],querySelector:()=>true,querySelectorAll:()=>[node]};
 const hidden={getClientRects:()=>[],contentDocument:{body:node}};
 const dialog={getClientRects:()=>[1],querySelectorAll:q=>q==='iframe'?[hidden]:[]};
 assert.deepEqual(simulateSource({dialogs:[draft,dialog]}),{});
 const box={tagName:'TEXTAREA',getClientRects:()=>[1],value:raw};
 assert.deepEqual(simulateSource({nodes:[box]}),{raw});
});

test('Microsoft 365 cloud Outlook reads a full source dialog and rejects headers alone',()=>{
 const origin='https://outlook.cloud.microsoft';
 const box={tagName:'TEXTAREA',getClientRects:()=>[1],value:raw};
 assert.equal(simulateSource({origin,nodes:[box]}).raw,raw);
 box.value=raw.split('\r\n\r\n')[0];
 assert.deepEqual(simulateSource({origin,nodes:[box]}),{headersOnly:true});
});

test('an incomplete selection never falls through to a different visible original',()=>{
 const nodes=[{getClientRects:()=>[1],textContent:raw}];
 for(const selection of ['Date: today\nSubject: Missing sender\n\nBody','From: a\nDate: today\n\n  ']){
  assert.deepEqual(simulateSource({selection,nodes}),{headersOnly:true});
 }
});

test('headers alone are not sufficient for a report',()=>{
 assert.deepEqual(simulateSource({selection:raw.split('\r\n\r\n')[0]}),{headersOnly:true});
});
test('capture measures the 150 KB boundary in UTF-8 bytes',()=>{
 const exact=raw+'a'.repeat(150000-raw.length-4)+'😀';
 assert.equal(inspect(exact).bytes,150000);
 assert.equal(simulateSource({selection:exact}).raw,exact);
 assert.deepEqual(simulateSource({selection:exact+'a'}),{large:true});
 assert.deepEqual(simulateSource({selection:raw+'a'.repeat(150001-raw.length)}),{large:true});
});
test('capture selected text in textarea',()=>{
 const activeElement={tagName:'TEXTAREA',value:'prefix'+raw+'suffix',selectionStart:6,selectionEnd:6+raw.length};
 assert.equal(simulateSource({activeElement}).raw,raw);
});
test('Outlook plain div in a visible modal with rendered line breaks',()=>{
 const div={getClientRects:()=>[1],childElementCount:8,textContent:raw.replace(/[\r\n]/g,''),innerText:raw};
 const modal={getClientRects:()=>[1],querySelectorAll:q=>q==='div,section'?[div]:[]};
 assert.equal(simulateSource({dialogs:[modal]}).raw,raw);
 modal.getClientRects=()=>[];
 assert.deepEqual(simulateSource({dialogs:[modal]}),{});
});
test('Outlook reads accessible dialog frames only',()=>{
 const pre={getClientRects:()=>[1],textContent:raw};
 const frame={getClientRects:()=>[1],contentDocument:{body:pre}};
 const modal={getClientRects:()=>[1],querySelectorAll:q=>q==='iframe'?[frame]:[]};
 assert.equal(simulateSource({dialogs:[modal]}).raw,raw);
 frame.contentDocument=null;
 assert.deepEqual(simulateSource({dialogs:[modal]}),{});
});
test('Outlook frame selections take precedence over entire frames and other visible originals',()=>{
 const body={getClientRects:()=>[1],textContent:raw+' entire frame'};
 const doc={body,getSelection:()=> 'Partial selection'};
 const frame={getClientRects:()=>[1],contentDocument:doc};
 const modal={getClientRects:()=>[1],querySelectorAll:q=>q==='iframe'?[frame]:[]};
 const page={dialogs:[modal],nodes:[{getClientRects:()=>[1],textContent:raw+' other'}]};
 assert.deepEqual(simulateSource(page),{incomplete:true});
 doc.getSelection=()=>raw;
 assert.deepEqual(simulateSource(page),{raw});
 doc.activeElement={tagName:'TEXTAREA',value:'prefix'+raw,selectionStart:6,selectionEnd:10};
 assert.deepEqual(simulateSource(page),{incomplete:true});
 doc.activeElement.selectionEnd=6+raw.length;
 assert.deepEqual(simulateSource(page),{raw});
 frame.getClientRects=()=>[];
 assert.deepEqual(simulateSource(page),{raw:raw+' other'});
});
test('Outlook skips nested source fragments and uses the complete visible original',()=>{
 const nested={parentElement:{closest:()=>true},textContent:raw+' fragment',getClientRects:()=>[1]};
 const complete={getClientRects:()=>[1],childElementCount:1,innerText:'',textContent:raw};
 const nodes=[nested,{textContent:''},{textContent:'Dialog title'},complete];
 const dialog={getClientRects:()=>[1],querySelectorAll:q=>q==='div,section'?nodes:[]};
 assert.deepEqual(simulateSource({dialogs:[dialog]}),{raw});
});

test('partial selections block fallback to a different visible message on both sites',()=>{
 const nodes=[{tagName:'PRE',getClientRects:()=>[1],textContent:raw}];
 for(const origin of ['https://mail.google.com','https://outlook.live.com']){
  const page={origin,search:'?view=om',nodes};
  for(const selection of ['From: a@example.invalid\nSubject: Partial\n\nBody','Selected body text']){
   assert.deepEqual(simulateSource({...page,selection}),{incomplete:true});
   const activeElement={tagName:'TEXTAREA',value:selection,selectionStart:0,selectionEnd:selection.length};
   assert.deepEqual(simulateSource({...page,activeElement}),{incomplete:true});
  }
  assert.deepEqual(simulateSource({...page,selection:''}),{raw});
 }
});

test('folded sender and routing values validate without changing the original',async()=>{
 const folded='From:\r\n Sender <sender@example.invalid>\r\nDate:\r\n\t1 Jan 2025\r\n\r\nBody';
 const file=await readFile(new File([folded],'folded.eml'));
 assert.equal(inspect(file).from,'Sender <sender@example.invalid>');
 assert.equal(inspect(file).raw,folded);
 assert.deepEqual(simulateSource({selection:folded}),{raw:folded});
});

test('empty routing fields alone cannot qualify a message',()=>{
 for(const header of ['Date','Message-ID','Received','Return-Path']){
  const empty='From: sender@example.invalid\n'+header+': \t\nSubject: Example\n\nBody';
  assert.throws(()=>inspect(empty),/Complete original/);
  assert.deepEqual(simulateSource({selection:empty}),{incomplete:true});
  const valid=empty.replace('Subject:', 'Received: from test.invalid\nSubject:');
  assert.equal(inspect(valid).raw,valid);
  assert.deepEqual(simulateSource({selection:valid}),{raw:valid});
 }
});

test('Yahoo raw documents respect visibility, selections, complete source, and UTF-8 size limits',()=>{
 const origin='https://mail.yahoo.com';
 const body={getClientRects:()=>[1],textContent:raw};
 global.location={origin};
 global.document={contentType:'text/plain',body};
 const read=()=>visibleSource(webmailTarget(origin),messageMaxBytes,capturePatterns);
 assert.equal(read().raw,raw);
 document.getSelection=()=>'incomplete';
 assert.deepEqual(read(),{incomplete:true});
 document.getSelection=()=>'';
 body.textContent=raw.split('\r\n\r\n')[0];
 assert.deepEqual(read(),{headersOnly:true});
 body.textContent=raw+'é'.repeat(75000);
 assert.deepEqual(read(),{large:true});
 body.textContent=raw;
 body.getClientRects=()=>[];
 assert.deepEqual(read(),{});
});

test('Yahoo HTML capture skips ordinary inbox content and reads standalone raw messages',()=>{
 const origin='https://mail.yahoo.com';
 global.location={origin};
 const pre={getClientRects:()=>[1],textContent:raw};
 global.document={contentType:'text/html',body:pre,querySelectorAll:selector=>{
   assert.ok(!selector.split(',').includes('pre'));
   return [];
 }};
 const read=()=>visibleSource(webmailTarget(origin),messageMaxBytes,capturePatterns);
 assert.deepEqual(read(),{});
 document.querySelectorAll=selector=>selector.includes('body > pre:only-child')?[pre]:[];
 assert.equal(read().raw,raw);
});
