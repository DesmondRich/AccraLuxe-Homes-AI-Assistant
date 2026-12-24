import {readFileSync,writeFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const workflow=JSON.parse(read('./n8n-lead-assistant-demo.json'));
const telemetry=read('./posthog-events.cjs').replace(/\nmodule\.exports=.*;\s*$/,'');
const node=name=>workflow.nodes.find(n=>n.name===name);
const edge=name=>({node:name,type:'main',index:0});
const wire=(from,to)=>{workflow.connections[from]={main:[[edge(to)]]}};
const add=(name,type,typeVersion,position,parameters,extra={})=>{
  const id='f57fd8f4-840a-4aaa-8298-12101431d'+String(workflow.nodes.length+1).padStart(3,'0');
  workflow.nodes.push({id,name,type:'n8n-nodes-base.'+type,typeVersion,position,parameters,...extra});
};
workflow.name='Accra Luxe Homes — PostHog opt-in TEXT DEMO (not production)';
node('Demo webhook').parameters.path='accra-luxe-posthog-demo';
node('Demo webhook').webhookId='2bcb8315-31bb-4d03-9e8e-d249fd65b410';
let prep=node('Prepare request').parameters.jsCode;
node('Prepare request').parameters.jsCode='const turnStart=Date.now();\n'+prep.replace('request,ready_for_model:',"request,turnStart,telemetryOptIn:$input.first().json.body?.telemetry_opt_in===true,ready_for_model:");
add('Mark model start','code',2,[750,-140],{jsCode:'return [{json:{...$input.first().json,modelStartedAt:Date.now()}}];'});
workflow.connections['Requires model?'].main[0]=[edge('Mark model start')];
wire('Mark model start','Groq extract');
node('Groq extract').position=[1000,-140];
node('Groq extract').parameters.options.response.response.fullResponse=true;
const render=node('Render model result');
render.position=[1250,-140];
render.parameters.jsCode=render.parameters.jsCode
  .replace('let extraction=null;', 'const modelEndedAt=Date.now();\nconst raw=$input.first().json;\nlet extraction=null;')
  .replace("const result=$input.first().json;extraction=JSON.parse(result.choices[0].message.content);",
    "if(raw.statusCode>=200&&raw.statusCode<300)extraction=JSON.parse(raw.body.choices[0].message.content);")
  .replace('return [{json:resolveTurn(request,extraction,','const resolved=resolveTurn(request,extraction,')
  .replace(/\)\}\];\s*$/, ');\nreturn [{json:{response:resolved,model:{startedAt:$(\'Mark model start\').first().json.modelStartedAt,endedAt:modelEndedAt,httpStatus:raw.statusCode,inputTokens:raw.body?.usage?.prompt_tokens,outputTokens:raw.body?.usage?.completion_tokens}}}];');
if(!render.parameters.jsCode.includes('const resolved=resolveTurn')||!render.parameters.jsCode.includes('model:{startedAt'))throw Error('Model render template changed');
const pre=node('Render preflight result');
pre.position=[1250,140];
pre.parameters.jsCode=pre.parameters.jsCode
  .replace('return [{json:resolveTurn(request,null,','return [{json:{response:resolveTurn(request,null,')
  .replace(/\)\}\];\s*$/, '),model:null}}];');
add('Build PostHog events','code',2,[1500,0],{jsCode:telemetry+
  "\nconst prepared=$('Prepare request').first().json;\nconst {response,model}=$input.first().json;\nlet events={product:null,generation:null};\ntry {events=buildPostHogEvents({optIn:prepared.telemetryOptIn,response,model,start:prepared.turnStart,end:Date.now()});}catch (_) {}\nreturn [{json:{response,...events}}];"});
wire('Render model result','Build PostHog events');wire('Render preflight result','Build PostHog events');wire('Build PostHog events','Return demo response');
node('Return demo response').position=[1750,0];
node('Return demo response').parameters.responseBody='={{ $json.response }}';
function condition(name,key,position){
  add(name,'if',2.2,position,{conditions:{options:{caseSensitive:true,leftValue:'',typeValidation:'strict',version:2},conditions:[{id:'f57fd8f4-840a-4aaa-8298-12101431e'+(key==='product'?'001':'002'),leftValue:"={{ $('Build PostHog events').first().json."+key+" !== null }}",rightValue:'',operator:{type:'boolean',operation:'true',singleValue:true}}],combinator:'and'},options:{}});
}
function capture(name,key,endpoint,position){
  const eventRef="$('Build PostHog events').first().json."+key;
  add(name,'httpRequest',4.2,position,{
    method:'POST',url:'https://us.i.posthog.com/i/v1/'+endpoint+'/events',
    authentication:'genericCredentialType',genericAuthType:'httpHeaderAuth',
    sendHeaders:true,headerParameters:{parameters:[
      {name:'Content-Type',value:'application/json'},{name:'User-Agent',value:'accra-luxe-n8n-demo/1.0.0'},
      {name:'PostHog-Sdk-Info',value:'accra-luxe-n8n-demo/1.0.0'},
      // Event UUID doubles as request ID: exactly one event per request, no automatic retry.
      {name:'PostHog-Request-Id',value:'={{ '+eventRef+'.uuid }}'},
      {name:'PostHog-Attempt',value:'1'},{name:'PostHog-Request-Timestamp',value:'={{ new Date().toISOString() }}'}
    ]},
    sendBody:true,specifyBody:'json',jsonBody:'={{ JSON.stringify({created_at:'+eventRef+'.timestamp,batch:['+eventRef+']}) }}',
    options:{timeout:5000,response:{response:{fullResponse:true,neverError:true,responseFormat:'json'}}}
  },{onError:'continueRegularOutput'});
}
condition('Product event enabled?','product',[2000,0]);
capture('PostHog product event','product','analytics',[2250,-80]);
condition('Generation event available?','generation',[2500,-80]);
capture('PostHog AI generation','generation','ai',[2750,-160]);
wire('Return demo response','Product event enabled?');
wire('Product event enabled?','PostHog product event');
wire('PostHog product event','Generation event available?');
wire('Generation event available?','PostHog AI generation');
workflow.active=false;
workflow.pinData={};
writeFileSync(new URL('./n8n-lead-assistant-posthog-demo.json',import.meta.url),JSON.stringify(workflow,null,2)+'\n');
console.log('Generated opt-in n8n-lead-assistant-posthog-demo.json');
