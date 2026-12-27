import {messageMaxBytes,messageSizeLabel} from './limits.mjs';

export const requestTimeout=30000;
export const validToken=key=>!!key&&/^[!-~]+$/.test(key);
export const sizeLimitError='Message exceeds the '+messageSizeLabel+' limit.';

// Decode RFC 2047 words only for the review card. Keep the original for every service.
function decodeWord(charset, encoding, text){
  try{
    let bytes;
    if(encoding.toUpperCase()==='B'){
      bytes=atob(text);
    }else{
      if(/[^\x21-\x7e]|=(?![a-f\d]{2})/i.test(text))return null;
      bytes=text.replace(/_/g,' ').replace(/=([a-f\d]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
    }
    return new TextDecoder(charset,{fatal:true}).decode(Uint8Array.from(bytes,c=>c.charCodeAt(0)));
  }catch{
    // Unknown charset, invalid Base64 or invalid bytes. Leave this word readable as supplied.
    return null;
  }
}

function decodeWords(value){
  const words=/=\?([a-z0-9._-]{1,64})(?:\*[a-z0-9-]*)?\?([bq])\?([^?\s]+)\?=/gi;
  let result='', end=0, previousDecoded=false;
  for(const match of value.matchAll(words)){
    const [original,charset,encoding,text]=match;
    const decoded=decodeWord(charset,encoding,text);
    const gap=value.slice(end,match.index);
    // Only whitespace between two successfully decoded words is ignored.
    if(!previousDecoded || decoded===null || /[^ \t]/.test(gap))result+=gap;
    result+=decoded ?? original;
    previousDecoded=decoded!==null;
    end=match.index+original.length;
  }
  return result+value.slice(end);
}

function displayHeader(value, sender=false){
  // Leave the mailbox literal and reserve space for it even with a long display name.
  const bracket=sender ? value.indexOf('<') : -1;
  const address=bracket<0 ? '' : value.slice(bracket);
  const name=bracket<0 ? value : value.slice(0,bracket);
  const clean=s=>s.replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]/g,' ')
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim();
  const label=clean(sender && bracket<0 && name.includes('@') ? name : decodeWords(name));
  const mailbox=clean(address);
  const limit=mailbox ? Math.max(0,219-mailbox.length) : 220;
  const short=label.slice(0,limit).replace(/[\ud800-\udbff]$/,'').trimEnd();
  return [short,mailbox.slice(0,220)].filter(Boolean).join(' ');
}

class ImportError extends Error {
  constructor(message,summary){
    super(message);
    this.summary=summary;
  }
}

export class IncompleteSourceError extends ImportError {
  constructor(){super('Complete original message source required.','incomplete')}
}

// Keep the acceptance rules here. Chrome serializes script arguments as JSON,
// so the isolated reader receives only bundled pattern text and flags.
const rules={
  start:/^[\w-]+:/,
  separator:/\r?\n\r?\n/,
  fold:/\r?\n[ \t]+/g,
  sender:/^from:[ \t]*\S/im,
  routing:/^(received|date|message-id|return-path):[ \t]*\S/im,
  body:/\S/,
  forbidden:/\0/
};
export const capturePatterns=Object.fromEntries(
  Object.entries(rules).map(([name,pattern])=>[name,[pattern.source,pattern.flags]])
);

export function validateSource(raw){
  const bytes=new TextEncoder().encode(raw).length;
  if(bytes>messageMaxBytes) throw new ImportError(sizeLimitError,'too large');
  const separator=rules.separator.exec(raw);
  if(!rules.start.test(raw)||rules.forbidden.test(raw)||!separator||!rules.body.test(raw.slice(separator.index)))
    throw new IncompleteSourceError();
  const unfolded=raw.slice(0,separator.index).replace(rules.fold,' ');
  if(!rules.sender.test(unfolded)||!rules.routing.test(unfolded))
    throw new IncompleteSourceError();
  return {bytes,unfolded};
}

export function inspect(raw){
  const {bytes,unfolded}=validateSource(raw);
  const from=displayHeader(unfolded.match(/^from:(.*)$/im)?.[1]||'',true);
  const subject=displayHeader(unfolded.match(/^subject:(.*)$/im)?.[1]||'')||'(No subject)';
  return {raw,bytes,from,subject,attachment:/^content-disposition:\s*attachment/im.test(raw)};
}
export async function readFile(file){
  if(!/\.eml$/i.test(file.name)) throw new ImportError('Select an .eml file.','wrong format');
  if(file.size>messageMaxBytes)throw new ImportError(sizeLimitError,'too large');
  let bytes;
  try{bytes=await file.arrayBuffer()}
  catch{throw new ImportError('Unable to read this file.','unreadable')}
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
  catch{throw new ImportError('Select a UTF-8 .eml file.','invalid UTF-8')}
}
