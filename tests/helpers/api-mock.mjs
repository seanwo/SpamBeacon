import {after} from 'node:test';
import assert from 'node:assert/strict';

const haus='https://submit.spamhaus.org/portal/api/v1/';
const org='https://api.spam.org/v1/report';

function assertOriginal(raw){
  assert.equal(typeof raw,'string');
  const split=raw.search(/\r?\n\r?\n/);
  assert.ok(split>0&&/\S/.test(raw.slice(split)),'Expected a message body');
  const headers=raw.slice(0,split).replace(/\r?\n[ \t]+/g,' ');
  assert.ok(/^From:[ \t]*\S/im.test(headers),'Expected a sender header');
}

// Keep these expectations independent of the extension's provider definitions.
export function validateRequest(url,options,keys){
  const {method='GET',headers,body,credentials,redirect,cache,signal,referrerPolicy}=options;
  const isOrg=url===org;
  const report=url===haus+'submissions/add/email';
  const count=url===haus+'submissions/count';
  assert.ok(isOrg||report||count||url===haus+'lookup/threats-types','Unexpected API endpoint');
  assert.equal(method,isOrg||report?'POST':'GET');
  assert.equal(credentials,'omit');
  assert.equal(redirect,'error');
  assert.equal(cache,'no-store');
  assert.ok(signal instanceof AbortSignal);
  const expected={Authorization:'Bearer '+(isOrg?keys.org:keys.haus)};
  if(isOrg){
    assert.equal(referrerPolicy,'no-referrer');
    expected['Content-Type']='message/rfc822';
    if(body!==''){
      assertOriginal(body);
      assert.ok(new TextEncoder().encode(body).length>=100);
      expected['X-Report-Reason']='Not Subscribed';
    }
  }else if(report){
    expected['Content-Type']='application/json';
  }else assert.equal(body,undefined);
  assert.deepEqual(headers,expected);
  if(isOrg)return {action:body?'orgReport':'orgCheck',body,auth:headers.Authorization};
  if(!report)return {action:count?'count':'lookup'};
  assert.equal(typeof body,'string');
  const payload=JSON.parse(body);
  const raw=payload.source?.object;
  assertOriginal(raw);
  assert.deepEqual(payload,{
    threat_type:'spam',reason:'I received this unsolicited email and suspect it is spam.',source:{object:raw}
  });
  return {action:'hausReport',raw,reason:payload.reason};
}

export function mockApi(ctx){
  Object.assign(ctx,{posts:[],checks:0,answers:[],denied:false,categoryLookups:0,
    orgPosts:[],orgChecks:[],orgAnswers:[]});
  return async(url,options)=>{
    let request;
    try{
      request=validateRequest(url,options,ctx.state.expectedKeys);
    }catch(error){
      // A provider may catch the rejection and display a normal connection failure.
      after(()=>{throw error});
      throw error;
    }
    const {action,body,auth}=request;
    if(action==='orgCheck'){
      ctx.orgChecks.push({body,auth});
      if(ctx.orgCheckStatus)return Response.json({},{status:ctx.orgCheckStatus});
      return Response.json({success:false,message:'Empty request body. Post the raw message with Content-Type: message/rfc822.'},{status:400});
    }
    if(action==='orgReport'){
      ctx.orgPosts.push({body,auth});
      const status=ctx.orgAnswers.shift()??200;
      return Response.json({success:status===200,results:{duplicate:false,report_id:'mock',hash:'abc'}},{status});
    }
    if(action==='count'){
      ctx.checks++;
      if(ctx.denied)return Response.json({status:401},{status:401});
      return Response.json({total:0,matched:0});
    }
    if(action==='lookup'){
      ctx.categoryLookups++;
      if(ctx.lookupStatus)return Response.json({},{status:ctx.lookupStatus});
      return Response.json([{type:'email',code:'spam'}]);
    }
    assert.equal(action,'hausReport');
    ctx.posts.push(request.raw);
    ctx.lastReason=request.reason;
    const code=ctx.answers.shift()??200;
    return Response.json(code===200?{id:'receipt'}:{status:code,message:'unable to parse email content'},{status:code});
  };
}

// Snapshot the UI at the request boundary, then run the strict API mock.
export function recordRequests(t,snapshot){
  const respond=global.fetch,observations=[];
  t.mock.method(global,'fetch',(url,options)=>{
    const value=snapshot(options);
    if(value!==undefined)observations.push(value);
    return respond(url,options);
  });
  return observations;
}
