# Accra Luxe Homes — AI Lead Assistant

**Status: text-only demo implementation; not deployed.** This portfolio project explores how an AI agent could reduce real-estate enquiry handling time while preserving accurate property information and human control of bookings.

## Product problem

Real-estate agents receive repetitive questions about availability, location, budget, rent terms and viewing arrangements. The intended product captures requirements, matches verified inventory, qualifies leads, and hands off sensitive or complex enquiries to an agent. The PRD documents the broader WhatsApp-first vision.

## What is implemented

- Structured enquiry extraction using a versioned prompt and JSON schema (Groq API).
- Deterministic lead scoring, filtering, lease arithmetic and response generation in JavaScript.
- Explicit demo consent, risk routing, currency clarification and isolation of Canadian sample inventory.
- Human-handoff and viewing-request signals only; no live booking, notifications or video delivery.
- Importable inactive n8n workflow, fictional listings, optional sandbox Supabase schema and save helper.
- 40 local policy scenarios and 10 additional smoke checks passed with mocked model extraction. No live model, n8n or database integration tests have been performed.

## Repository map

| File or folder | Purpose |
| --- | --- |
| [Product requirements](docs/PRD.md) | Original product scope, acceptance criteria and planned metrics |
| [Deployment guide](docs/DEPLOYMENT.md) | Local sandbox setup and remaining production gates |
| [Portfolio case study](docs/case_study.md) | Product thinking, implementation and honest evidence |
| [Workflow](build/n8n-lead-assistant-demo.json) | Inactive n8n import, with embedded policy and synthetic inventory |
| [Policy engine](build/lead-core.cjs) | Deterministic matching, qualification and safe response functions |
| [Database schema](build/schema.sql) | Proposed restricted Supabase schema |
| [Prompts](prompts/) | System prompt v1 and structured extraction schema |
| [Evaluation](evaluation/) | Forty scenarios, harness and reproducible local test results |
| [Evaluation report](docs/evaluation_report.md) | Scope of verification and next evaluation steps |

## Quick local start

Requires Node.js 18+ (tested with Node.js 24). No dependencies or credentials are needed for the mocked tests.

```sh
node evaluation/run-tests.cjs
```

For a controlled model-backed demo, follow the [deployment guide](docs/DEPLOYMENT.md). Use fictional data only. Do not activate the workflow publicly, use real customers' information, or commit credentials.

## Architecture (demo)

```mermaid
flowchart LR
  A[Authenticated test webhook] --> B[Consent and risk preflight]
  B -->|Eligible| C[Structured extraction via Groq]
  B -->|Blocked or clarification| D[Safe response]
  C --> E[Deterministic matching and scoring]
  F[Fictional listing inventory] --> E
  E --> D
  D --> G[JSON response and simulated handoff flags]
```

The original PRD's success measures are targets, not achieved business results. Live WhatsApp/Voiceflow ingress, live inventory and media, fallback model, database persistence in the workflow, human alert delivery and pilot measurement remain future integration work. The demo is not production-ready.
