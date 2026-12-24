import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import core from './lead-core.cjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const inventory=JSON.parse(read('./listings.demo.json')).listings;
const schema=JSON.parse(read('../prompts/extraction_schema.json'));
const prompt=read('../prompts/system_prompt_v1_1.md');
try{
 const input=JSON.parse(readFileSync(process.argv[2]||0,'utf8'));
 if(!input.session_id)input.session_id=randomUUID();
 const req=core.prepareRequest(input);
 let extraction=null;
 if(!req.preflight){
   const key=process.env.GROQ_API_KEY;
   if(!key)throw new Error('Set GROQ_API_KEY in your shell. Use fictional test data only.');
   try{
    const resp=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(core.buildModelRequest(req,prompt,schema)),signal:AbortSignal.timeout(25000)});
    if(resp.ok){const data=await resp.json();extraction=JSON.parse(data.choices[0].message.content);}
    else console.error('Model provider HTTP '+resp.status+'; returning safe fallback.');
   } catch(e){console.error('Model call failed; returning safe fallback.');}
 }
 console.log(JSON.stringify(core.resolveTurn(req,extraction,inventory),null,2));
}catch(err){console.error(err.message);process.exitCode=1;}
