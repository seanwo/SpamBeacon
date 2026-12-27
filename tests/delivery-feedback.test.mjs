import {recordRequests} from './helpers/api-mock.mjs';
import {mockBatchWait} from './helpers/timing.mjs';
import test from './helpers/test.mjs';
import {createRow} from '../extension/queue.mjs';
import {createCard} from '../extension/cards.mjs';
import {views} from '../extension/views.mjs';
import assert from 'node:assert/strict';
import {launch,ready,readyWithOrg,find,badge,removeButton,counts,orgControls,checkbox,assertOrgOutcome,original,addOrg,skipBatchWait} from './helpers/window.mjs';

test('queue counters focus the first matching card with its subject and overall status',async t=>{
  skipBatchWait(t);
  const ctx=await readyWithOrg(),{els}=ctx;
  ctx.add('Accepted');
  const accepted=els.list.children[0];
  const failed=addOrg(ctx,'Second step');
  els.jumpfailed.focus();
  els.jumpfailed.click();
  assert.equal(document.activeElement,els.jumpfailed);
  ctx.orgAnswers.push(400);
  await ctx.send();
  ctx.add('Older');ctx.add('Newest');
  const newest=els.list.children[0];
  for(const [button,card,label] of [
    [els.jumppending,newest,'Newest, pending'],
    [els.jumpsubmitted,accepted,'Accepted, submitted'],
    [els.jumpfailed,failed,'Second step, failed']
  ]){
    button.focus();
    button.click();
    assert.equal(document.activeElement===card,true);
    assert.equal(card.tabIndex,-1);
    assert.equal(card.attributes['aria-label'],label);
    assert.equal(card.scrollOptions.block,'nearest');
  }
});

test('only a fully successful summary expires and refresh cannot revive it',async t=>{
  const ctx=await ready(),{els}=ctx;
  t.mock.timers.enable({apis:['setTimeout']});
  ctx.add('One');
  ctx.answers.push(400);
  await ctx.send();
  t.mock.timers.tick(30000);
  assert.match(els.notice.textContent,/failed/);
  await ctx.send();
  t.mock.timers.tick(4999);
  assert.equal(els.notice.textContent,'All reports submitted.');
  els.keyToggle.click();els.done.click();
  t.mock.timers.tick(1);
  assert.equal(els.notice.textContent,'');
  els.keyToggle.click();els.done.click();
  assert.equal(els.notice.textContent,'');
  counts(els,1,0,1,0);
  assert.equal(els.send.textContent,'All Reports Submitted');
});

test('an interrupted batch keeps its dashboard warning through later ingestion feedback',async t=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('One');ctx.add('Two');
  mockBatchWait(t,()=>{throw Error('interrupted batch')});
  await ctx.send();
  assert.equal(ctx.posts.length,1);
  assert.match(els.notice.textContent,/Interrupted.*Dashboard/);
  ctx.add('Three');
  assert.equal(els.notice.textContent,'Message added.');
  assert.match(els.deliveryWarning.textContent,/Interrupted.*Dashboard/);
  removeButton(els.list.children[0]).click();
  assert.match(els.deliveryWarning.textContent,/Interrupted.*Dashboard/);
  els.clear.click();
  els.clearConfirm.click();
  assert.equal(els.deliveryWarning.textContent,'');
});

test('an uncertain report keeps its warning across unrelated removal, cancellation and failed preflight',async t=>{
  const ctx=await ready(),{els}=ctx;
  t.mock.timers.enable({apis:['setTimeout']});
  ctx.add('Unconfirmed');
  const affected=els.list.children[0];
  ctx.answers.push(500);
  await ctx.send();
  assert.match(els.notice.textContent,/Unconfirmed/);
  ctx.add('Unrelated');
  removeButton(els.list.children[0]).click();
  assert.match(els.deliveryWarning.textContent,/Unconfirmed.*Dashboard/);
  ctx.paste('incomplete');
  t.mock.timers.tick(30000);
  assert.equal(els.notice.textContent,'');
  await ctx.send(false);
  assert.match(els.deliveryWarning.textContent,/Unconfirmed/);
  ctx.state.abortRead=true;
  await ctx.send();
  assert.match(els.notice.textContent,/No email sent/);
  assert.match(els.deliveryWarning.textContent,/Unconfirmed/);
  assert.equal(ctx.posts.length,1);
  ctx.add('Still pending');
  removeButton(affected).click();
  assert.equal(els.deliveryWarning.textContent,'');
  assert.equal(els.notice.textContent,'');
  counts(els,1,1,0,0);
});

test('removing a completed card keeps the remaining rate limit and updates the counts',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('Completed');
  await ctx.send();
  const completed=els.list.children[0];
  ctx.add('Rate limited');
  ctx.answers.push(429);
  await ctx.send();
  removeButton(completed).click();
  counts(els,1,0,0,1);
  assert.equal(els.notice.textContent,'Spamhaus · Rate limited. Retry later.');
  assert.equal(els.noticeDetails.textContent,'HTTP 429');
  await ctx.send();
  assert.equal(els.notice.textContent,'All reports submitted.');
  assert.equal(els.deliveryWarning.textContent,'');
});

test('each service warning follows only its affected cards',async t=>{
  skipBatchWait(t);
  const ctx=await readyWithOrg(),{els}=ctx;
  ctx.add('Primary only');
  const primary=els.list.children[0];
  const both=addOrg(ctx,'Both');
  ctx.answers.push(200,429);
  ctx.orgAnswers.push(500);
  await ctx.send();
  assert.equal(els.notice.textContent,'2 issues · Check My Complaints before retrying.');
  els.noticeToggle.click();
  assert.equal(els.noticeDetails.hidden,false);
  assert.match(els.noticeDetails.textContent,/Spamhaus · Rate limited.*HTTP 429/);
  assert.match(els.noticeDetails.textContent,/Spam.org · Uncertain/);
  ctx.add('Unrelated');
  removeButton(primary).click();
  assert.doesNotMatch(els.deliveryWarning.textContent,/Rate limited/);
  assert.match(els.deliveryWarning.textContent,/Spam.org · Uncertain/);
  removeButton(both).click();
  assert.equal(els.deliveryWarning.textContent,'');
  assert.equal(ctx.posts.length,2);
  assert.equal(ctx.orgPosts.length,1);
});

test('service rows keep the same badges and information buttons after submission',async()=>{
  const ctx=await readyWithOrg();
  const card=addOrg(ctx,'Aligned statuses');
  const rows=card.children.filter(el=>el.className==='serviceRow');
  assert.equal(rows.length,2);
  const badges=rows.map(row=>find(row,el=>el.attributes.role==='status'));
  const buttons=rows.map(row=>find(row,el=>el.className==='info'));
  assert.deepEqual(badges.map(el=>el.attributes['aria-label']),['Spamhaus','Spam.org']);
  assert.deepEqual(badges.map(el=>el.textContent),['Pending','Pending']);
  assert.equal(orgControls(card).name.hidden,true);
  await ctx.send();
  assertOrgOutcome(card,'Submitted');
  rows.forEach((row,i)=>{
    assert.ok(card.contains(row));
    assert.ok(row.contains(badges[i]));
    assert.ok(row.contains(buttons[i]));
    assert.equal(badges[i].textContent,'Submitted');
    assert.equal(row.children.at(-2),buttons[i]);
    assert.ok(row.children.at(-1).contains(badges[i]));
  });
});

test('the in-flight service drives the waiting hint and both sending badges',async t=>{
  const ctx=await readyWithOrg();
  const card=addOrg(ctx,'Both');
  const observed=recordRequests(t,options=>{
    if(options.method!=='POST'||!options.body)return;
    const {outcome}=orgControls(card);
    return [badge(card),outcome.textContent,outcome.hidden];
  });
  await ctx.send();
  assert.deepEqual(observed,[
    ['Spamhaus · Sending…','Waiting for Spamhaus',false],
    ['Spamhaus · Submitted','Sending…',false]
  ]);
  assertOrgOutcome(card,'Submitted');
});

test('a rejected message keeps its failure summary when a later banner expires',async t=>{
  const ctx=await ready(),{els}=ctx;
  t.mock.timers.enable({apis:['setTimeout']});
  ctx.add('Rejected');
  const failed=els.list.children[0];
  ctx.answers.push(400);
  await ctx.send();
  ctx.add('Unrelated');
  t.mock.timers.tick(5000);
  assert.equal(els.notice.textContent,'');
  assert.equal(els.deliveryWarning.textContent,'1 failed · 1 pending');
  removeButton(failed).click();
  assert.equal(els.deliveryWarning.textContent,'');
  assert.equal(els.notice.textContent,'');
});

test('removing the last failed card never claims successful submission',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('Failed');
  ctx.answers.push(500);
  await ctx.send();
  removeButton(els.list.children[0]).click();
  assert.equal(els.notice.textContent,'');
  assert.equal(els.deliveryWarning.textContent,'');
  counts(els,0,0,0,0);
});

test('changing the primary display label cannot change the dependency state',async()=>{
  await launch();
  const row=createRow(original('Display only'),'paste');
  row.reports.org='pending';
  row.reports.results.haus={label:'Sending…'};
  const {card,draw,dispose}=createCard(row,{ui:{info(){}}});
  const context={busy:true,availability:{org:{ready:true,hasKeys:true}}};
  draw(context);
  assert.equal(orgControls(card).outcome.textContent,'Pending');
  row.reports.results.haus.label='Different wording';
  row.reports.inFlight='haus';
  draw(context);
  assert.equal(orgControls(card).outcome.textContent,'Waiting for Spamhaus');
  row.reports.inFlight=null;
  draw(context);
  assert.equal(orgControls(card).outcome.textContent,'Pending');
  dispose();
});

test('rebuilding a card preserves the original, input history, receipt and retry state',async()=>{
  const {els}=await launch();
  const ui=views(id=>els[id],()=>{},()=>{});
  const row=createRow(original('Rebuild'),'file');
  row.inputs.add('paste');
  row.reports.haus='submitted';
  row.reports.org='failed';
  row.reports.results.haus={outcome:'submitted',label:'Already reported'};
  row.reports.results.org={outcome:'uncertain',label:'Check the dashboard before retrying.'};
  const saved=structuredClone(row);
  const context={busy:false,availability:{org:{ready:true,hasKeys:true}}};
  for(const tone of ['added','duplicate']){
    const {card,draw,highlight,dispose}=createCard(row,{ui});
    draw(context);
    highlight(tone);
    assert.equal(badge(card),'Spamhaus · Already reported');
    assertOrgOutcome(card,'Failed');
    const error=find(card,el=>el.className==='errorText'&&!el.hidden);
    assert.equal(error.textContent,'Check the dashboard before retrying.');
    const details=find(card,el=>el.tag==='details');
    details.open=true;
    details.ontoggle();
    assert.equal(find(details,el=>el.tag==='pre').textContent,saved.raw);
    assert.deepEqual(row,saved);
    dispose();
    assert.deepEqual(row,saved);
  }
});

test('deselecting the last paused operation clears only its service warning',async t=>{
  skipBatchWait(t);
  for(const inline of [true,false]){
    const ctx=await readyWithOrg(),{els}=ctx;
    const waiting=addOrg(ctx,'Waiting');
    const attempted=addOrg(ctx,'Attempted');
    ctx.answers.push(200,429);
    ctx.orgAnswers.push(500);
    await ctx.send();
    if(!inline)ctx.add('Unrelated');
    removeButton(attempted).click();
    const warning=inline?els.notice:els.deliveryWarning;
    assert.match(warning.textContent,/2 issues · Check My Complaints before retrying/);
    const details=inline?els.noticeDetails:els.warningDetails;
    assert.match(details.textContent,/Spam.org · Uncertain/);
    const choice=checkbox(waiting);
    choice.checked=false;
    choice.onchange();
    assert.doesNotMatch(warning.textContent,/Spam.org/);
    assert.match(warning.textContent,/Spamhaus · Rate limited/);
    choice.checked=true;
    choice.onchange();
    assert.doesNotMatch(warning.textContent,/Spam.org/);
    assert.equal(ctx.orgPosts.length,1);
  }
});

test('a rejected primary message cannot retain a deselected secondary warning',async t=>{
  skipBatchWait(t);
  const ctx=await readyWithOrg(),{els}=ctx;
  const remaining=addOrg(ctx,'Rejected');
  const attempted=addOrg(ctx,'Uncertain');
  ctx.answers.push(200,400);
  ctx.orgAnswers.push(500);
  await ctx.send();
  removeButton(attempted).click();
  const choice=checkbox(remaining);
  choice.checked=false;
  choice.onchange();
  assert.equal(els.notice.textContent,'1 failed');
  assert.equal(els.deliveryWarning.textContent,'');
  await ctx.send(false);
  assert.equal(els.orgLine.hidden,true);
  assert.equal(ctx.orgPosts.length,1);
});

test('card diagnostics stay local, toggle accessibly, and clear on successful retry',async()=>{
  const ctx=await ready(),{els}=ctx;
  ctx.add('Private subject');
  ctx.answers.push(400);
  await ctx.send();
  const card=els.list.children[0];
  const button=find(card,el=>el.attributes['aria-label']==='Spamhaus error details');
  const details=find(card,el=>el.id===button.attributes['aria-controls']);
  assert.equal(button.hidden,false);
  assert.equal(button.attributes['aria-expanded'],'false');
  assert.equal(details.hidden,true);
  button.click();
  assert.equal(button.attributes['aria-expanded'],'true');
  assert.equal(details.hidden,false);
  assert.equal(details.textContent,'HTTP 400 · spam');
  await ctx.send(false);
  assert.equal(details.hidden,false);
  button.click();
  assert.equal(details.hidden,true);
  await ctx.send();
  assert.equal(button.hidden,true);
  assert.equal(details.textContent,'');
});

async function sendWithBothServicesPaused(t,hausStatus,orgStatus){
  skipBatchWait(t);
  const ctx=await readyWithOrg();
  ctx.add('Primary');
  addOrg(ctx,'Both');
  ctx.answers.push(200,hausStatus);
  ctx.orgAnswers.push(orgStatus);
  await ctx.send();
  return ctx;
}

test('rate limits on both services direct users to details before retrying',async t=>{
  const {els}=await sendWithBothServicesPaused(t,429,429);
  assert.equal(els.notice.textContent,'2 issues · Review details before retrying.');
  els.noticeToggle.click();
  assert.equal(els.noticeDetails.hidden,false);
  assert.match(els.noticeDetails.textContent,/Spamhaus · Rate limited.*HTTP 429.*\nSpam\.org · Rate limited.*HTTP 429/);
});

test('uncertainty on both services keeps the dashboard warning visible above expandable diagnostics',async t=>{
  const ctx=await sendWithBothServicesPaused(t,500,503),{els}=ctx;
  const summary='2 issues · Check both dashboards before retrying.';
  assert.equal(els.notice.textContent,summary);
  assert.equal(els.noticeDetails.hidden,true);
  els.noticeToggle.click();
  assert.match(els.noticeDetails.textContent,/Spamhaus .*HTTP 500\nSpam.org .*HTTP 503/);
  ctx.add('Another');
  assert.equal(els.noticeToggle.hidden,true);
  assert.equal(els.noticeDetails.hidden,true);
  assert.equal(els.deliveryWarning.textContent,summary);
  assert.equal(els.warningDetails.hidden,true);
  els.warningToggle.click();
  assert.equal(els.warningDetails.hidden,false);
  assert.match(els.warningDetails.textContent,/HTTP 500\nSpam.org .*HTTP 503/);
  els.clear.click();
  els.clearConfirm.click();
  assert.equal(els.warningToggle.hidden,true);
  assert.equal(els.warningDetails.textContent,'');
});
