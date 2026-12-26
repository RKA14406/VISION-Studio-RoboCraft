# VISION Studio · Phase 5+6 release candidate

> **Historical Phase 6 baseline.** The [AI qualification addendum](AI_QUALIFICATION.md) supersedes the three-task limit and the exclusion of additional operations from model inference. Keep these historical results separate from the current qualification.

Built 26 December 2026 on feat/final-phase-operating-system, working tree based on e69701a. The release includes existing uncommitted work. No public push, account authorization, paid model request, remote write or competition submission was performed.

[Launch and recording scenario](RECORDING_PHASE_6.md) · [Capability registry](CAPABILITIES.csv) · [Template readiness](EMPLOYEE_READINESS.csv) · [Integrations and policies](INTEGRATIONS.md)

## Scope and architecture

- **23 executable operations**, up from nine. Eighteen local data, document and media tools, two company operations, and three external operations. Fourteen additions comprise thirteen local tools and one external GitHub read. There are 72 bilingual role templates in 12 categories. A recommendation grants nothing. Access is set per hire. Physical capacity remains six offices, 24 people, one active root per company. The six connected slots are shared by the floor solver, editing, navigation, framing and persisted layouts. Replacing them requires a separate topology migration.
- **Company routing** uses the existing loopback session and company-scoped SQLite service. POST plan resolves EN/AR intent against actual grants, role availability, delegation consent and tool prerequisites. POST missions recomputes a digest of the brief, profile, roster and selected route. Mismatches require a new review. Request IDs are idempotent per company. Both endpoints use the existing employee API prefix and authorization boundary. Only the server chooses executable operations. An explicit owner opt-in selects an authorized model employee when configured. It uses the original adapter, outcome validation and spend controls.
- **Boundaries** for local multi-step work are a separate granted coordinator, consenting recipients, six sequential steps, one level, up to four minutes, zero inference and no external writes. A single tool needs no coordinator. An approved public GitHub read is isolated in its own mission. The model path retains up to three tasks including the root, 18 total requests, its spend ceiling and exact-action checks. Local-only extensions are excluded from model proposals. Invalid local fields may receive one bounded correction before execution. Duplicate proposals for files, delegation and uploads are guarded. Ambiguous, failed or declined work retains earlier receipts.
- **Evidence flow** runs actual tools under each employee ID. The calendar consumes scoped facts and the calculated amount, the poster consumes calendar copy, and the PDF includes the returned results and file hashes. The recorded example creates 11 receipts across six tasks. Five specialist receipts, five delegations and one discovery. The model is disabled for this run. A receipt verifies tool execution and bytes, not the business truth of owner-provided information.
- **Presentation** includes editable rule-based onboarding suggestions, individual account and operating policies, a company target and review step, scoped mission graph, approval cards with consequences, combined task costs and downloads, progress, and digest-verified text, CSV, JSON, PNG, MP4 and PDF previews. The same persisted tasks drive robot identifiers, edges, handoff markers and inspector. Ambient motion is decorative. The previous [workforce handoff](DYNAMIC_WORKFORCE.md) describes shared layout and identity guarantees.

## Verification record

| Check | Observed result |
|---|---|
| Baseline | 114 tests passed before implementation |
| npm test | 148 passed in 14 files, including controlled providers, storage, layout, policies and deterministic tools |
| npm run typecheck and npm run build | Both passed. Vite warns about the roughly 1.07 MB minified lazy 3D chunk. |
| npm run test:employee | 11 Chromium journeys passed, including no-WebGL fallback, both collaboration topologies, multi-size staffing, hiring, isolation, approval, locale, delivery and proposal review |
| STUDIO_E2E_HARDWARE=1 with npm run test:e2e | 15 scene and interaction tests passed. Three.js emitted clock deprecation and context-extension warnings. |
| RTX 3050 Laptop GPU, ANGLE D3D11 | 19-person, six-office test. HD 1,069 draw calls and 773,602 triangles, SD 1,017 and 736,664. Render callback p95 intervals were 7.2 and 7.1 ms over short samples. These are application callbacks only. No display FPS, recording load or thermal endurance claim. |
| Browser walkthrough | Desktop 1920 × 1080 and 1366 × 768, Arabic RTL, English and phone-width smoke check. New company, hiring, edit, reload, roles, navigation, filters, control focus, camera and company switching. Final walkthrough logged no page errors, HTTP failures or tracked overflow. |
| Live external integration | One, GitHub public metadata. Observed pending approval, reviewed repository, approved one GET, HTTP 200 and verified JSON. Separate denial blocked with no request and no receipt. No private or write access was tested live. |
| Controlled integrations | Google Sheets, Google Drive, Groq and OpenAI coverage uses controlled transports or model turns. Live AI and Google are unqualified for this candidate. |

## Acceptance A–I

| Scenario | Check and evidence |
|---|---|
| A | Company-only objective preview and automatic specialist selection, preview invalidation, duplicate submission and changed quantity. Includes separate controlled model routing. |
| B | Juniper six-person mission, five specialist steps. Check mission-receipts.json and the three sample files. No prerecorded tool output. |
| C | Multiple staff in one department with independent grants and results. Controlled same-office delegation plus real local same-office mission. |
| D | Public GitHub exact approval and fresh refusal, with separate live receipt JSON. Restricted Drive uploads covered only by controlled tests, including private permission checks. |
| E | Arabic arithmetic, a changed packing quantity, an unsupported meeting reservation, and missing fuel cost inputs. |
| F | Missing or unavailable WhatsApp and Drive paths stop before execution. Owner can supply local data or review host access. |
| G | Injected timeout, 429, unavailable model, invalid arguments, malformed responses, metering uncertainty and partial receipt retention. |
| H | Empty, 1, 2, 5 and 10 employees, collision checks, selection, transfers, shrink and reload. 19 actual browser employees and 24-person layout checks. |
| I | For the exact source ZIP validation use clean-install.log in the companion evidence. It records extraction to a separate directory, cached lockfile install, build, tests, launch and browser mission checks. |

## Limits and recovery

The offline planner recognizes specific intents and input formats. It is not unrestricted natural-language understanding. Calculations take explicit JOD values. Input tables are bounded to 6,000 characters, 200 data rows and 32 columns. Source retrieval uses supplied evidence or scoped company facts. The draft calendar and triage are deterministic. Model route plans emerge during execution and can stop with partial outcomes. No open web crawler, private repository browser, messaging, scheduled background execution or autonomous spending is enabled. The local host stores company data. Layouts and reviewed suggestions remain browser-local. Some diagnostic text and generated receipts retain their source language. Do not use production data.

Preserve the existing VISION-Dynamic-Workforce.zip for rollback. Extract it separately, install from its own lockfile and start it with a separate port, database and browser profile. Never overwrite current data or reset the working tree. The competition schedule, video rules and connected-case instructions are in [recording](RECORDING.md).
