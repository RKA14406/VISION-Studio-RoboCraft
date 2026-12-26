# VISION Studio · Final-phase release candidate

**Phase 5+6 release** · Start with the [recording runbook](RECORDING_PHASE_6.md) and [current verification report](RELEASE_PHASE_6.md). This version has 23 executable operations across 72 role templates. The live read uses the owner-approved public GitHub operation. Prior provider and test results below describe earlier builds.

For the subsequent staffing update and current verification, see [Shared departments](DYNAMIC_WORKFORCE.md). The figures below refer to the earlier candidate.

The local employee workspace opens on the operating floor for an existing company. New owners can choose a guided structure or start with one employee. The company switcher, employee permissions and receipts use the existing service. The simulation is available separately under Explore demo. All current verification below is local or controlled. Live provider acceptance is outstanding.

## Start here

Use PowerShell 7 in the project folder. Tested with Node 26.13.0, npm 11.20.0, Python 3.12, FFmpeg with libass and libx264, and Chromium on Windows. Use the release folder with the lockfile. Install once on a fresh machine, before going offline.

```powershell
npm.cmd ci
npx.cmd playwright install chromium
npm.cmd run build
```

For a local rehearsal, open a fresh terminal with no Google binding or provider credentials. Run the following with port 5181 free. If Studio is already running on that port, use the second terminal only.

```powershell
$env:VISION_AUTHORIZE_LIVE = 'NO'
$env:VISION_EXECUTION_DB = '.vision-local/final-preview.sqlite'
npm.cmd run preview:employee
```

Open [Studio](http://127.0.0.1:5181/) for a fresh company. For a populated offline company, run this in a second terminal.

```powershell
node scripts/prepare-competition-demo.mjs --offline --chromium
```

This opt-in fixture provisions six synthetic employees in an isolated browser profile. Each has one specific local tool, no account, no model and a zero inference limit. Orbit and Reed require approval. The helper preserves edited profiles on subsequent launches. Keep the same browser profile, host, port and database. A regular browser tab has its own session. Close the fixture window before rerunning the helper.

1. Select Scout. In the composer change Objective to Read company knowledge. Search for Sora. Check the packing rate and setup fee.
2. Select Vale and Calculate costs. Enter 1.875 JOD per kit, nine kits and 4.250 JOD setup. The observed result was 21.125 JOD. Change the quantity and compute the check independently in integer fils.
3. Select Pixel and Create posters. Supply a new title, caption and closing line. Open Preview and verify. The browser checks length and SHA-256 against the stored artifact before display.
4. Select Reed to compose a five-second video. Review the exact text and approval expiry. Approve once. Verify and play the 720 × 1280 output. This vertical task artifact is separate from both landscape competition recordings.
5. Select Orbit to turn reviewed text into a downloadable report. Decline once and check the terminal outcome. Use a new task to approve. Inspect the download and activity. Page is a second knowledge reader. Human copy between manual tools is not an AI handoff.
6. In Build, use an empty company to add, rename, recolor and remove rooms. Occupied offices cannot be removed. The six-office fixture fills the physical floor. In another company open Marketplace, choose Budget Analyst, review the ability list, explicitly enable Calculate costs and review any approvals before confirming. Edit the employee to revoke it. Refresh and verify the change.

For the connected walkthrough use [README](../README.md) and [Judge cases 1–8](../Judge_Testing_Guide.md) with the existing Summit fixture, dedicated browser profile and authorized server configuration. Keep secrets server-side. Only after authorization, check the actual Google account, range, private folder and employee grants. Open Operate, select the coordinator and submit the objective. Toggle Network and inspect the directed handoff and returned result. Show grants displays possible routes for the selected sender separately. Approve only after comparing the file names, byte lengths, hashes, account and private folder. Check the remote IDs and metadata yourself. Repeat with a fresh changed input and a refusal. Never infer delivery from an approval or model summary. The opt-in Arabic workflow has its own [launch guide](CLIENT_PROJECTS.md) and uses an isolated test inbox.

## What changed

- `src/product/CustomerApp.tsx`, `studio.css`, `language.tsx`, `src/ui/locale.ts`, `BuildPanel.tsx`, `RoomNavigator.tsx` implement the shell, starter offices, compact navigation, English/Arabic switch and RTL floor controls. Existing hash routes remain available, including #overview, #company, #employees, #tasks, #approvals, #connections, #usage, #projects when enabled, #demo and ?classic=1.
- `Office.tsx`, `Mission.tsx`, `Network.tsx`, `src/app/Studio.tsx`, `src/scene/WorkMarkers.tsx`, `workMarkers.css`, `CameraRig.tsx`, `Stage.tsx`, `cameraFraming.ts` share the real company selection, task IDs, room geometry and history. Camera and marker updates stay out of persistent state. The inspector has two widths and can collapse. Clean view exits with Escape. Motion controls affect ambient activity only.
- `Tasks.tsx`, `TaskDetail.tsx`, `Approvals.tsx`, `Deliverable.tsx`, `CompanyViews.tsx` and `shared.tsx` add history search, a combined event timeline, exact approval detail, scoped artifact previews, provider and media status, and access management. `server/media.py` removes fixed coffee-brand graphics and renders the supplied title and both captions on an original landscape template. The existing FFmpeg adapter and server authorization remain in place.
- `roles.json` is the supplied seed. `catalog.ts`, `Marketplace.tsx` and `Hiring.tsx` validate the seed and translate recommendations into explicitly reviewed employee profiles. No template grants access. The role, instructions and grants become editable employee data. The seed ID is not a server-side proof of specialization.
- `demo/offline-company.json` and `scripts/prepare-competition-demo.mjs` add the opt-in rehearsal. `vite.config.ts` excludes private runtime files from file watching. No new dependencies, credential stores, scheduler, schema or provider. `tests/catalog.test.ts`, `companyExecution.test.ts` and `tests/employee-e2e/{workspaceFixture,marketplace.spec,mission.spec,offline.spec}.ts` cover readiness, expiry, hiring, revocation, delegation, changed inputs, verification and fallback.

## Evidence and scope

The branch is `feat/final-phase-operating-system`, based on `e69701a` with the owner's modified and untracked client-project work preserved. No commit, push or publication. The private local evidence directory is `.vision-local/final-evidence/`. The evidence ZIP contains selected screenshots, logs and guides. Keep the raw folder private. It also contains local checkpoint material and an isolated test profile.

| Check | Baseline | Release | Evidence |
|---|---|---|---|
| npm.cmd run test | 94 passed | 101 passed | baseline-test.log, final-test.log |
| npm.cmd run typecheck | Pass | Pass | final-typecheck.log |
| npm.cmd run build | Pass | Pass | final-build.log |
| npm.cmd run test:employee | 3 passed | 6 passed | final-test-employee.log |
| $env:STUDIO_E2E_HARDWARE='1' followed by npm.cmd run test:e2e | 15 passed on restored source | 15 passed | original-hardware.log, final-test-e2e.log |
| Browser journey on port 5181 | Original office and onboarding captured | Create, hire, edit, reload, select, switch companies, camera, filters, modes and mobile checked | journey.log |
| Manual tool fixture in automated Chromium | New fixture | Five real local operations across five employees, zero model requests | six.log, six-verified-*.png |

The initial default npm.cmd run test:e2e run used software rendering. Ten passed and five failed during lengthy animation waits and a development reload. The live development tree changed during that run. An attempted isolated copy under .vision-local was denied by Vite, so the original checkpoint was retested elsewhere with the project's D3D11 option. Both hardware runs passed. Software rendering was not requalified. An intermediate employee run failed the 1280 × 720 button visibility check. Reducing form spacing and moving the template link fixed it. The final run passed without weakening that assertion. Vite still warns about a roughly 1.05 MB lazy scene chunk. Three.js reports a legacy Clock warning.

The prior 6:55 Arabic MP4 was reviewed locally using sampled frames and visible captions, including 00:30, 03:13 and 06:00. The repeated employee cards and mixed chrome obscured scope. The camera showed an office while the review and price changes were mostly in text. The ending showed a test inbox and downloads. The redesign makes decisions and evidence accessible on the general workspace, preserves the Arabic project, and separates configured grants from completed handoffs. No soundtrack evaluation or claim of live delivery.

The visual reference guided the dark command strip, lime mode selection, left rail, spatial canvas, inspector and composer. The running build retains VISION's own procedural office and six physical slots. The design concept's example activity and generic employee routing were replaced by actual records and explicit employee selection. See before-studio1366.png, six-operate.png, controlled-office-handoff.png and controlled-handoff.png.

## Acceptance matrix

| IDs | Outcome | What was verified |
|---|---|---|
| BASE-01, BASE-02 | Pass locally | Original source and uncommitted work checkpointed, original and release suites compared. Arabic client route loaded with five rooms. Project inference and SMTP delivery were not rerun. |
| UI-01, UI-02, UI-03, UI-04 | Pass on tested paths | English and Arabic core chrome, starter review, editor, details, history, reduced motion and keyboard-accessible controls. 1920 × 1080, 1366 × 768, 1280 × 720 and 390 × 844 checks. See operate*, build*, inspect*, onboard*, market*, mobile.png. Saved data, technical receipts and some backend errors retain their source language. |
| MAP-01 through MAP-04 | Pass, controlled and local | Shared selection, real parent and child tasks, permission view, receipt direction, decision and status under reduced motion. See focused*, controlled-office-*, controlled-network-approval.png. |
| MAP-05, MAP-06, PERF-01 | Pass on tested hardware | WebGL disabled with calculator, report approval and download. Six employee offices at 1080p on RTX 3050 Laptop D3D11. Two 3.2-second samples measured 143.5 and 143.6 browser animation callbacks/s across the quality settings. This does not measure delivered GPU frames or sustained thermal performance. See local-no-webgl.png, six-rtl.png, six-map.png and six.log. |
| CAT-01, CAT-02, CAT-03 | Pass for seed, access and availability | 72 templates in 12 departments, six each. Nine registered operations. Five local, two coworker operations and two Google operations. Configuration readiness is distinct from grants. No template is advertised as connected and tested. |
| CAT-04 | Partial | Five distinct manual paths verified with Juniper, plus coordinator and reviewer collaboration with controlled transport. These do not qualify 8–12 independent AI specialists. The two-person Summit and six-person Juniper companies are separate. |
| INT-01, INT-02 | Controlled pass, live blocked | Local media available. Configured account, model, scope and revocation use the existing service. Zero live external integrations verified here. The host supports a single Google binding. See connections*, companyExecution.test.ts. |
| MISSION-01 | Blocked | No authorization for provider traffic, spending, target Sheet or Drive folder. The full connected campaign needs rehearsal. No upload or Google verification claimed. |
| MISSION-02, MISSION-03 | Pass, local and controlled | Real calculator and task store. Controlled model delegation returned 18.000 JOD for six packs and 30.500 JOD for eleven. Both files were checked against the returned amounts. See controlled-result.png and controlled-changed-input.png. |
| MISSION-04 through MISSION-07 | Pass on local and controlled paths | Denied report produced no artifact. Controlled Drive expiry, cancellation, revocation, mismatch, dedupe, restart, rate and spend limits, clarification, unsupported output and company boundaries covered. Real PNG, TXT and MP4 creation and scoped downloads. No live remote effect tested. |
| SAFE-01, SAFE-02 | Pass on tested paths | Synthetic fixtures, no authorized spend, no added credentials in the client, approval gates retained. No continuous Autopilot. No general security certification. |
| REC-01, REC-02 | Plans ready, recording pending | See [recording checklist](RECORDING.md). Both uploads and organizer confirmation outstanding. |
| REL-01, REL-02 | Local candidate | Production preview, launch helper, logs and screenshots. A non-builder rehearsal and provider checks remain. |

## Archive validation

Extracted VISION-Studio-RC.zip to a fresh directory outside the project. Ran `npm.cmd ci --offline --no-audit --no-fund` with the local cache, `npm.cmd run build` and `npm.cmd test`. All 101 passed. With live access disabled, a separate Vite employee preview on 5197 and `node scripts/prepare-competition-demo.mjs --offline --chromium --check-and-close http://127.0.0.1:5197/` provisioned Juniper successfully. See clean-install.log. On a machine without the cache use the normal installation instructions above. The distribution contains the application source, lockfile, original reference assets, notices and selected guides. No browser profile, database, installed dependencies or local connection configuration is needed from this machine.

## Release decisions and recovery

**Must fix before a connected claim.** Run the authorized live case, change an input, deny one fresh upload, and compare folder contents and receipts independently. Rehearse in the recording profile on the intended machine. Confirm both submissions.

**Nice later.** Larger floor topology, server-backed template lineage, additional specialist trials, more complete translation of raw technical errors and smaller Three.js bundles. The engine supports a single active parent per company and one clarification reply. Room layouts remain browser-local. Use editing, removal of grants and disabling AI where supported. Employee removal was added in the subsequent shared departments update.

**Reject.** Automatic permissions, fake tool responses in a live demo, representing a private test inbox as customer delivery, invented throughput metrics and unreviewed publication.

For rollback, extract the pre-change archive into a separate directory. Restore dependencies there and use an independent browser profile, port and database. Never reset the current dirty tree, overwrite a live SQLite file or copy a profile into a release. The release archive can likewise be extracted into a separate folder for rehearsal.

