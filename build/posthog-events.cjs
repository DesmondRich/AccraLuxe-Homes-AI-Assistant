'use strict';
// Metadata-only telemetry for the fictional opt-in demo. Never forward request,
// response, model text, customer/session IDs, listing IDs, errors or credentials.
function demoId() {
  // Correlation ID only, not a secret or a security/authorization identifier.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const n = Math.floor(Math.random() * 16);
    return (c === 'x' ? n : (n & 3) | 8).toString(16);
  });
}
function count(v) { return Number.isSafeInteger(v) && v >= 0 ? v : null; }
function elapsed(start, end) {
  return Number.isFinite(start) && Number.isFinite(end) && end >= start ? end - start : null;
}
function buildPostHogEvents({optIn, response, model, start, end}) {
  if (optIn !== true || response?.is_test !== true || response.lead?.consent_given !== true ||
      ['demo_only', 'invalid_input', 'consent_required'].includes(response.reason)) {
    return {product: null, generation: null};
  }
  const time = new Date(end).toISOString();
  const trace = demoId(), distinct = 'demo-' + demoId();
  const event = (name, properties) => ({
    event: name, uuid: demoId(), distinct_id: distinct, timestamp: time,
    options: {process_person_profile:false}, properties
  });
  const allowedReasons = ['clarify','currency_ambiguous','identity_question','unsupported_media',
    'unsupported_language','human_requested','legal_mortgage','pricing_request','discrimination',
    'privacy_request','injection','currency_conversion','fees_unknown','features_unknown','price_unknown',
    'listing_unknown','video_unknown','terms_unknown','multi_request','off_topic','abusive',
    'budget_basis','missing_inquiry_type','missing_area','missing_property_type','missing_budget',
    'missing_currency','missing_timeline','missing_can_pay_upfront','upfront_not_ready',
    'missing_viewing_details','select_listing','model_unavailable'];
  const props = {
    environment:'synthetic_demo', prompt_version:'v1.1-demo',
    demo_trace_id:trace, model_called:!!model,
    outcome: ['new','qualified','escalated','viewing_requested'].includes(response.status) ? response.status : 'other',
    reason: response.reason === null ? 'none' : (allowedReasons.includes(response.reason) ? response.reason : 'other'),
    qualified:response.qualified === true,
    match_count: Array.isArray(response.matches) ? Math.min(3,response.matches.length) : 0,
    handoff_requested:response.alert_needed === true,
    duration_ms:elapsed(start,end)
  };
  const product = event('lead_demo_turn_completed',props);
  if (!model) return {product,generation:null};
  const status = Number.isInteger(model.httpStatus) && model.httpStatus >= 100 && model.httpStatus <= 599 ? model.httpStatus : null;
  const error = status === null ? 'transport_or_node_error' : status < 200 || status > 299 ? 'provider_http_error' :
    response.reason === 'model_unavailable' ? 'invalid_model_output' : null;
  const gen = {
    environment:'synthetic_demo',prompt_version:'v1.1-demo',
    $ai_trace_id:trace,$ai_session_id:null,$ai_span_id:demoId(),$ai_span_name:'lead_extraction',
    $ai_provider:'groq',$ai_model:'openai/gpt-oss-20b',$ai_is_error:error!==null,
  };
  const latency=elapsed(model.startedAt,model.endedAt);
  if(latency!==null)gen.$ai_latency=latency/1000;
  if(status!==null)gen.$ai_http_status=status;
  if(error)gen.$ai_error=error;
  const input=count(model.inputTokens),output=count(model.outputTokens);
  if(input!==null)gen.$ai_input_tokens=input;
  if(output!==null)gen.$ai_output_tokens=output;
  return {product,generation:event('$ai_generation',gen)};
}
module.exports={buildPostHogEvents};
