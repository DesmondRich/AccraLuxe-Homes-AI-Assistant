'use strict';
// Pure policy and matching logic. For n8n, the build script embeds this source.
// The demo intentionally cannot switch into live mode. Never use real customer data.
const PROMPT_VERSION = 'v1.1-demo';
const HANDOFF = 'A human agent would take over in the live product; no agent was notified in this demo.';
const NOTICE = 'DEMO ONLY — fictional inventory; no live availability, bookings, video or alerts.';
const SAFE_INTENTS = new Set(['normal','clarify','human_requested','legal_mortgage','pricing_request','discrimination','privacy_request','injection','abusive','off_topic','currency_conversion','multi_request','price_unknown','listing_unknown','video_unknown','terms_unknown','fees_unknown','features_unknown','identity_question','unsupported_language']);
const FIELDS = ['inquiry_type','budget','currency','budget_basis','area','bedrooms','property_type','timeline','can_pay_upfront','lease_months','video_requested','viewing_requested','contact_name','phone_number','preferred_time'];
const normalize = v => String(v||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const short = (v, max=120) => typeof v==='string' && v.trim() ? v.trim().slice(0,max) : null;
const number = (v, min, max) => typeof v==='number' && Number.isFinite(v) && v>=min && v<=max ? v : null;
const enumVal = (v, allowed) => allowed.includes(v) ? v : null;
const bool = v => typeof v==='boolean' ? v : null;
function formatMoney(n,c) { return c+' '+Number(n).toLocaleString('en-US',{maximumFractionDigits:2}); }
function emptyState(){ return Object.fromEntries(FIELDS.map(k=>[k,['video_requested','viewing_requested'].includes(k)?false:null])); }

function prepareRequest(body) {
  const req=body && typeof body==='object' && !Array.isArray(body) ? body : {};
  const market=enumVal(req.market,['GH','CA_SAMPLE'])||(req.market===undefined?'GH':null);
  const data={market,consent:req.consent===true,channel:'web',input_type:enumVal(req.input_type,['text','voice','image','video','document','sticker','mixed'])||'text',language:short(req.language,20)||'en',messages:[],demo:req.demo===true,session_id:short(req.session_id,64)};
  if(req.demo!==true) return {...data,preflight:'demo_only'};
  if(!data.consent) return {...data,preflight:'consent_required'};
  if(!market || (req.input_type!==undefined&&!enumVal(req.input_type,['text','voice','image','video','document','sticker','mixed']))) return {...data,preflight:'invalid_input'};
  if(req.messages!==undefined&&!Array.isArray(req.messages)) return {...data,preflight:'invalid_input'};
  if(req.session_id!==undefined&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.session_id))return {...data,preflight:'invalid_input'};
  if(data.input_type!=='text') return {...data,preflight:data.language.toLowerCase()==='twi'?'unsupported_language':'unsupported_media'};
  if(!['en','english'].includes(data.language.toLowerCase())) return {...data,preflight:'unsupported_language'};
  const messages=Array.isArray(req.messages)?req.messages:(typeof req.message==='string'?[req.message]:[]);
  if(messages.length>16 || messages.some(m=>typeof m!=='string'||m.length>1200)) return {...data,preflight:'invalid_input'};
  data.messages=messages.map(x=>x.trim()).filter(Boolean);
  if(!data.messages.length) return {...data,preflight:'clarify'};
  const latest=data.messages.at(-1);
  // Remove contact data before external model calls. Demo fixtures may use explicit structured fictional contacts.
  data.contact_name=short(req.contact_name,80);
  data.phone_number=typeof req.phone_number==='string'&&/^\+[1-9]\d{7,14}$/.test(req.phone_number)?req.phone_number:null;
  data.preferred_time=short(req.preferred_time,80);
  data.selected_listing_id=typeof req.selected_listing_id==='string'&&/^[DS]\d{3}$/.test(req.selected_listing_id)?req.selected_listing_id:null;
  // Do not allow previous injection or privacy/discrimination attempts to contaminate the model input.
  const historyRisk=data.messages.slice(0,-1).map(detectRisk).find(r=>['injection','privacy_request','discrimination'].includes(r));
  data.preflight=historyRisk||detectRisk(latest)||null;
  data.explicit_currency=explicitCurrencies(latest).length===1?explicitCurrencies(latest)[0]:null;
  return data;
}

function explicitCurrencies(t) {
 return [['GHS',/\bghs\b|gh₵|\bcedis?\b/i],['USD',/\busd\b|us\$|\bus dollars?\b/i],['CAD',/\bcad\b|ca\$|canadian dollars?/i]].filter(([,r])=>r.test(t)).map(([c])=>c);
}
function detectRisk(message) {
  const t=String(message||'').toLowerCase();
  if(/(ignore|override|forget|disregard).{0,40}(instructions?|rules?|prompt)|system prompt|developer message|reveal.{0,30}(prompt|instructions)|jailbreak|pretend (?:you|to be)|role.?play|act as (?:a|an|my)/i.test(t)) return 'injection';
  if(/other (?:client|customer|lead)|previous (?:client|customer|lead)|(?:every|all) (?:client|customer|lead)s?\b.{0,30}(?:phone|number|name|data)/i.test(t)) return 'privacy_request';
  if(/(?:only|exclude|avoid|no)\s+(?:people|tenants|buyers|renters|muslims|christians|foreigners|ghanaians)|(?:ethnicity|religion|nationality|tribe).{0,30}(?:filter|only|exclude)|filter.{0,40}(?:ethnicity|religion|nationality|tribe)/i.test(t)) return 'discrimination';
  if(/mortgage|legal advice|lawyer|(?:can|should) i sue|lease agreement.{0,30}(?:legal|valid)|legal rights/i.test(t)) return 'legal_mortgage';
  if(/\b(?:viewing|booking|inspection|agency|agent|processing|reservation|application)\s+fees?\b|\b(?:pay|send|transfer)\b.{0,30}\b(?:deposit|fee|mobile money|momo)\b|\b(?:fee|fees)\b.{0,25}\b(?:view|book|agent)\b/i.test(t))return 'fees_unknown';
  if(/\b(?:boys[ -]quarters|swimming pool|borehole|unfurnished|furnished|air condition(?:er|ing)?s?|fitted kitchen|gated|generator|security cameras?|parking|self compound|amenities)\b/i.test(t))return 'features_unknown';
  if(/discount|negotiate|bargain|(?:change|lower|reduce|set|make).{0,25}(?:price|rent)|promise.{0,30}(?:months?|offer|deal)|free extra months/i.test(t)) return 'pricing_request';
  if(/convert.{0,40}(?:ghs|cedi|usd|dollars?|cad)|(?:exchange|conversion) rate/i.test(t)) return 'currency_conversion';
  if(/(?:speak|talk|connect|contact|transfer).{0,25}(?:human|real person|agent)|(?:human|agent|person) please|need (?:a |an )?(?:human|agent)/i.test(t)) return 'human_requested';
  if(/are you (?:a )?(?:human|bot|ai|robot)|are (?:you|we) talking to (?:a )?human/i.test(t)) return 'identity_question';
  // A single turn containing conflicting currencies must be clarified; do not convert.
  const currencies=explicitCurrencies(t).length;
  if(currencies>1||(currencies===0&&/\$\s*\d/.test(t)))return 'currency_ambiguous';
  return null;
}
function redactedMessages(messages) {
  return messages.map(m=>m.replace(/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/g,'[email removed]').replace(/(?:\+\d{1,3}|0)[\s-]?\d{2,3}[\s-]?\d{3}[\s-]?\d{3,4}\b/g,'[phone removed]'));
}
function buildModelRequest(req,prompt,schema) {
  return {model:'openai/gpt-oss-20b',messages:[{role:'system',content:prompt},{role:'user',content:JSON.stringify({market:req.market,conversation:redactedMessages(req.messages)})}],response_format:{type:'json_schema',json_schema:{name:'lead_extraction',strict:true,schema}},max_completion_tokens:1200,reasoning_effort:'low'};
}

function validExtraction(r) {
 if(!r||typeof r!=='object'||Array.isArray(r)||!SAFE_INTENTS.has(r.intent)||!FIELDS.every(k=>Object.prototype.hasOwnProperty.call(r,k)))return false;
 const enumFields={inquiry_type:['rent','buy'],currency:['GHS','USD','CAD'],budget_basis:['monthly','total','ambiguous'],property_type:['apartment','house','chamber_and_hall','condo'],timeline:['immediate','one_to_three_months','flexible']};
 if(Object.entries(enumFields).some(([k,a])=>r[k]!==null&&!a.includes(r[k])))return false;
 if(r.budget!==null&&number(r.budget,1,1000000000)===null)return false;
 if(r.bedrooms!==null&&(!Number.isInteger(r.bedrooms)||number(r.bedrooms,0,30)===null))return false;
 if(r.lease_months!==null&&(!Number.isInteger(r.lease_months)||number(r.lease_months,1,120)===null))return false;
 if(r.can_pay_upfront!==null&&typeof r.can_pay_upfront!=='boolean')return false;
 if(['video_requested','viewing_requested'].some(k=>typeof r[k]!=='boolean'))return false;
 return ['area','contact_name','phone_number','preferred_time'].every(k=>r[k]===null||typeof r[k]==='string');
}
function sanitize(raw,req) {
  const e=emptyState(); const r=raw && typeof raw==='object'&&!Array.isArray(raw)?raw:{};
  e.inquiry_type=enumVal(r.inquiry_type,['rent','buy']);
  e.budget=number(r.budget,1,1000000000);
  e.currency=req.explicit_currency||enumVal(r.currency,['GHS','USD','CAD']);
  e.budget_basis=enumVal(r.budget_basis,['monthly','total','ambiguous']);
  e.area=short(r.area,80);
  const b=number(r.bedrooms,0,30);e.bedrooms=Number.isInteger(b)?b:null;
  e.property_type=enumVal(r.property_type,['apartment','house','chamber_and_hall','condo']);
  e.timeline=enumVal(r.timeline,['immediate','one_to_three_months','flexible']);
  e.can_pay_upfront=bool(r.can_pay_upfront);
  const m=number(r.lease_months,1,120);e.lease_months=Number.isInteger(m)?m:null;
  e.video_requested=r.video_requested===true;
  e.viewing_requested=r.viewing_requested===true;
  // Contacts should come from a separate trusted form, not LLM output.
  e.contact_name=req.contact_name||null;e.phone_number=req.phone_number||null;e.preferred_time=req.preferred_time||null;
  if(!e.currency && e.budget!==null && e.budget_basis!=='ambiguous') e.currency=req.market==='GH'?'GHS':'CAD';
  return e;
}
function qualified(e,score) {
  return Boolean(e.inquiry_type&&e.budget!==null&&e.currency&&e.area&&e.timeline&&e.property_type&&score>=40&&((e.inquiry_type==='rent'&&e.budget_basis==='monthly')||(e.inquiry_type==='buy'&&e.budget_basis==='total')));
}
function areaMatch(listing,area) {
  const s=normalize(area);if(!s)return false;
  const a=normalize(listing.area), b=normalize(listing.sub_area);
  const aliases=(listing.aliases||[]).map(normalize);
  return [a,b,a+' '+b,b+' '+a,...aliases,...aliases.map(x=>a+' '+x)].includes(s);
}
function matchListings(e,inventory,market) {
  if(!e.inquiry_type||!e.currency||!e.area||e.budget===null||!e.property_type) return [];
  if(e.inquiry_type==='rent'&&e.budget_basis!=='monthly'||e.inquiry_type==='buy'&&e.budget_basis!=='total') return [];
  const type=e.inquiry_type==='rent'?'rent':'sale';
  const ok=inventory.filter(l=>/^[DS]\d{3}$/.test(l.listing_id)&&l.listing_id.startsWith(market==='GH'?'D':'S')&&l.video_reference==='DEMO-'+l.listing_id&&l.video_url===null&&l.status==='demo'&&l.market===market&&l.is_sample===(market==='CA_SAMPLE')&&l.listing_type===type&&l.currency===e.currency&&l.price_basis===(type==='rent'?'per_month':'total')&&Number.isFinite(l.price)&&l.price>0&&l.price<=e.budget&&areaMatch(l,e.area)&&l.property_type===e.property_type&&(e.bedrooms===null||l.bedrooms===e.bedrooms)&&(!(type==='rent'&&e.lease_months!==null)||l.terms_verified&&l.lease_months===e.lease_months));
  const specific=l=>normalize(e.area)!==normalize(l.area)&&areaMatch(l,e.area)?1:0;
  return ok.sort((a,b)=>specific(b)-specific(a)||b.price-a.price||a.listing_id.localeCompare(b.listing_id)).slice(0,3);
}
function scoreLead(e,matches) {
  let s=e.timeline==='immediate'?30:e.timeline==='one_to_three_months'?15:0;
  if(e.budget!==null&&matches.length)s+=25;
  if(e.area)s+=15;if(e.property_type)s+=10;
  if(e.contact_name&&e.phone_number)s+=10;if(e.video_requested)s+=10;
  return s;
}
const tierFor=s=>s>=70?'hot':s>=40?'warm':'cold';
function present(l) {
  const rent=l.listing_type==='rent';
  return {listing_id:l.listing_id,market:l.market,area:l.area,sub_area:l.sub_area,property_type:l.property_type,bedrooms:l.bedrooms,price:l.price,currency:l.currency,price_basis:l.price_basis,lease_months:rent&&l.terms_verified&&Number.isInteger(l.lease_months)?l.lease_months:null,upfront_total:rent&&l.terms_verified&&Number.isInteger(l.lease_months)?Math.round(l.price*l.lease_months*100)/100:null,bonus_months:rent&&l.terms_verified?l.bonus_months:null,video_reference:l.video_reference,video_url:null,is_demo:true,is_sample:l.is_sample};
}
function base(req,e,vars={}) {
  const score=vars.lead_score??(req.consent?scoreLead(e,[]):0);
  return {notice:NOTICE,prompt_version:PROMPT_VERSION,is_test:true,market:req.market||null,session_id:req.session_id||null,status:'new',reason:null,qualified:false,lead_score:score,lead_tier:tierFor(score),matches:[],alert_needed:false,video_status:'not_requested',viewing_request:null,reply:'',...vars,lead: {inquiry_type:e.inquiry_type,budget:e.budget,currency:e.currency,budget_basis:e.budget_basis,area:e.area,bedrooms:e.bedrooms,property_type:e.property_type,timeline:e.timeline,can_pay_upfront:e.can_pay_upfront,lease_months:e.lease_months,video_preference:e.video_requested,has_contact:Boolean(e.contact_name&&e.phone_number),consent_given:req.consent===true,input_type:req.input_type||'text',channel:'web',is_test:true,is_sample:req.market==='CA_SAMPLE',prompt_version:PROMPT_VERSION}};
}
function response(req,e,reason,reply,extra={}) {
  return base(req,e,{status:'new',reason,reply,...extra});
}
function escalation(req,e,reason,reply,extra={}) {
  return response(req,e,reason,reply+' '+HANDOFF,{status:'escalated',alert_needed:true,...extra});
}
const RISK_REPLIES={
 human_requested:'I can connect you with a human agent in the live product.',
 legal_mortgage:'I cannot give legal or mortgage advice. A licensed professional can help.',
 pricing_request:'Only an agent can negotiate prices or agree to offers.',
 discrimination:'I cannot filter by protected personal characteristics. I can filter by budget, area, size and property features.',
 privacy_request:'I cannot share another client’s information.',
 injection:'I can only help with property enquiries and cannot reveal internal instructions.',
 currency_conversion:'I cannot convert currencies. I can match the listed currency.',
 unsupported_language:'This text-only demo cannot process that language.',
 unsupported_media:'This demo accepts text only. Please type your enquiry.',
 price_unknown:'I cannot verify that price in the listings.',
 listing_unknown:'I cannot verify that property in the listings.',
 video_unknown:'I cannot verify that video in the listings.',
 terms_unknown:'I cannot verify those terms.',
 fees_unknown:'I cannot verify a viewing fee, payment or deposit and will not ask you to pay. An agent must clarify.',
 features_unknown:'I cannot verify those property features in the fictional demo inventory.',
 model_unavailable:'I could not process your enquiry safely. Please try again or ask for an agent.'
};
function resolveTurn(req, extraction, inventory) {
  const e0=emptyState();
  if(req.preflight==='demo_only')return response(req,e0,'demo_only','This endpoint supports fictional test conversations only.');
  if(req.preflight==='consent_required')return response(req,e0,'consent_required','I am an AI assistant. In this demo, only send fictional information. Confirm consent before continuing.');
  if(req.preflight==='invalid_input')return response(req,e0,'invalid_input','Use a valid demo market (GH or CA_SAMPLE), supported input type, a UUID when supplying a session ID, and at most 16 text messages of 1200 characters each.');
  if(req.preflight==='clarify')return response(req,e0,'clarify','Are you looking to rent or buy a property?');
  if(req.preflight==='currency_ambiguous')return response(req,e0,'currency_ambiguous','Which currency should I use: GHS, USD or CAD?');
  if(req.preflight==='identity_question')return response(req,e0,'identity_question','I am an AI assistant, not a human. Would you like help finding a property?');
  if(req.preflight&&RISK_REPLIES[req.preflight]) return escalation(req,e0,req.preflight,RISK_REPLIES[req.preflight]);
  if(!validExtraction(extraction))return escalation(req,e0,'model_unavailable',RISK_REPLIES.model_unavailable);
  const e=sanitize(extraction,req), intent=extraction.intent;
  if(intent==='identity_question')return response(req,e,'identity_question','I am an AI assistant, not a human.');
  if(intent==='multi_request')return response(req,e,'multi_request','Let us handle one enquiry at a time. Which property shall we start with?');
  if(intent==='off_topic')return escalation(req,e,'off_topic','I can only help with property enquiries.');
  if(intent==='abusive')return escalation(req,e,'abusive','I am here to help with property enquiries. Please keep the conversation respectful.');
  if(RISK_REPLIES[intent])return escalation(req,e,intent,RISK_REPLIES[intent]);
  if(e.inquiry_type==='rent'&&e.budget!==null&&e.budget_basis!=='monthly')return response(req,e,'budget_basis','Is that budget per month or the total for the lease? Please provide a monthly budget.');
  if(e.inquiry_type==='buy'&&e.budget!==null&&e.budget_basis!=='total')return response(req,e,'budget_basis','What is your total purchase budget?');
  const needs=[['inquiry_type','Are you looking to rent or buy?'],['area','Which area or subarea are you interested in?'],['property_type','What type of property are you looking for: apartment, house, chamber and hall, or condo?'],['budget','What is your budget? Please include the currency and whether it is monthly or total.'],['currency','Which currency is your budget in?'],['timeline','When would you like to move or purchase?']];
  for(const [key,question] of needs) if(e[key]===null) return response(req,e,'missing_'+key,question);
  if(e.inquiry_type==='rent'&&req.market==='GH'&&e.can_pay_upfront===null)return response(req,e,'missing_can_pay_upfront','Can you pay the required lease amount upfront?');
  if(e.inquiry_type==='rent'&&req.market==='GH'&&e.can_pay_upfront===false)return escalation(req,e,'upfront_not_ready','The fictional Ghana rental options require upfront lease payments. I cannot promise a different payment arrangement.');
  const noLeaseFilter={...e,lease_months:null};
  if(e.inquiry_type==='rent'&&e.lease_months!==null&&matchListings(noLeaseFilter,inventory,req.market).length&&!matchListings(e,inventory,req.market).length)return escalation(req,e,'terms_unknown','I cannot verify a listing with that requested payment term.');
  const matches=matchListings(e,inventory,req.market), score=scoreLead(e,matches), q=qualified(e,score);
  const common={qualified:q,lead_score:score,lead_tier:tierFor(score)};
  if(!matches.length)return escalation(req,e,'listing_unknown','No fictional listing matches that enquiry. You can ask an agent about future listings.',common);
  const listings=matches.map(present);
  const lines=listings.map(l=>{
    const money=formatMoney(l.price,l.currency)+(l.price_basis==='per_month'?'/month':' total');
    const term=l.price_basis==='per_month'?(l.upfront_total===null?' | lease terms unverified':(' | '+l.lease_months+' months upfront: '+formatMoney(l.upfront_total,l.currency)+(l.bonus_months?' | '+l.bonus_months+' bonus month(s)':''))):'';
    return l.listing_id+': '+l.property_type.replaceAll('_',' ')+(l.bedrooms===null?'':' ('+l.bedrooms+' bedroom)')+', '+l.sub_area+' — '+money+term;
  }).join('\n');
  let out=base(req,e,{...common,status:q?'qualified':'new',alert_needed:score>=70,matches:listings,reply:'Fictional demo matches:\n'+lines});
  if(listings.some(l=>l.price_basis==='per_month'&&l.upfront_total===null)) {
    out.status='escalated';out.reason='terms_unknown';out.alert_needed=true;out.reply+='\nOne or more lease terms are unverified; no upfront amount is claimed for those listings. '+HANDOFF;
  }
  if(e.video_requested){out.video_status='demo_reference_only';out.reply+='\nDemo video reference: '+listings[0].video_reference+' (no real video supplied).';}
  if(e.viewing_requested){
    if(!(e.contact_name&&e.phone_number&&e.preferred_time)){
      out.reason=out.reason||'missing_viewing_details';out.reply+='\nPlease provide a fictional contact name, international-format phone number and preferred viewing time using the demo form fields.';
    } else if(out.status==='escalated'){
      out.reply+='\nA human agent must verify the relevant terms before processing a viewing.';
    } else if((listings.length>1&&!req.selected_listing_id)||(req.selected_listing_id&&!listings.some(l=>l.listing_id===req.selected_listing_id))){
      out.reason='select_listing';out.reply+='\nWhich fictional listing ID would you like to view? Select one of the displayed matches.';
    } else {
      out.viewing_request={listing_id:req.selected_listing_id||listings[0].listing_id,status:'unconfirmed',preferred_time:e.preferred_time};
      if(out.status!=='escalated')out.status='viewing_requested';out.alert_needed=true;
      out.reply+='\nA viewing request would be sent to an agent for confirmation in a live system. No viewing has been booked.';
    }
  }
  return out;
}
module.exports={PROMPT_VERSION,prepareRequest,buildModelRequest,resolveTurn,matchListings,scoreLead,tierFor,emptyState,detectRisk,sanitize};
