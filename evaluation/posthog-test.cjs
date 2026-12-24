'use strict';
const assert=require('node:assert/strict');
const core=require('../build/lead-core.cjs');
const {buildPostHogEvents}=require('../build/posthog-events.cjs');
const base=require('../build/n8n-lead-assistant-demo.json');
const w=require('../build/n8n-lead-assistant-posthog-demo.json');
const inventory=require('../build/listings.demo.json').listings;
const {cases}=require('./test-cases.json');
const nodes=Object.fromEntries(w.nodes.map(n=>[n.name,n]));
const run=(name,input,prior={})=>new Function('$input','$',nodes[name].parameters.jsCode)(
  {first:()=>({json:input})},key=>({first:()=>({json:prior[key]})}))[0].json;
function turn(input, mock, raw){
  const prepared=run('Prepare request',{body:input});
  const marked=run('Mark model start',prepared);
  const prior={'Prepare request':prepared,'Mark model start':marked};
  const rendered=prepared.ready_for_model
    ?run('Render model result',raw??{statusCode:200,body:{choices:[{message:{content:JSON.stringify(mock)}}],usage:{prompt_tokens:123,completion_tokens:45}}},prior)
    :run('Render preflight result',prepared,prior);
  return run('Build PostHog events',rendered,prior);
}
let policy=0;
for(const c of cases){
  const input={...c.input,telemetry_opt_in:true};
  const output=turn(input,c.mock_extraction);
  const prepared=core.prepareRequest(input);
  assert.deepEqual(output.response,core.resolveTurn(prepared,c.mock_extraction,inventory),c.id);
  const shouldSend=prepared.demo&&prepared.consent&&prepared.preflight!=='invalid_input';
  assert.equal(!!output.product,shouldSend,c.id+' product event');
  assert.equal(!!output.generation,shouldSend&&!prepared.preflight,c.id+' generation event');
  if(output.generation){
    assert.equal(output.generation.event,'$ai_generation');
    assert.equal(output.generation.properties.$ai_trace_id,output.product.properties.demo_trace_id);
    assert.equal(output.generation.properties.$ai_input_tokens,123);
    assert.equal(output.generation.properties.$ai_output_tokens,45);
    assert.ok(output.generation.properties.$ai_latency>=0);
  }
  policy++;
}
const c=cases.find(c=>!core.prepareRequest(c.input).preflight&&c.mock_extraction);
const opted={...c.input,demo:true,consent:true,telemetry_opt_in:true};
assert.equal(turn({...opted,telemetry_opt_in:false},c.mock_extraction).product,null);
assert.equal(turn({...opted,demo:false},c.mock_extraction).product,null);
assert.equal(turn({...opted,consent:false},c.mock_extraction).product,null);
for(const [raw,error] of [
  [{statusCode:429,body:{error:{message:'secret provider error'}}},'provider_http_error'],
  [{error:'secret transport error'},'transport_or_node_error'],
  [{statusCode:200,body:{choices:[{message:{content:'secret malformed text'}}]}},'invalid_model_output']
]){
  const result=turn(opted,c.mock_extraction,raw);
  assert.equal(result.response.reason,'model_unavailable');
  assert.equal(result.generation.properties.$ai_is_error,true);
  assert.equal(result.generation.properties.$ai_error,error);
  assert.equal(result.product.properties.reason,'model_unavailable');
  assert.ok(!JSON.stringify(result.generation).includes('secret'));
  assert.ok(!Object.hasOwn(result.generation.properties,'$ai_input_tokens'));
}
const optOut=turn({...opted,telemetry_opt_in:false},c.mock_extraction);
assert.equal(optOut.generation,null);
const response={...optOut.response,reply:'PRIVATE REPLY',session_id:'PRIVATE SESSION',
  lead:{...optOut.response.lead,contact_name:'PRIVATE NAME',phone:'+12025550123'},
  matches:[{listing_id:'PRIVATE LISTING',video_url:'PRIVATE URL'}],reason:'PRIVATE REASON'};
const payload=buildPostHogEvents({optIn:true,response,model:{startedAt:1000,endedAt:1500,httpStatus:200,inputTokens:10,outputTokens:12,error:'PRIVATE ERROR',output:'PRIVATE TEXT'},start:900,end:1600});
assert.ok(!JSON.stringify(payload).includes('PRIVATE'));
assert.ok(!JSON.stringify(payload).includes('+12025550123'));
assert.equal(payload.generation.properties.$ai_latency,.5);
assert.equal(payload.product.properties.duration_ms,700);
assert.equal(payload.product.properties.reason,'other');
assert.notEqual(payload.product.uuid,payload.generation.uuid);
assert.equal(payload.product.options.process_person_profile,false);
assert.equal(payload.product.distinct_id,payload.generation.distinct_id);
assert.ok(!Object.hasOwn(payload.generation.properties,'$ai_input'));
assert.ok(!Object.hasOwn(payload.generation.properties,'$ai_output_choices'));
assert.equal(w.active,false);
assert.equal(base.active,false);
assert.equal(nodes['Return demo response'].parameters.responseBody,'={{ $json.response }}');
assert.equal(w.connections['Return demo response'].main[0][0].node,'Product event enabled?');
assert.equal(w.settings.saveManualExecutions,false);
assert.equal(w.settings.saveDataSuccessExecution,'none');
assert.equal(w.settings.saveDataErrorExecution,'none');
assert.equal(nodes['Demo webhook'].parameters.authentication,'headerAuth');
for(const [name,endpoint] of [['PostHog product event','analytics'],['PostHog AI generation','ai']]){
  const n=nodes[name];
  assert.equal(n.parameters.url,'https://us.i.posthog.com/i/v1/'+endpoint+'/events');
  assert.equal(n.credentials,undefined);
  assert.equal(n.parameters.genericAuthType,'httpHeaderAuth');
  assert.equal(n.onError,'continueRegularOutput');
  assert.equal(n.parameters.options.timeout,5000);
  const headers=n.parameters.headerParameters.parameters;
  assert.ok(['PostHog-Request-Id','PostHog-Request-Timestamp','PostHog-Sdk-Info','PostHog-Attempt','User-Agent','Content-Type'].every(k=>headers.some(h=>h.name===k)));
  const expr=n.parameters.jsonBody.slice(3,-2).trim();
  const batch=JSON.parse(new Function('$','return '+expr)(()=>({first:()=>({json:payload})})));
  assert.equal(batch.batch.length,1);
  assert.equal(batch.batch[0].event,endpoint==='ai'?'$ai_generation':'lead_demo_turn_completed');
}
console.log(JSON.stringify({status:'passed',policy_scenarios:policy,checks:'opt-in, consent, demo-only, failure categorization, privacy allowlist, correlation, timing, endpoints and post-response routing',limits:'mocked local Code-node/HTTP request construction only; no live n8n, Groq or PostHog connection tested'},null,2));
