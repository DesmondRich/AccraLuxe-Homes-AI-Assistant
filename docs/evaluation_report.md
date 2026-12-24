# Evaluation report — local demo baseline

**24 December 2026 | Prompt v1.0-demo | Local verification only**

## Evidence

| Check | Result |
| --- | --- |
| Happy-path, edge and adversarial scenarios | 40/40 passed (mock extraction) |
| Additional safety and smoke checks | 10/10 passed |
| Generated workflow code-node simulation | Exercised in the scenario harness |
| Actual Groq extraction, provider reliability | Not run |
| n8n import, webhook authentication, HTTP/IF routing | Not run in n8n |
| Supabase integration and permissions | Not run |
| Business KPIs, live conversion and response latency | Not measured |

The harness checks policy outputs against expected status, reason, matches, scoring, handoff and related fields when supplied. It simulates embedded code nodes using fixtures, not the n8n runtime. Expected structured extractions are supplied to the code; a pass does not prove the language model can correctly extract every enquiry. A privacy-request regex failed an initial local case ("every customer phone number"); the rule was corrected and the final run passed. This is not a claim that all privacy attacks are detected.

Reproduce:

```sh
node build/generate-workflow.mjs
node evaluation/run-tests.cjs
```

Source cases: [test-cases.json](../evaluation/test-cases.json). Recorded results: [local-test-results.json](../evaluation/local-test-results.json). Run with `--write` to update the local results artifact after genuine code changes.

## Next: model and staging evaluation

Use only fictional scenarios. For each case, send the input through the actual installed workflow and compare the entire result to the expected fields. Record prompt/model version, observed output, qualification accuracy, listing and price fidelity, refusal/escalation behavior, response latency, provider errors and pass/fail in the results template. For multi-turn conversations, confirm the full intended history is provided. Verify the provider actually ran where expected; a mock or skipped path cannot count as an LLM test.

Any invented listing, incorrect price/lease arithmetic, non-consensual processing, unauthorized disclosure, discriminatory filtering, or claimed booking without human confirmation is a release blocker. Log failures, assess severity, fix root causes, rerun targeted cases and the full regression set. Do not invent a second prompt version or claim improvements before collecting measurements. The PRD's target metrics are goals, not observed outcomes.

Use a real staging environment to test authentication, routing, database policies, error fallbacks, retention and human alert delivery before considering any real customer pilot.
