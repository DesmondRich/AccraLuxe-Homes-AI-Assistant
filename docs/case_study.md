# Portfolio case study — Accra Luxe Homes AI Lead Assistant

## Opportunity
Real-estate enquiries often require repeated clarification of budget, preferred area, property type and rental terms. The product concept is an AI assistant that collects these requirements and surfaces appropriate listings for human follow-up.

## Product approach
The PRD defines the users, workflows, qualification rules, guardrails, acceptance criteria and proposed business metrics. For a first demonstration, scope was reduced to a private English-text flow with fictional Ghanaian and isolated Canadian sample inventory.

## Key design decisions
- Use the language model for structured extraction, not for calculating prices, inventing properties or booking viewings.
- Apply deterministic scoring and matching to known inventory; clarify missing currency, budget basis and lease details.
- Fail safely on risky or unsupported requests; represent human handoff explicitly.
- Start with a credentialed inactive n8n workflow and a restricted optional database schema, then integrate live channels and inventory only after validation.

## Demonstrable artefacts
A product requirements document, versioned prompt, structured response schema, generated n8n workflow, policy engine, synthetic inventory, database schema and evaluation suite. Local regression checks passed 40 scenarios and 28 smoke checks using mocked extraction.

## Current status and evidence boundary
The demo implementation is prepared, not deployed. Actual model extraction, n8n import, database access, channel integrations, real customer outcomes and timing metrics have not yet been validated. The PRD's expected business impact remains a hypothesis. The next milestone is a private, model-backed demo followed by staged end-to-end testing and a controlled pilot.
