# Deployment guide — controlled local demo

The committed workflow is inactive. Start with a private, local text demo; this is not the production rollout in the PRD. No customer data, real listings, contact details or API keys should enter this demo. The JSON was generated and its embedded JavaScript exercised locally, but the actual n8n import and service connections still require verification.

## 1. Get the files

Clone the repository or download it as a ZIP from GitHub, then start a terminal inside the repository directory.

```sh
git clone https://github.com/DesmondRich/AccraLuxe-Homes-AI-Assistant.git
cd AccraLuxe-Homes-AI-Assistant
node evaluation/run-tests.cjs
```

If Node is installed, this runs entirely offline with mock extraction. To regenerate the workflow after changing the policy, inventory or prompt:

```sh
node build/generate-workflow.mjs
node evaluation/run-tests.cjs
```

Commit the regenerated JSON with the source changes after tests pass. For the optional observability variant, run `node build/generate-posthog-workflow.mjs` and `node evaluation/posthog-test.cjs` as well. See [PostHog setup and exercises](POSTHOG.md); the original workflow does not send telemetry.

## 2. Import the n8n workflow

1. Start your existing local n8n Docker installation and open its local editor (commonly http://localhost:5678). Use the existing container and persistent volume; do not recreate or erase them. Keep it private and restrict network access.
2. Create a new workflow and use its menu to import from file. Select `build/n8n-lead-assistant-demo.json`.
3. Open **Demo webhook**. Select or create a Header Auth credential with header name `X-Demo-Token` and a strong random secret stored in your credential manager. This is separate from the Groq credential.
4. Open **Groq extract**. Create another Header Auth credential with name `Authorization` and value `Bearer YOUR_GROQ_API_KEY`. Use your own Groq account; never paste the key into the workflow source or commit it. The configured model is `openai/gpt-oss-20b`; check its availability and strict structured-output support before the live test.
5. Save without activating or publishing. Select the **test** webhook URL and start listening for a test event. Imported node versions may require adjustment to your installed n8n version.
6. Run the sample from a local terminal, replacing TEST_WEBHOOK_URL with the exact test URL copied from your editor. Set DEMO_TOKEN privately (macOS zsh: `read -s DEMO_TOKEN`; press Enter, then paste the token and press Enter). Do not share your terminal history or token.

```sh
curl --fail-with-body -X POST 'TEST_WEBHOOK_URL' \
  -H "X-Demo-Token: $DEMO_TOKEN" \
  -H 'Content-Type: application/json' \
  --data @build/example-request.json
```

The expected response is a JSON object containing a demo notice, lead score and tier, inquiry fields, matching fictional listings and a video reference (not a real video). For this example, a correctly extracted inquiry should match D002 at GHS 3,500/month with 24 months upfront (GHS 84,000), plus the stated two bonus months. This is an expected result, not a live test record. Any model errors must return a safe fallback and no matches.

Repeat with consent set to false: the preflight must return `consent_required` without a model call. Test invalid credentials, a simulated pricing override attempt, a prompt-injection attempt, a Canadian sample market request and provider failure. Do not activate a public webhook.

Reference: [n8n workflow import and export](https://docs.n8n.io/workflows/export-import/), [Groq structured outputs](https://console.groq.com/docs/structured-outputs).

## 3. Optional terminal demo with the live extraction model

Use a current Node.js runtime (18 or newer). Load your key into the shell securely. For example in macOS zsh, run `read -s GROQ_API_KEY` and enter the key without echo; then `export GROQ_API_KEY`.

```sh
node build/run-demo.mjs build/example-request.json > result.json
cat result.json
unset GROQ_API_KEY
```

No local environment file is loaded automatically. `.env.example` documents the needed variables; use shell environment variables or the n8n credential store. Each separate demo conversation should use a new UUID `session_id` (e.g. `uuidgen`); omitting it in the terminal runner generates one automatically. Send up to 16 user messages (each up to 1,200 characters) including relevant prior messages; the webhook is stateless and does not fetch history. The test caller provides `demo: true`, `consent: true`, an English text request and `market: "GH"` or `"CA_SAMPLE"`. Consent here is a demo flag, not a production consent or identity system. The model receives text for extraction; redaction is limited to obvious phone/email patterns, so never use real personal data. Structured fictional contact fields are only for illustrating unconfirmed viewing requests.

## 4. Audit private inventory before any live integration

The public demo has deliberately separate D/S fixture identifiers. Never copy the live Google Sheet, CSV exports, private video URLs, or Baseline data into the public repository or generated workflow. Keep the private Listings Library as the canonical source. Download its Ghana, Canada and Videos tabs as CSV files in a local ignored `private/` directory. Then run:

```sh
node evaluation/inventory-audit-test.mjs
node build/audit-private-inventory.mjs private/Ghana.csv private/Canada.csv private/Videos.csv > private/inventory-audit.json
```

The audit flags missing/non-available status, unsupported property types, market/sample mismatch, malformed prices, invalid rent arithmetic, unresolved lease range, duplicate/orphan IDs, structurally invalid video URLs and bedroom/title mismatches. It never opens video links, emits them, or verifies actual availability, terms, media content or rights. Even structurally eligible rows still require an agent's current verification. Unknown status is not available. Canadian commercial listings stay out of residential scope; never apply Ghana annual upfront payments to Canadian samples.

When several demo matches are shown, pass a fictional `selected_listing_id` (D/S namespace) only after the tester chooses one. It must be among the current matches. A handoff for unverified terms precludes creating a viewing request. Requests for unverified fees or mandatory amenities escalate; no payment is requested. The reply is plain text; scores and routing metadata are for an authorized operator, not customer-facing messages. The demo still has no production authentication, session ownership, payment, viewing confirmation, or private Sheets connection.

## 5. Optional sandbox database

Only after the test above succeeds:

1. Create a separate NEW Supabase sandbox project, not your existing production database.
2. Open SQL Editor, paste `build/schema.sql`, review and run. Confirm the leads table has RLS enabled and no anon/authenticated access. Check the schema, role grants and constraints before continuing. Do not run on an existing leads table.
3. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in your local shell (the save helper expects the server-only legacy JWT service role key). The service role bypasses RLS; never place it in a browser/client, GitHub or a shared screenshot. Use the demo project only.
4. For a text-only synthetic and consented result with a valid session UUID, run:

```sh
node build/save-demo-lead.mjs result.json
unset SUPABASE_SERVICE_ROLE_KEY SUPABASE_URL
```

Verify that only the allowed demo lead fields were written, no contact data or full transcript was stored, and no fake timestamps appear. The script upserts by session UUID. The workflow does not write to Supabase automatically. The purge function is provided but not scheduled; confirm a retention policy and test it in the sandbox before scheduling deletion.

## 6. Before any pilot or deployment

- [ ] Import the workflow successfully; test both branches, header rejection and provider error.
- [ ] Run the live extraction model on all 40 scenarios; record failures, latency and cost. Do not claim accuracy or conversion improvements from mock tests.
- [ ] Verify the database schema, privileges, upsert and retention; implement secure server-side sessions, consent and deletion.
- [ ] Replace fictional listings with a validated, private source of truth for availability, exact lease terms and authorized video URLs; fail closed on stale/unknown data.
- [ ] Integrate Voiceflow and WhatsApp (including media/voice and channel authentication); add rate limits, input sanitization, PII handling and secure audit logging.
- [ ] Add the fallback model, retry/error handling, durable alerts and real human-agent handoff (including Discord if retained).
- [ ] Only a human can confirm a viewing; record real timestamps/events and implement opt-out.
- [ ] Run adversarial, load and end-to-end acceptance testing on a private staging environment. Do not publish credentials, logs or real leads.
- [ ] Pilot with approved testers, measure the original PRD KPIs and only then approve production changes.

The demo makes deliberately conservative scope decisions: English text only, monthly rent basis and upfront-payment clarification required before matching, and immediate off-topic/abuse escalation rather than repeated-strike routing. Canadian records are isolated as fictional samples. Live links, media, notifications and bookings are deliberately absent. These simplify a portfolio demonstration without silently promising full PRD compliance.
