// Optional, explicit sandbox-only save of a demo result. No PII or transcript is sent.
// Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node build/save-demo-lead.mjs result.json
import {readFileSync} from 'node:fs';
try {
 const result=JSON.parse(readFileSync(process.argv[2]||0,'utf8'));
 if(result.is_test!==true||result.lead?.is_test!==true||result.lead?.consent_given!==true)throw new Error('Only consented synthetic demo results can be saved.');
 if(result.prompt_version!=='v1.1-demo'||!['new','qualified','viewing_requested','escalated'].includes(result.status)||result.viewing_request?.status==='confirmed'||(result.matches||[]).some(m=>!m.is_demo||!(/^[DS]\d{3}$/).test(m.listing_id)||m.video_url!==null))throw new Error('Only unconfirmed v1.1 fictional demo results are accepted.');
 if(result.lead.input_type!=='text')throw new Error('Only text demo results can be saved by this helper.');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(result.session_id||''))throw new Error('A UUID session_id is required.');
 if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw new Error('Set the sandbox Supabase URL and server-only legacy service-role JWT locally.');
 const base=new URL(process.env.SUPABASE_URL);
 if(base.protocol!=='https:'||!base.hostname.endsWith('.supabase.co'))throw new Error('Use a hosted sandbox project URL (https://PROJECT.supabase.co).');
 const allowed=['inquiry_type','budget','currency','budget_basis','area','bedrooms','property_type','timeline','can_pay_upfront','lease_months','video_preference','consent_given','channel','input_type','is_test','is_sample','prompt_version'];
 const l=Object.fromEntries(allowed.map(k=>[k,result.lead[k]??null]));
 const now=new Date().toISOString();
 const row={...l,session_id:result.session_id,status:result.status,escalation_reason:result.status==='escalated'?result.reason:null,lead_score:result.lead_score,lead_tier:result.lead_tier,qualified:result.qualified,alert_needed:result.alert_needed,matched_listing_id:result.matches?.[0]?.listing_id||null,updated_at:now};
 // Do not fabricate response times or send video/confirmation timestamps.
 // POST upsert merges only supplied columns. created_at remains the DB default.
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const url=new URL('/rest/v1/leads?on_conflict=session_id',base);
 const resp=await fetch(url,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(row),signal:AbortSignal.timeout(20000)});
 if(!resp.ok)throw new Error('Supabase write failed (HTTP '+resp.status+'). Check schema and credentials; no key or row printed.');
 console.log('Sandbox demo lead saved.');
}catch(e){console.error(e.message);process.exitCode=1;}
