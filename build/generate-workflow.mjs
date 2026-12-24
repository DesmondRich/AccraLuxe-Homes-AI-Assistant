import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
const here=dirname(fileURLToPath(import.meta.url));
const read=p=>readFileSync(resolve(here,p),'utf8');
const core=read('lead-core.cjs').replace(/\nmodule\.exports=.*;\s*$/,'');
const prompt=read('../prompts/system_prompt_v1_1.md');
const schema=JSON.parse(read('../prompts/extraction_schema.json'));
const inventory=JSON.parse(read('listings.demo.json')).listings;
const code=(tail)=>core+'\n'+tail;
const node=(id,name,type,typeVersion,position,parameters,extra={})=>({id,name,type:'n8n-nodes-base.'+type,typeVersion,position,parameters,...extra});
const nodes=[
 node('f57fd8f4-840a-4aaa-8298-12101431c101','Demo webhook','webhook',2,[0,0],{httpMethod:'POST',path:'accra-luxe-demo',authentication:'headerAuth',responseMode:'responseNode',options:{}},{webhookId:'2bcb8315-31bb-4d03-9e8e-d249fd65b40f'}),
 node('f57fd8f4-840a-4aaa-8298-12101431c102','Prepare request','code',2,[250,0],{jsCode:code('const request=prepareRequest($input.first().json.body);\nconst needModel=!request.preflight;\nreturn [{json:{request,ready_for_model:needModel,model_request:needModel?buildModelRequest(request,'+JSON.stringify(prompt)+','+JSON.stringify(schema)+'):null}}];')}),
 node('f57fd8f4-840a-4aaa-8298-12101431c103','Requires model?','if',2.2,[500,0],{conditions:{options:{caseSensitive:true,leftValue:'',typeValidation:'strict',version:2},conditions:[{id:'0ce751e9-9bbd-48c3-9743-a8516352e5eb',leftValue:'={{ $json.ready_for_model }}',rightValue:'',operator:{type:'boolean',operation:'true',singleValue:true}}],combinator:'and'},options:{}}),
 node('f57fd8f4-840a-4aaa-8298-12101431c104','Groq extract','httpRequest',4.2,[750,-140],{method:'POST',url:'https://api.groq.com/openai/v1/chat/completions',authentication:'genericCredentialType',genericAuthType:'httpHeaderAuth',sendBody:true,specifyBody:'json',jsonBody:'={{ JSON.stringify($json.model_request) }}',options:{timeout:25000,response:{response:{neverError:true,responseFormat:'json'}}}},{onError:'continueRegularOutput'}),
 node('f57fd8f4-840a-4aaa-8298-12101431c105','Render model result','code',2,[1000,-140],{jsCode:code('const request=$(\'Prepare request\').first().json.request;\nlet extraction=null;\ntry {const result=$input.first().json;extraction=JSON.parse(result.choices[0].message.content);} catch (_) {}\nreturn [{json:resolveTurn(request,extraction,'+JSON.stringify(inventory)+')}];')}),
 node('f57fd8f4-840a-4aaa-8298-12101431c106','Render preflight result','code',2,[1000,140],{jsCode:code('const request=$input.first().json.request;\nreturn [{json:resolveTurn(request,null,'+JSON.stringify(inventory)+')}];')}),
 node('f57fd8f4-840a-4aaa-8298-12101431c107','Return demo response','respondToWebhook',1.4,[1250,0],{respondWith:'json',responseBody:'={{ $json }}',options:{}})
];
const edge=name=>({node:name,type:'main',index:0});
const connections={
 'Demo webhook':{main:[[edge('Prepare request')]]},
 'Prepare request':{main:[[edge('Requires model?')]]},
 'Requires model?':{main:[[edge('Groq extract')],[edge('Render preflight result')]]},
 'Groq extract':{main:[[edge('Render model result')]]},
 'Render model result':{main:[[edge('Return demo response')]]},
 'Render preflight result':{main:[[edge('Return demo response')]]}
};
const workflow={name:'Accra Luxe Homes — TEXT DEMO (not production)',nodes,connections,active:false,settings:{executionOrder:'v1',saveDataSuccessExecution:'none',saveDataErrorExecution:'none',saveManualExecutions:false},pinData:{},meta:{templateCredsSetupCompleted:false},tags:[]};
writeFileSync(resolve(here,'n8n-lead-assistant-demo.json'),JSON.stringify(workflow,null,2)+'\n');
console.log('Generated n8n-lead-assistant-demo.json');
