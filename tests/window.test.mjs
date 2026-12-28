import {browserEvent} from './helpers/browser-mock.mjs';
import test from './helpers/test.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {html,manifest,source,profile,launch,ready,find,badge,subject,removeButton,counts,checkbox,original} from './helpers/window.mjs';

test('toolbar, window, and About use the same SpamBeacon identity',()=>{
  assert.equal(manifest.name,'SpamBeacon');
  assert.equal(manifest.action.default_title,manifest.name+' — Open or capture a message');
  const text=markup=>markup.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
  assert.equal(text(html.match(/<title\b[^>]*>.*?<\/title>/s)[0]),manifest.name);
  const identity=html.match(/<div\b[^>]*id="identity"[^>]*>.*?<\/div>/s)[0];
  assert.equal(text(identity),manifest.name+' Spam &amp; Abuse Reporting');
  assert.equal(text(html.match(/<h2\b[^>]*id="aboutTitle"[^>]*>.*?<\/h2>/s)[0]),manifest.name);
});

test('the queue shows both shortcuts and the box, help, and README identify their platforms',()=>{
  assert.match(html.split('id="empty"')[1].split('</div>')[0],/⌘V or Ctrl\+V/);
  const shortcuts='⌘V (macOS) or Ctrl+V (Windows/Linux)';
  const readme=readFileSync(new URL('../README.md',import.meta.url),'utf8');
  for(const text of [
    html.match(/id="paste"[^>]*placeholder="([^"]+)"/)[1],
    html.split('id="pasteTip"')[1].split('</div>')[0],
    readme.split('### Paste source')[1].split('### Import')[0]
  ])assert.ok(text.replace(/<[^>]+>/g,'').includes(shortcuts),text);
});

test('Capture takes its accessible name from its changing label',()=>{
  assert.match(html,/<button id="capture"[^>]*aria-labelledby="captureLabel"/);
  assert.match(html,/<span id="captureLabel"[^>]*>Capture<\/span>/);
});

test('Remove focuses the next card, then the previous card, then Capture',async()=>{
  const ctx=await launch(),{els}=ctx;
  ctx.add('Oldest');ctx.add('Middle');ctx.add('Newest');
  const [first,middle,last]=els.list.children;
  for(const [card,target] of [[middle,last],[last,first],[first,els.capture]]){
    const remove=removeButton(card);
    remove.focus();
    remove.click();
    assert.equal(document.activeElement===target,true);
    if(target!==els.capture)assert.equal(target.scrollOptions.block,'nearest');
  }
  counts(els,0,0,0,0);
});

test('repeated message controls include their subject in the accessible name',async()=>{
  const ctx=await ready();
  ctx.add('Oldest');
  ctx.add('Newest');
  for(const card of ctx.els.list.children){
    const name=subject(card);
    const summary=find(card,el=>el.tag==='summary');
    const prepare=find(card,el=>el.classList.contains('manualButton'));
    assert.equal(removeButton(card).attributes['aria-label'],'Remove '+name);
    assert.equal(summary.attributes['aria-label'],'Review original source for '+name);
    assert.equal(checkbox(card).attributes['aria-label'],'Also submit to Spam.org for '+name);
    assert.equal(prepare.attributes['aria-label'],'Prepare SpamCop for '+name);
  }
});

test('removing the last card while Capture is disabled focuses Paste source',async()=>{
  const ctx=await launch(),{els}=ctx;
  ctx.add('Only');
  els.capture.disabled=true;
  const remove=removeButton(els.list.children[0]);
  remove.focus();
  remove.click();
  assert.equal(document.activeElement,els.pasteToggle);
});

test('dashboard stays in the header and both guides follow the ingestion order',async()=>{
  const {els}=await launch();
  assert.match(html.split('</header>')[0],/<nav id="dashMenu"/);
  assert.equal(els.dashMenu.children[0],els.dashboard);
  assert.deepEqual(els.dashMenu.children.map(a=>[a.textContent,a.href]),[
    ['Spamhaus Dashboard ↗','https://submit.spamhaus.org/dashboard/'],
    ['Spam.org My Complaints ↗','https://www.spam.org/complaints?f=mine']
  ]);
  const help=html.split('id="help"')[1].split('</section>')[0];
  const instructions=help.match(/<details>[\s\S]*?<\/details>/g);
  assert.equal(instructions.length,5);
  for(const part of instructions){
    const items=[...part.matchAll(/<li( class="unsupported")?><b>(.*?)<\/b> — (.*?)<\/li>/g)];
    for(const [,style,,text] of items)assert.equal(!!style,text.startsWith('Unsupported'));
    const methods=items.map(match=>match[2]);
    assert.deepEqual(methods,['Capture','Paste source','Import .eml']);
  }
  const yahoo=instructions.find(part=>part.includes('yahooName'));
  assert.match(yahoo,/View raw message.*Capture.*toolbar icon/);
  assert.match(yahoo,/Paste source<\/b> — Copy the entire raw message.*paste into SpamBeacon/);
  assert.match(yahoo,/Import \.eml<\/b> — Unsupported/);
  const proton=instructions.find(part=>part.includes('protonName'));
  assert.match(proton,/Capture<\/b> — Unsupported.*only displays message headers/);
  assert.match(proton,/Paste source<\/b> — Unsupported.*View headers.*message body/);
  assert.match(proton,/Import \.eml<\/b> — .*Export.*import or drag the file into SpamBeacon/);
});

test('iCloud Mail follows Gmail with import-only instructions and no webmail access controls',async()=>{
  const {els}=await ready();
  const help=html.split('id="help"')[1].split('</section>')[0];
  const sections=help.match(/<details>[\s\S]*?<\/details>/g);
  assert.deepEqual(sections.map(section=>section.match(/id="(\w+)Name"/)[1]),
    ['gmail','icloud','outlook','yahoo','proton']);
  const icloud=sections[1];
  assert.equal(els.icloudName.textContent,'iCloud Mail');
  assert.match(icloud,/icloudName/);
  assert.match(icloud,/Capture<\/b> — Unsupported.*only displays message headers/);
  assert.match(icloud,/Paste source<\/b> — Unsupported.*Show All Headers.*message body/);
  assert.match(icloud,/Import \.eml<\/b> — .*Download Message.*import or drag the file into SpamBeacon/);
  assert.equal(els.icloudAccess,undefined);
  assert.ok(!els.accessButtons.children.some(button=>button.textContent==='iCloud Mail'));
});

test('empty queue offers Review Settings until the Spamhaus key and terms are ready',async()=>{
  const ctx=await launch(),{els}=ctx;
  function reviewSettings(target){
    assert.equal(els.send.textContent,'Review Settings');
    assert.equal(els.send.disabled,false);
    els.send.click();
    assert.equal(els.settings.hidden,false);
    assert.equal(document.activeElement,target);
  }
  reviewSettings(els.key);
  assert.equal(ctx.checks,0);
  await ctx.save();
  els.done.click();
  reviewSettings(els.ok);
  await ctx.accept();
  els.done.click();
  assert.equal(els.send.textContent,'Submit Reports');
  assert.equal(els.send.disabled,true);
  els.keyToggle.click();
  await els.forget.click();
  els.done.click();
  reviewSettings(els.key);
  assert.equal(ctx.checks,1);
  assert.deepEqual(ctx.posts,[]);
  assert.deepEqual(ctx.orgPosts,[]);
});

test('opening without keys shows Review and keeps the first toolbar capture visible',async()=>{
  const state=profile();
  const first=await launch(state);
  assert.equal(first.els.review.hidden,false);
  assert.equal(first.els.settings.hidden,true);
  assert.equal(first.els.send.textContent,'Review Settings');
  assert.equal(first.els.send.disabled,false);
  counts(first.els,0,0,0,0);
  chrome.scripting={executeScript:async()=>[{result:{raw:original('First capture')}}]};
  const ctx=await launch(state,undefined,'#42'),{els}=ctx;
  assert.equal(els.review.hidden,false);
  assert.equal(els.settings.hidden,true);
  assert.equal(els.send.disabled,false);
  assert.equal(els.notice.textContent,'Message added.');
  counts(els,1,1,0,0);
  assert.equal(ctx.checks,0);
  assert.deepEqual(ctx.posts,[]);
  assert.deepEqual(ctx.orgPosts,[]);
  assert.equal(els.send.textContent,'Review Settings');
  els.send.click();
  assert.equal(els.settings.hidden,false);
  assert.equal(document.activeElement,els.key);
  await ctx.save();
  els.done.click();
  assert.equal(els.send.disabled,false);
  assert.equal(els.send.textContent,'Review Settings');
  counts(els,1,1,0,0);
  els.keyToggle.click();
  await els.forget.click();
  els.done.click();
  assert.equal(els.send.disabled,false);
});

function spamCopControls(card){
  const row=find(card,el=>el.className==='manualRow');
  const button=find(row,el=>el.className.split(' ').includes('manualButton'));
  return {button,label:find(button,el=>el.tag==='span'),status:find(row,el=>el.attributes.role==='status')};
}

test('SpamCop controls work without API key or terms and stay independent of Spamhaus',async()=>{
  const ctx=await launch(),{els}=ctx;
  const onRemoved=browserEvent(),onUpdated=browserEvent(),sources=[];
  function assertListeners(count){
    assert.equal(onRemoved.listeners.size,count);
    assert.equal(onUpdated.listeners.size,count);
  }
  const tab={id:12,windowId:2,status:'complete',url:'https://www.spamcop.net/'};
  chrome.windows={getLastFocused:async()=>({type:'normal',id:2}),update:async()=>{}};
  chrome.tabs={create:async()=>tab,update:async()=>{},get:async()=>tab,onRemoved,onUpdated};
  chrome.scripting={executeScript:async ({args})=>{
    if(args)sources.push(args[0]);
    return [{documentId:'example',frameId:0,result:args?'filled':'ready'}];
  }};
  const original=source('=?UTF-8?B?SGVsbG8g4pyo?=')
    .replace('sender@example.invalid','=?UTF-8?Q?Demo_Team?= <sender@example.invalid>');
  ctx.paste(original);
  const card=els.list.children[0];
  assert.equal(subject(card),'Hello ✨');
  assert.match(card.children.find(el=>el.tag==='small').textContent,/^Demo Team <sender@example\.invalid>/);
  const details=find(card,el=>el.tag==='details');
  details.open=true;
  details.ontoggle();
  const pre=find(details,el=>el.tag==='pre');
  assert.equal(pre.textContent,original);
  details.open=false;
  details.ontoggle();
  assert.equal(pre.textContent,'');
  const {button,label,status}=spamCopControls(card);
  const manual=find(card,el=>el.className==='manualRow');
  const info=find(manual,el=>el.className==='info');
  assert.deepEqual(manual.children,[button,info,status]);
  const note=card.children[card.children.indexOf(manual)+1];
  assert.equal(note.className,'manualDisclosure');
  const eye=note.children[0];
  assert.equal(eye.children[0].attributes.href,'#eye');
  assert.equal(eye.attributes['aria-hidden'],'true');
  assert.equal(note.textContent,'SpamCop can read the email as soon as its form is filled.');
  assert.equal(button.attributes['aria-describedby'],note.id);
  assert.equal(status.textContent,'Optional');
  assert.equal(status.attributes['aria-label'],'SpamCop');
  assert.equal(info.attributes['aria-label'],'Why use SpamCop?');
  assert.equal(label.textContent,'Prepare SpamCop');
  assert.equal(button.className,'manualButton');
  assert.equal(els.send.textContent,'Review Settings');
  assert.equal(els.send.disabled,false);
  await button.click();
  assert.equal(label.textContent,'View SpamCop');
  assert.equal(button.className,'manualButton open');
  assert.equal(status.textContent,'Form ready for review');
  assert.equal(badge(card),'Spamhaus · Pending');
  counts(els,1,1,0,0);
  assert.equal(ctx.posts.length,0);
  els.keyToggle.click();await ctx.save();await ctx.accept();els.done.click();
  await ctx.send();
  assert.deepEqual(ctx.posts,[original]);
  assert.equal(badge(card),'Spamhaus · Submitted');
  await button.click();
  assert.deepEqual(sources,[original]);
  assertListeners(1);
  removeButton(card).click();
  assertListeners(0);
  ctx.add('Next');
  await spamCopControls(els.list.children[0]).button.click();
  els.clear.click();
  assert.equal(els.clearDialog.open,true);
  els.clearConfirm.click();
  assertListeners(0);
});

test('large SpamCop source remains eligible for Spamhaus',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.paste(source()+'A'.repeat(50000));
  const {button,status}=spamCopControls(els.list.children[0]);
  assert.equal(button.disabled,true);
  assert.equal(status.textContent,'Message exceeds SpamCop’s size limit');
  assert.equal(els.send.disabled,false);
  await ctx.send();
  assert.equal(ctx.posts[0],source()+'A'.repeat(50000));
});

test('clear confirmation protects a message captured after opening the dialog',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('First');
  els.clear.click();
  await ctx.capture({raw:original('Second')});
  els.clearConfirm.click();
  assert.equal(els.noticeIcon.attributes.href,'#statusAlert');
  assert.match(els.notice.textContent,/Queue changed/);
  counts(els,2,2,0,0);
});

test('footer and About show the installed version even for unpublished builds',async()=>{
  const installed={...manifest,version:'9.8.7.6',author:'Test Author'};
  const {els}=await launch(profile(),installed);
  assert.equal(els.footerVersion.textContent,'v'+installed.version);
  assert.equal(els.aboutVersion.textContent,'v'+installed.version);
  assert.equal(els.developerName.textContent,installed.author);
  assert.equal(manifest.author,'seanwo labs');
  const footer=html.match(/<footer>[\s\S]*?<\/footer>/)[0];
  assert.ok(footer.includes('Closing this window clears the queue.'));
  assert.doesNotMatch(footer,/<a\b/);
  const about=html.match(/<dialog id="about"[\s\S]*?<\/dialog>/)[0];
  assert.ok(about.includes('<dt>Developer</dt>'));
  assert.doesNotMatch(about,/Copyright|©/);
  assert.ok(about.includes('aria-label="SpamBeacon Resources"'));
  assert.ok(about.includes('Project Website'));
  const project='https://seanwolabs.com/spambeacon';
  assert.deepEqual([...about.matchAll(/<a href="([^"]+)"/g)].map(m=>m[1]),[
    'https://seanwolabs.com/',project+'/license',project,
    project+'/releases',project+'/issues',project+'/privacy'
  ]);
});

test('About opens and closes without changing the queue, contacting a service or saving data',async()=>{
  const ctx=await ready(),{els,state}=ctx;
  ctx.add('Keep this original');
  const card=els.list.children[0];
  const prefs=structuredClone([state.session,state.local]);
  let requests=0;
  global.fetch=async()=>{requests++;throw Error('Unexpected request')};
  for(const close of [()=>els.closeAbout.click(),()=>els.dismissAbout.click(),()=>els.about.close()]){
    els.openAbout.click();
    assert.equal(els.about.open,true);
    close();
    assert.equal(els.about.open,false);
    assert.equal(document.activeElement,els.openAbout);
    assert.equal(els.list.children[0],card);
    counts(els,1,1,0,0);
  }
  assert.equal(requests,0);
  assert.deepEqual(ctx.permissions,[]);
  assert.deepEqual([state.session,state.local],prefs);
});

test('help, dashboard and popover dismissal restore focus and discard stale overlays',async()=>{
  const {els}=await launch();
  els.emptyGuide.click();
  assert.equal(els.help.hidden,false);
  els.done.click();
  assert.equal(document.activeElement,els.emptyGuide);
  els.dashToggle.click();
  document.onkeydown({key:'Escape'});
  assert.equal(els.dashMenu.hidden,true);
  assert.equal(document.activeElement,els.dashToggle);
  els.captureInfo.click();
  els.dismissInfo.click();
  assert.equal(document.activeElement,els.captureInfo);
  for(const close of [els.list.onscroll,global.onresize]){
    els.captureInfo.click();
    assert.equal(els.infoPanel.hidden,false);
    close();
    assert.equal(els.infoPanel.hidden,true);
    assert.equal(els.captureInfo.attributes['aria-expanded'],'false');
  }
});

test('Dashboard stays open between its links and closes when focus leaves',async()=>{
  const {els}=await launch();
  els.dashToggle.focus();
  els.dashToggle.click();
  for(const link of els.dashMenu.children){
    link.focus();
    assert.equal(els.dashMenu.hidden,false);
  }
  els.keyToggle.focus();
  assert.equal(els.dashMenu.hidden,true);
  assert.equal(els.dashToggle.attributes['aria-expanded'],'false');
  assert.equal(document.activeElement,els.keyToggle);
});

test('outside clicks close the dashboard and information panel without stealing focus',async()=>{
  const {els}=await ready();
  els.dashToggle.click();
  document.onclick({target:{closest:selector=>selector==='#dashToggle'}});
  assert.equal(els.dashMenu.hidden,false);
  document.onclick({target:els.capture});
  assert.equal(els.dashMenu.hidden,true);
  assert.equal(els.dashToggle.attributes['aria-expanded'],'false');
  els.captureInfo.click();
  document.onclick({target:els.infoPanel});
  assert.equal(els.infoPanel.hidden,false);
  els.pasteToggle.focus();
  document.onclick({target:els.pasteToggle});
  assert.equal(els.infoPanel.hidden,true);
  assert.equal(document.activeElement,els.pasteToggle);
});

test('Tab and Shift+Tab close information at its boundaries and return focus to the trigger',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('Example');
  const service=find(els.list,el=>el.attributes['aria-label']==='About Spamhaus');
  for(const trigger of [els.captureInfo,service]){
    for(const shiftKey of [false,true]){
      trigger.click();
      assert.equal(document.activeElement,els.dismissInfo);
      assert.equal(trigger.attributes['aria-expanded'],'true');
      let prevented=false;
      const tab=target=>els.infoPanel.onkeydown({key:'Tab',target,shiftKey,preventDefault(){prevented=true}});
      if(trigger===els.captureInfo){
        tab(shiftKey?els.guide:els.dismissInfo);
        assert.equal(prevented,false);
        assert.equal(els.infoPanel.hidden,false);
      }
      tab(shiftKey||trigger===service?els.dismissInfo:els.guide);
      assert.equal(prevented,true);
      assert.equal(els.infoPanel.hidden,true);
      assert.equal(trigger.attributes['aria-expanded'],'false');
      assert.equal(document.activeElement,trigger);
    }
  }
});

test('webmail instructions allow one open provider or none',async()=>{
  const {els}=await ready();
  els.emptyGuide.click();
  const providers=els.help.querySelectorAll('details');
  const opened=()=>providers.filter(section=>section.open);
  assert.equal(providers.length,5);
  assert.deepEqual(opened(),[]);
  for(const section of providers){
    section.open=true;
    section.ontoggle();
    assert.equal(opened().length,1);
    assert.equal(opened()[0],section);
  }
  const last=providers.at(-1);
  last.open=false;
  last.ontoggle();
  assert.deepEqual(opened(),[]);
});

test('settings and shared help replace the review view and preserve its queue and scroll',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('Keep');
  els.list.scrollTop=73;
  els.keyToggle.click();
  assert.equal(els.review.hidden,true);
  assert.equal(els.done.hidden,false);
  assert.equal(els.settings.hidden,false);
  await ctx.capture({raw:original('While in settings')});
  assert.equal(els.settings.hidden,false);
  document.onkeydown({key:'Escape'});
  assert.equal(els.review.hidden,false);
  assert.equal(els.list.scrollTop,73);
  counts(els,2,2,0,0);
  for(const name of ['capture','paste','file']){
    els[name+'Info'].click();
    assert.equal(els.infoPanel.hidden,false);
    assert.equal(els[name+'Tip'].hidden,false);
    assert.equal(els.guide.hidden,false);
    els.guide.click();
    assert.equal(els.infoPanel.hidden,true);
    assert.equal(els.review.hidden,true);
    assert.equal(els.help.hidden,false);
    els.done.click();
    assert.equal(els.help.hidden,true);
    assert.equal(els.list.scrollTop,73);
  }
  const card=els.list.children[0];
  for(const [name,label] of [['haus','About Spamhaus'],['org','Why use Spam.org?'],['cop','Why use SpamCop?']]){
    const info=find(card,c=>c.attributes['aria-label']===label);
    info.click();
    assert.equal(els[name+'Tip'].hidden,false);
    assert.equal(els.guide.hidden,true);
    document.onkeydown({key:'Escape'});
    assert.equal(els.infoPanel.hidden,true);
    assert.equal(document.activeElement,info);
  }
  assert.equal(checkbox(card).checked,false);
  assert.deepEqual(ctx.permissions,[]);
  assert.equal(ctx.posts.length,0);
});

async function firstUse(state){
  const shown=Promise.withResolvers();
  state.onNotice=shown.resolve;
  const started=launch(state,undefined,'#42');
  const ctx=await Promise.race([shown.promise,started]);
  assert.equal(ctx.els.firstUse.open,true);
  assert.equal(ctx.listener,undefined);
  assert.equal(ctx.els.capture.onclick,undefined);
  assert.equal(ctx.els.files.onchange,undefined);
  assert.equal(ctx.els.keyToggle.onclick,undefined);
  assert.equal(ctx.els.send.onclick,undefined);
  assert.equal(document.onpaste,undefined);
  assert.equal(document.ondrop,undefined);
  return {els:ctx.els,started};
}

test('first use waits for agreement before tab access, resumes capture once and remembers only privacy consent',async()=>{
  const state=profile(),calls=[];
  delete state.local.privacyNoticeV1;
  chrome.tabs.get=async id=>{calls.push(id);return {id,url:'https://mail.google.com/'}};
  chrome.scripting={executeScript:async({target})=>{
    calls.push(target.tabId);
    return [{result:{raw:original('First capture')}}];
  }};
  const {els,started}=await firstUse(state);
  assert.deepEqual(calls,[]);
  const notice=html.match(/<dialog id="firstUse".*?<\/dialog>/s)[0];
  assert.match(notice,/Spamhaus treats submitted content as non-confidential and may share it with third parties\./);
  assert.match(notice,/SpamCop can read it immediately, before you submit/);
  assert.ok(notice.includes('href="https://seanwolabs.com/spambeacon/privacy"'));
  await els.agreePrivacy.click();
  const ctx=await started;
  assert.deepEqual(calls,[42,42]);
  counts(els,1,1,0,0);
  assert.equal(els.firstUse.open,false);
  assert.deepEqual(state.local,{privacyNoticeV1:true});
  assert.deepEqual(ctx.posts,[]);
  assert.deepEqual(ctx.orgPosts,[]);
  assert.equal(ctx.checks,0);
  const reopened=await launch(state);
  assert.ok(!reopened.els.firstUse.open);
  counts(reopened.els,0,0,0,0);
});

test('truthy non-boolean privacy preferences still require explicit consent',async()=>{
  for(const value of ['false',1,{}]){
    const state=profile();
    state.local.privacyNoticeV1=value;
    let reads=0;
    chrome.tabs.get=async()=>{reads++};
    const {els,started}=await firstUse(state);
    assert.equal(reads,0);
    await els.agreePrivacy.click();
    await started;
    assert.equal(state.local.privacyNoticeV1,true);
    assert.equal(reads,1);
  }
});

test('Cancel and Escape close the window without consent or tab access',async()=>{
  const state=profile();
  delete state.local.privacyNoticeV1;
  let closed=0,reads=0;
  global.window={close:()=>closed++};
  chrome.tabs.get=async()=>{reads++};
  const first=await firstUse(state);
  first.els.declinePrivacy.click();
  assert.equal(closed,1);
  const next=await firstUse(state);
  next.els.firstUse.close();
  assert.equal(closed,2);
  assert.deepEqual(state.local,{});
  assert.equal(reads,0);
});

test('privacy preference errors require consent and allow retry without premature capture',async()=>{
  const state=profile();
  const local=chrome.storage.local,{get,set}=local;
  local.get=async()=>{throw Error('read failure')};
  local.set=async()=>{throw Error('write failure')};
  const {els,started}=await firstUse(state);
  await els.agreePrivacy.click();
  assert.equal(els.firstUse.open,true);
  assert.equal(els.privacyError.hidden,false);
  assert.equal(els.declinePrivacy.disabled,false);
  assert.equal(document.onpaste,undefined);
  local.get=get;
  local.set=set;
  chrome.tabs.get=async id=>({id,url:'https://example.invalid/'});
  await els.agreePrivacy.click();
  await started;
  assert.equal(els.firstUse.open,false);
  counts(els,0,0,0,0);
});

test('service controls preserve order, disclosures and the distinction between API and manual reporting',async()=>{
  const ctx=await launch(),{els}=ctx;
  assert.equal(els.serviceNames.textContent,'Spamhaus, Spam.org, or SpamCop');
  assert.deepEqual(els.serviceTips.children.map(tip=>tip.children[0].textContent),[
    'Spamhaus — Improve spam detection','Spam.org — File abuse complaints','SpamCop — Report unsolicited bulk email'
  ]);
  assert.ok(els.serviceTips.children.every(tip=>tip.hidden));
  assert.match(find(els.orgTip,el=>el.className==='caution').textContent,/shared with the sender/);
  assert.equal(find(els.copTip,el=>el.tag==='b').textContent,'Prepare SpamCop');
  assert.deepEqual(els.serviceRows.children.map(row=>row.children[0].textContent),['Spamhaus','Spam.org']);
  const groups=els.keyPanels.children.filter(el=>el.attributes.role==='group');
  assert.deepEqual(groups.map(group=>group.attributes['aria-label']),['Spamhaus','Spam.org']);
  assert.deepEqual(groups.flatMap(group=>group.children.filter(el=>el.type==='password').map(el=>el.id)),['key','orgKey']);
  for(const [group,controls] of [
    [groups[0],[els.key,els.remember,els.check,els.forget,els.ok]],
    [groups[1],[els.orgKey,els.orgRemember,els.orgCheck,els.orgForget,els.orgOk]]
  ])assert.ok(controls.every(control=>group.contains(control)));
  assert.equal(els.ok.autocomplete,'off');
  assert.equal(els.orgOk.autocomplete,'off');
  ctx.add('Local review');
  assert.equal(els.list.children.length,1);
  assert.deepEqual([ctx.posts,ctx.orgPosts,ctx.checks],[[],[],0]);
});

test('removing or clearing highlighted cards cancels timers and releases expanded source',async t=>{
  const ctx=await launch(),{els}=ctx;
  t.mock.timers.enable({apis:['setTimeout']});
  for(const action of ['remove','clear']){
    ctx.add('Local original');
    const card=els.list.children[0];
    const details=find(card,el=>el.tag==='details');
    details.open=true;
    details.ontoggle();
    const pre=find(details,el=>el.tag==='pre');
    assert.equal(pre.textContent,source('Local original'));
    assert.equal(card.attributes['data-capture'],'added');
    const changes=t.mock.method(card,'removeAttribute');
    if(action==='remove')removeButton(card).click();
    else{els.clear.click();els.clearConfirm.click()}
    assert.equal(els.list.children.length,0);
    assert.equal(pre.textContent,'');
    assert.equal(card.attributes['data-capture'],undefined);
    changes.mock.resetCalls();
    t.mock.timers.tick(5000);
    assert.equal(changes.mock.callCount(),0);
  }
});

test('canceling submission restores focus after Submit Reports is enabled again',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('Cancel');
  for(const cancel of [()=>els.cancelSend.click(),()=>els.confirm.close()]){
    const pending=els.send.click();
    els.cancelSend.focus();
    assert.equal(els.send.disabled,true);
    cancel();
    await pending;
    assert.equal(document.activeElement,els.send);
  }
  assert.equal(ctx.checks,0);
});

test('clearing during capture focuses Paste source',async()=>{
  const ctx=await launch(),{els}=ctx;
  ctx.add('Only');
  els.capture.disabled=true;
  els.clear.click();
  els.clearConfirm.click();
  assert.equal(document.activeElement,els.pasteToggle);
});

test('cancelling Clear all keeps the queue and reopening uses the current count',async()=>{
  const ctx=await launch(),{els}=ctx;
  ctx.add('First');
  const first=els.list.children[0];
  els.clear.click();
  assert.match(els.clearText.textContent,/Clear 1 message and retries/);
  els.keep.click();
  assert.equal(els.clearDialog.open,false);
  assert.equal(els.list.children[0],first);
  ctx.add('Second');
  els.clear.click();
  assert.match(els.clearText.textContent,/Clear 2 messages and retries/);
  els.clearConfirm.click();
  assert.equal(document.activeElement,els.capture);
  counts(els,0,0,0,0);
});

test('intake stays disabled until consent finishes saving',async()=>{
  const state=profile();
  delete state.local.privacyNoticeV1;
  const saved=Promise.withResolvers();
  chrome.storage.local.set=()=>saved.promise;
  chrome.tabs.get=async id=>({id,url:'https://example.invalid/'});
  const {els,started}=await firstUse(state);
  const accepting=els.agreePrivacy.click();
  let prevented=false;
  els.firstUse.oncancel({preventDefault(){prevented=true}});
  assert.equal(prevented,true);
  assert.equal(els.declinePrivacy.disabled,true);
  assert.equal(document.onpaste,undefined);
  assert.equal(els.capture.onclick,undefined);
  saved.resolve();
  await accepting;
  await started;
  assert.equal(typeof document.onpaste,'function');
  assert.equal(typeof els.capture.onclick,'function');
});
