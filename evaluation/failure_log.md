# Failure log

| Stage | Issue | Resolution | Status |
| --- | --- | --- | --- |
| Local policy simulation | A13: singular "every customer phone number" did not match the privacy preflight. | Allow singular/plural customer/client/lead after every/all; rerun suite. | Fixed locally |
| Historical fee response | Earlier prototype stated an unverified viewing fee. | Fee/payment preflight, no payment request, regression test. | Fixed in local policy; live retest pending |
| Lease/market and selection | Ambiguous inputs, unverified Canadian terms, and automatic selection of first match. | Explicit validation, demo IDs, verified lease length, unconfirmed selection. | Fixed locally; live retest pending |
| Live provider and n8n | Not tested. | Run private staging evaluation. | Pending |
| Supabase and production integrations | Not tested / not integrated. | Complete deployment checklist. | Pending |

Add observed failures only. Record case ID, environment, prompt/model version, expected and observed output, severity, root cause, fix, rerun result and date.
