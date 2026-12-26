# AI execution qualification · 26 December 2026

**Release decision — live AI remains unverified.** The model path is implemented and locally tested. Do not use this evidence to claim a completed hosted-model mission. The host had no authorized model configuration or Google binding. No owner spending confirmation was received. No API keys are included. See the [AI-first recording guide](RECORDING_PHASE_6.md) for the gated next run and separate offline backup.

## What changed

The Phase 6 UI and server excluded the newer business operations during model tool construction, coworker discovery and route selection. The receipt validator also recognized only earlier output types. A valid offline grant could therefore disappear on the AI route. The [original baseline](RELEASE_PHASE_6.md) is preserved, including the old verification record.

- The model and local planner now use the same server-side authorization filter in server/capabilities.ts. The same registry IDs, argument validators, operation handlers, approval code, artifact store and event stream are used at execution. No new provider, dependency or database migration was added.
- **Company → Use configured AI → Plan mission** previews a lead without inference. The server checks compatible runtime, grants, operating mode, scoped connections, budget and consenting peers. It ranks eligible leads by coverage, direct fit and role context. It rejects a changed roster or stale route at submission. Text matching here narrows eligible leads and identifies explicit deliverables. It does not construct a model tool sequence.
- **Run mission** sends the owner objective and filtered function definitions to the selected provider. The model chooses whether to use its own tools or discover coworkers, then proposes specific employee IDs, subtask objectives and tool arguments. Children have their own model turns, identity, permissions, approval policy, costs and receipts. The lead receives actual results, status, operation evidence and file digests. No synthesized inference result or local rules substitution is used in production.
- The server checks proposed operations again, persists bytes and receipts transactionally and verifies file hashes before confirming requested outputs. Explicit requests for collaboration require returned specialist tool work. Missing evidence, unreadable outcomes and unsuccessful subtasks prevent a verified completion. These checks cannot establish that a model interpreted every business fact correctly. Review the contents.
- **Local rules** remains an explicit fallback. Its multi-step policy is separate, with up to six planned steps and one specialist level. It never spends model funds or writes to a provider. A separately requested GitHub lookup still needs an owner decision. Atlas does not run through this fallback.

## Audit of all 23 executable operations

Every row below has a closed, required-field function schema. Each permission is separate, applies only to the actual employee and is rechecked by the server. See [the registry](CAPABILITIES.csv) for exact function names, input conventions and runtime dependencies. The hosted adapters use the same field definitions. OpenAI uses strict function definitions. Groq uses function schemas with independent server validation. A schema never grants access.

| Permission | Model exposure and evidence |
|---|---|
| knowledge-management.retrieve-knowledge | Scoped company facts or assigned legacy knowledge. Text receipt. |
| data-bi.calculate-metric | Bounded integer quantity and fils. Arithmetic receipt. |
| documents-productivity.draft-document | Local UTF-8 text draft. |
| media-production.render-design | Local PNG when Python and FFmpeg are available. |
| media-production.compose-reel | Local MP4 with bounded captions and runtime. |
| data.import-csv | CSV input to parsed JSON file. |
| data.export-csv | Flat JSON records to escaped CSV. |
| data.analyze | Numeric CSV summaries and downloadable table. |
| data.chart | Two-column data to an offline Chromium PNG. |
| finance.variance | Planned and actual JOD amounts to variance CSV. |
| finance.margin | Cost and selling price to margin CSV. |
| documents.pdf | Local rendered report. Escaped text and offline browser. |
| documents.invoice | Draft PDF from validated quantities and prices. No payment. |
| research.extract | Cited passages from supplied sources only. |
| marketing.calendar | Date and channel rows to a draft CSV. No publication. |
| operations.schedule | Ordered local schedule CSV. No background actions. |
| engineering.types | TypeScript interface file inferred from flat records. No code execution. |
| customer.triage | Rule-based bilingual routing CSV and priorities. No messaging. |
| company.discover-employees | Root-only discovery of eligible consenting coworkers and their scoped capabilities. |
| company.delegate-task | Root only. Company AI requires a discovered ID, distinct target and subtask. Handoff receipt references the child task. |
| google-sheets.read-range | Active company account and host-bound range only. A delegated read requires both grants and the same account. |
| google-drive.upload-artifacts | Root only. One to three files from the same task, exact owner approval and private Drive verification. Child files cannot be uploaded directly by the lead. |
| github.inspect-public | Root only. Model requires GitHub and exactly one owner/repo in the original owner objective. Exact target match and approval. One public metadata GET and validated JSON. |

There are **18 local operations, two coordination operations and three external operations**. Employees may require approval for any of them. A lead's review policy also applies to a delegated operation. Mandatory approval always takes priority. The Atlas fixture has no Google grants or external write tools.

## Bounds and failure behavior

- One active root per company. An AI tree permits one lead and four direct children, 18 total provider attempts, at most 12 for a coordinating lead and seven per specialist, 11 tool receipts for a coordinator and eight for an ordinary specialist. Prior receipts, requests and costs carry over on the single allowed clarification. Company missions cannot gain extra elapsed time by clarifying.
- Four minutes for a coordinating root, two minutes for an ordinary solo task. Direct workers inherit the root cancellation signal and deadline. Each inference has a 30-second timeout, 600 output tokens and a 25,000 input-token reservation. The original 12,000-byte request bound excludes only the actual bytes of added, server-generated tool schemas up to 7,000 extra bytes. Maximum combined request size is 19,000 bytes. Oversized input stops before dispatch. Receipt summaries are bounded. Large missions may require splitting.
- Atlas review ceiling USD 0.125 shared across the tree. Individual specialist limit USD 0.04. Default launcher ledger cap USD 0.25 across runs, subject to explicit owner permission. Unresolved provider reservations remain separate from estimated token charges. No claim about an invoice can be inferred from these estimates.
- The 36-request external service ceiling, 60-second exact decision window, company-bound session, cancellation, request fingerprint and replay guards remain in force. No automatic approval. A failed or ambiguous external operation must be investigated before a new attempt. The model never receives a credential, approval token or arbitrary HTTP client as an available tool.
- The audit helper uses the existing scoped owner profile. It reports recent model request IDs where supplied, token costs, unresolved amounts, task/employee IDs, returned handoffs, decision digests, ordered event types and independently rehashed file bytes. If a GitHub receipt exists, corresponding approval and HTTP evidence are required. Check file contents, provider logs and external facts separately.

## Verification on this candidate

| Check | Result |
|---|---|
| Provider-backed missions | **0 completed. 0 live requests. USD 0 spent.** No live model-selected tools, provider IDs, delegation receipts, deliverables or Google/GitHub actions in this run. |
| Actual unconfigured server | Both Atlas prompts rejected at model preview with HTTP 409. Zero tasks created. Secure launch cancellation and refusal of unconfigured Atlas provisioning verified. |
| Direct local execution | Four direct tools across four synthetic identities. Retrieved pilot records, computed variance, generated a PDF, classified three messages. Three downloaded files matched SHA-256 and size. Training +25, Hosting −26 and Support +47 JOD sum to +46 JOD. No AI or delegation in these direct checks. |
| Controlled provider coverage | All 23 schemas, both adapters, 13 added local executors with interrupted provider continuation, four distinct coworkers returning real artifacts and a fifth blocked. Wrong repository, digest mismatch, refusal, missing grants, stale requests, company boundaries, timeout, throttling and partial evidence retention covered. Test transports are isolated. |
| Distinct objectives | Atlas pilot escalation and customer handover both exercised through Chromium with an injected 503. Preview made no inference call. No fallback ran. The handover phrasing is rejected by offline rules. Neither was completed by a live model. |
| Regression | npm test passed 169 tests in 15 files. Typecheck and production build passed. The existing lazy 3D chunk still raises a Vite size warning. |
| Browser | npm run test:employee passed 12 Chromium journeys, including the Atlas company failure test, local tools, approvals, multi-employee identity, localization and offline fallback. |
| Hardware | STUDIO_E2E_HARDWARE=1 npm run test:e2e passed all 15 tests on rerun. First attempt passed 14. The trace showed loopback connection failures for Vite assets during an edit. No test threshold changed. The separate populated-floor test reported ANGLE D3D11 on an RTX 3050 Laptop GPU with HD and SD callback p95 around 7.2 ms. These are callbacks, not display FPS. |

The earlier public GitHub success in the Phase 6 report is historical. A separate authorized live run is still needed for current provider selection, approval, external confirmation, artifacts and cost reconciliation. The private Google cases require an explicitly authorized Google setup. Do not present injected tests, local checks or the offline Juniper workflow as hosted inference.

## Rollback

Use VISION-Phase-5-6-Source.zip from the previous release, SHA-256 00bc25fdcd5dc67469c40bd113e1a278d147c2ebe62b7dae31fa97be2ad5aefd. Keep its original archive, database and browser profile separate. Extract into another directory and use its own lockfile, port and database. Do not overwrite current data or reset the existing working tree. The new source archive intentionally omits credentials, browser profiles, runtime databases and local evidence.

