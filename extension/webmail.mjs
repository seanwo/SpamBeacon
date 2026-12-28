const yahooHost='mail.yahoo.com';
const yahooRawPath=/^\/ws\/v3\/mailboxes\/@\.id==[^/]+\/messages\/@\.id==[^/]+\/content\/rawplaintext$/;

export const webmailProviders=[
  {id:'gmail',name:'Gmail',origins:['https://mail.google.com']},
  {id:'icloud',name:'iCloud Mail',origins:[]}, // File import only.
  {id:'outlook',name:'Outlook.com (Hotmail)',origins:[
    'https://outlook.live.com','https://outlook.office.com','https://outlook.office365.com','https://outlook.cloud.microsoft'
  ]},
  {id:'yahoo',name:'Yahoo Mail',origins:['https://*.'+yahooHost]},
  {id:'proton',name:'Proton Mail',origins:[]} // File import only.
];

export function webmailTarget(url){
  const {protocol,hostname,port,origin,pathname}=new URL(url);
  if(protocol!=='https:'||port)return;
  if(hostname===yahooHost)return {id:'yahoo',origin};
  if(hostname.endsWith('.'+yahooHost)){
    // Pass only the rule, never mailbox IDs, message IDs, or query parameters.
    if(yahooRawPath.test(pathname))return {id:'yahoo',origin,pathPattern:yahooRawPath.source};
    return;
  }
  const provider=webmailProviders.find(item=>item.origins.includes(origin));
  if(provider)return {id:provider.id,origin};
}

// chrome.scripting serializes this function. Recheck the approved origin before any page read.
export function visibleSource(target,maxBytes,patterns){
  const readers={gmail:gmailSource,outlook:outlookSource,yahoo:yahooSource};
  if(!target||location.origin!==target.origin||!Object.hasOwn(readers,target.id)||
    !Number.isSafeInteger(maxBytes)||maxBytes<1||!patterns)return {};
  if(target.pathPattern&&!new RegExp(target.pathPattern).test(location.pathname))return {};
  const rules=Object.fromEntries(
    Object.entries(patterns).map(([name,args])=>[name,new RegExp(...args)])
  );
  let headersOnly=false, tooLarge=false;
  function candidate(value){
    if(typeof value!=='string')return;
    const text=value.replace(/^(?:[ \t]*\r?\n)+/,'');
    if(!rules.start.test(text)||rules.forbidden.test(text))return;
    const separator=rules.separator.exec(text);
    const head=separator?text.slice(0,separator.index):text;
    const unfolded=head.replace(rules.fold,' ');
    if(!rules.routing.test(unfolded))return;
    if(!rules.sender.test(unfolded)||!separator||!rules.body.test(text.slice(separator.index))){
      headersOnly=true;return;
    }
    if(text.length>maxBytes||new TextEncoder().encode(text).length>maxBytes){tooLarge=true;return}
    return {raw:text};
  }
  // A deliberate selection works even when a provider changes the source UI.
  const failure=()=>tooLarge?{large:true}:headersOnly?{headersOnly:true}:{};
  function readSelection(doc){
    const focused=doc.activeElement;
    const selected=focused?.tagName==='TEXTAREA'&&focused.selectionEnd>focused.selectionStart
      ? focused.value.slice(focused.selectionStart,focused.selectionEnd)
      : doc.getSelection?.()?.toString();
    if(!selected)return;
    return candidate(selected)||(headersOnly||tooLarge?failure():{incomplete:true});
  }
  const selected=readSelection(document);
  if(selected)return selected;
  function read(node){
    if(!node.getClientRects().length)return;
    if(node.tagName==='TEXTAREA')return candidate(node.value);
    // innerText preserves rendered line breaks from <br> and block elements.
    if(node.childElementCount)return candidate(node.innerText)||candidate(node.textContent);
    return candidate(node.textContent);
  }
  function firstVisible(selectors){
    for(const node of document.querySelectorAll(selectors)){
      const found=read(node);
      if(found)return found;
    }
  }
  function gmailSource(){
    if(new URLSearchParams(location.search).get('view')==='om')
      return firstVisible('#raw_message_text,pre,textarea');
  }
  function yahooSource(){
    // Limit automatic reads to a standalone raw document or a source dialog.
    if(document.contentType==='text/plain')return read(document.body);
    return firstVisible('body > pre:only-child,body > textarea:only-child,[role="dialog"] pre,dialog pre,[role="dialog"] textarea[readonly],dialog textarea[readonly]');
  }
  function outlookSource(){
    // Check all eligible frames for a selection before choosing any whole original.
    const dialogs=[];
    for(const dialog of document.querySelectorAll('[role="dialog"],[aria-modal="true"],dialog')){
      if(!dialog.getClientRects().length||dialog.querySelector?.('[contenteditable="true"]'))continue;
      const frames=[];
      for(const frame of dialog.querySelectorAll?.('iframe')||[]){
        if(!frame.getClientRects().length)continue;
        const doc=frame.contentDocument;
        if(!doc)continue;
        const selection=readSelection(doc);
        if(selection)return selection;
        if(doc.body)frames.push(doc.body);
      }
      dialogs.push({dialog,frames});
    }
    const direct=firstVisible(':is([role="dialog"],[aria-modal="true"],dialog) :is(pre,textarea,[role="textbox"],code)');
    if(direct)return direct;
    // Some Outlook builds put raw text in a scrolling div inside a modal.
    for(const {dialog,frames} of dialogs){
      const nodes=dialog.querySelectorAll?.('div,section')||[];
      for(const node of nodes){
        if(node.parentElement?.closest('pre,textarea,code,[role="textbox"]'))continue;
        if(!rules.start.test((node.textContent||'').trimStart()))continue;
        const found=read(node);
        if(found)return found;
      }
      for(const body of frames){
        const found=read(body);
        if(found)return found;
      }
    }
  }
  return readers[target.id]()||failure();
}
