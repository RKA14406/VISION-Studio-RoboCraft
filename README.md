# VISION · Virtual Company

**AI execution qualification** · [Current qualification status and safeguards](docs/AI_QUALIFICATION.md) · [Record the Atlas AI mission or use the labeled Juniper offline backup](docs/RECORDING_PHASE_6.md). Host configuration alone cannot verify live inference.

**Phase 5+6 release** · Start with the [recording runbook](docs/RECORDING_PHASE_6.md) and [current verification report](docs/RELEASE_PHASE_6.md). This version has 23 executable operations across 72 role templates. The live read uses the owner-approved public GitHub operation. Prior provider and test results below describe earlier builds.

VISION is a locally runnable RoboCraft 2.0.0 prototype. A small business can create a virtual company, hire configurable AI employees, give them an objective, and review an exact action before it changes an external system. Employees share work through VISION and show their activity in an interactive 3D office.

Small teams often move the same facts between an AI chat, shared spreadsheets, and file storage. Repetitive preparation and handoffs make it difficult to coordinate specialized roles or see what an automated action will do. VISION joins those steps into one task with scoped tools, a named employee, a human approval inbox, and verifiable results.

For the new Arabic store launch workflow, see the [Client projects launch and judge walkthrough](docs/CLIENT_PROJECTS.md). It uses local inference and a private SMTP inbox.

For the current employee identity, hiring, transfer, removal, 3D capacity and verification details, see [Shared departments](docs/DYNAMIC_WORKFORCE.md).

See the [final-phase release report and local launch](docs/FINAL_PHASE.md) and [recording and judge rehearsal](docs/RECORDING.md). The provider-backed results below are historical. Current local, public GitHub and controlled provider evidence are separated in the Phase 5+6 report.

## Competition Submission

These are VISION's first five RoboCraft 2.0.0 Phase 2 submission components. Each is publicly accessible without a GitHub account.

| Requirement | Deliverable |
| --- | --- |
| 1. Working MVP | [Download the runnable MVP ZIP](https://github.com/RKA14406/VISION-Studio-RoboCraft/releases/download/robocraft-phase-2/VISION_Studio_MVP.zip) · [Start here](submission/START_HERE.md) · [Launch instructions](submission/Launch_Instructions.md) |
| 2. Source code | [Public source on main](https://github.com/RKA14406/VISION-Studio-RoboCraft/tree/main) · [Repository access](submission/Repository_Access.md) |
| 3. README and test inputs | [Run instructions](#install-and-start) · [Judge Testing Guide](Judge_Testing_Guide.md) |
| 4. Technical description | [Two-page technical description (PDF)](submission/VISION_Technical_Description.pdf) |
| 5. Data source declaration | [Data source declaration (PDF)](submission/VISION_Data_Source_Declaration.pdf) |

[Download the complete deliverables 1–5 ZIP](https://github.com/RKA14406/VISION-Studio-RoboCraft/releases/download/robocraft-phase-2/RoboCraft_Phase_2_Submission_Deliverables_1-5.zip) · [Submission checklist](submission/SUBMISSION_CHECKLIST.md)

## Earlier provider qualifications

| Verification | Functionality |
| --- | --- |
| Live, provider-backed | Groq tool selection, delegated budget calculation, Google Sheets values retrieval, report/poster/reel creation, and approved private Drive upload with a separate remote metadata check. The full three-file campaign was qualified through the classic interface. |
| Live, redesigned workspace | Company creation, hiring, collaboration, Google Sheets reads, local artifact approval and denial, downloads, clarification and resume, and unsupported/missing-access outcomes. Read the submission checklist for the final private Drive rehearsal result. |
| Controlled tests | Company isolation, permission denial, exact digest mismatch, cancellation, restart handling, charge limits, duplicate prevention and missing-deliverable classification. These tests use controlled provider responses. |
| Current boundaries | Google consent uses a desktop launcher. One Google binding per server process, one active parent task per company, and one clarification reply per task. Installation and workflow are local. |

Future work includes browser-managed OAuth, deployment with production authentication, and commercial subscription billing.

The first qualifying case is **Case 1** in the [Judge testing guide](Judge_Testing_Guide.md). It demonstrates model-selected steps, two actual Google APIs, a human approval pause, and a result the judge can verify in Drive. **Case 2** is a smaller inference and delegation check. With no authorized provider, the isolated simulated office still opens. Use it to inspect the layout rather than as evidence of live execution. [Official Phase 2 guide](https://robocraft.ras-ju.com/en/guide)

![Current customer workspace with the interactive VISION office](docs/judge/office.png)

## Requirements

- **Tested** Windows 11 64-bit, Node.js 26.13.0, npm 11.20.0, Python 3.12.10 and hardware-enabled Chromium on a GeForce RTX 3050 Laptop GPU. The project engine range permits Node 22.12+ on 22.x, 24.x and 26+. The release verification was on a clean workspace on the tested machine.
- **Recommended** Windows with PowerShell 7 and current Edge or Chrome with WebGL hardware acceleration. The project has no validated minimum GPU or memory specification. A render-disabled browser can still use the business screens.
- **Media** Python 3 on PATH and a full FFmpeg build on PATH that provides the `ass` filter and `libx264` encoder. The renderer uses system Arial or its platform fallback for captions. Neither font files nor FFmpeg are bundled.
- **Live services** network access to the npm registry during installation, Groq Chat Completions and Google Workspace for the full case. A Groq project/key with `openai/gpt-oss-120b` and a judge-authorized spending cap are needed for inference. A dedicated Google test account with Google Drive and Sheets API consent is needed for Cases 1 and 4–6.

## Install and start

Extract the release ZIP into a new folder. Open PowerShell 7 in the directory containing `package.json`:

```powershell
npm ci
npm run build
./scripts/Launch-VISION.ps1 -CheckOnly
./scripts/Launch-VISION.ps1
```

The launcher checks prerequisites and starts the employee service at [127.0.0.1:5181](http://127.0.0.1:5181/). The equivalent console command is `npm run dev:employee`. Keep that terminal open. For a build-only smoke run, use `npm run preview:employee` after the build. One server may listen on port 5181 at a time.

The launcher defaults to `.vision-local/competition.sqlite`. The employee service creates its versioned tables on startup and maintains the inference ledger there. Reuse the same database and browser profile through a run. Start from a separate install folder for a fresh workspace. Never send the SQLite database, browser profile or credentials with the submission.

## Configure live Groq

Stop the launcher, set the following in the same private terminal, then start it again. Enter an authorized limit in USD. Confirm current Groq rates before authorizing spend. The rate fields are micro-USD per million tokens, based on the model card at verification time. A blank key or an authorization setting other than the exact value `YES` keeps live inference disabled. [Groq model and pricing](https://console.groq.com/docs/model/openai/gpt-oss-120b)

```powershell
$env:VISION_MODEL_PROVIDER = 'groq'
$env:VISION_GROQ_MODEL = 'openai/gpt-oss-120b'
$env:GROQ_API_KEY = Read-Host 'Groq API key' -MaskInput
$env:VISION_INPUT_RATE_MICROUSD_PER_MILLION = '330000'
$env:VISION_OUTPUT_RATE_MICROUSD_PER_MILLION = '710000'
$env:VISION_LIVE_CAP_MICROUSD = [string][long]([decimal](Read-Host 'Authorized inference cap in USD') * 1000000)
$env:VISION_AUTHORIZE_LIVE = 'YES'
$env:VISION_EXECUTION_DB = Join-Path (Get-Location).Path '.vision-local/competition.sqlite'
./scripts/Launch-VISION.ps1
```

Set these in the server process. The release's `.env.example` lists configuration names and safe defaults. Keep real values out of `.env.example`, shell history, project files and screenshots. Use a cap compatible with the desired workflow. The acceptance used a shared **US$0.25** cap, with employee ceilings of **US$0.12** and **US$0.04**. The ledger reserves before dispatch and retains unresolved reservations. Dashboard billing is separate.

## Prepare the synthetic company

**Fast path on Windows.** With Studio running, open a second terminal in the source folder:

```powershell
node scripts/prepare-competition-demo.mjs
```

The helper opens a dedicated Edge profile under `.vision-local/competition-browser`, creates **Summit Roastery · Competition demo**, builds the two starter offices, and prepares Campaign coordinator and Finance reviewer with separate grants. The fixture describes the company, layout and employee responsibilities. Rerunning the helper in the same profile preserves existing employee edits. Google account grants remain off until the judge grants them in Studio. Close the helper’s browser window to return to its terminal. To use Playwright Chromium instead, run `npx playwright install chromium` and append `--chromium` to the helper command. [Synthetic fixture](demo/competition-company.json)

**Manual path.** In a fresh browser select **Create my company**. Enter *Summit Roastery · Competition demo*, select food and beverage, and add the fixture’s synthetic company knowledge. Hire one marketing employee in a Marketing office and one finance employee in a Finance office. Use the fixture’s natural-language responsibilities, then choose the abilities and approve the limits in the hiring review. Enable **Allow coworkers to ask this employee for help** only for the Finance reviewer. **Explore a demo company** opens the independent simulated showcase. For live judging, use the synthetic company you created.

## Authorize Google Sheets and Drive

1. In the exact browser profile that will be used for the run, copy the company ID under **Connections → Set up a company connection**. Retain the same database, origin and profile.
2. In a Google Cloud project you control, enable **Google Sheets API** and **Google Drive API**. Configure Google Auth Platform branding/audience, add the dedicated test login if the app is in testing, and create an OAuth **Desktop app** client. The launcher requests the narrow `drive.file` scope and uses a loopback callback with PKCE. The test account must consent in the browser. [Desktop OAuth](https://developers.google.com/identity/protocols/oauth2/native-app) · [Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
3. Stop the running Studio server with Ctrl+C. Reuse the private terminal with your Groq settings and database. Run the commands below. `--create-fixtures` creates one synthetic spreadsheet and one owner-only destination folder. For an existing pair created by or authorized to the same OAuth client, instead set `VISION_GOOGLE_SPREADSHEET_ID` and `VISION_GOOGLE_FOLDER_ID` and omit `--create-fixtures`. Keep the default `Pilot!A1:B8` range for the prepared tests.

```powershell
$env:VISION_GOOGLE_COMPANY_ID = Read-Host 'Company ID from VISION Connections'
$env:VISION_GOOGLE_ACCOUNT = Read-Host 'Dedicated Google test login'
$env:VISION_GOOGLE_CLIENT_ID = Read-Host 'Desktop OAuth client ID'
$env:VISION_GOOGLE_CLIENT_SECRET = Read-Host 'Desktop OAuth client secret' -MaskInput
$env:VISION_GOOGLE_RANGE = 'Pilot!A1:B8'
node scripts/setup-phase-5.2-google.mjs --create-fixtures
```

4. Open the displayed consent URL promptly and select the dedicated test login. The launcher verifies the signed-in account, prints the resource IDs, and starts VISION on port 5181. The refresh token stays in the server child environment. For an existing privately managed refresh token, `.env.example` lists the corresponding variables.
5. Reopen Studio in the original profile. If you used the helper, rerun it with the same flags to reopen its profile. In **Connections**, verify the spreadsheet range and private folder. Under **Employees → Edit employee → Accounts & access**, grant the connection to both employees, save the review, and confirm the selected individual capabilities. Drive uploads always require exact approval.
6. Keep the test folder owner-only. Use the test account when opening Studio’s private Drive links. Google may expire a testing grant. Reauthorize the same dedicated account and resources through the launcher if needed.

## Run the first case

Open **New task** and select Campaign coordinator. Paste [Case 1](Judge_Testing_Guide.md#1-collaborative-campaign--first-judge-case). Watch **Task details → Delegated work** for the Finance child, then open **Approvals**. Confirm the exact file names, byte counts, hashes and private folder. Choose **Approve exact action** or **Decline** within 60 seconds. Inspect the deliverables and compare their reported file IDs and folder with the contents of the dedicated Drive folder. The task keeps receipts, costs and a timeline. The **My Company** view shows the employee’s real activity separately from ambient movement.

## Stack and safety

| Layer | Implementation |
| --- | --- |
| Client | TypeScript, React 19, Vite 8, Zustand 5 and responsive DOM business controls |
| Scene | Three.js, React Three Fiber and Drei. Versioned browser-local layouts use the same room geometry and selection rules. |
| Backend | Local-only Node.js HTTP middleware under Vite’s employee mode. SQLite stores tenant ownership, employee profiles, tasks, approvals, receipts, content hashes, artifacts and the shared inference ledger. |
| Intelligence | Groq Chat Completions with `openai/gpt-oss-120b`. VISION validates model-selected operations and arguments, executes granted tools, and returns receipts to the model. A worker can discover and ask eligible peers when granted. |
| Tools | Scoped knowledge lookup, integer-fils calculations, UTF-8 report generation, FFmpeg PNG/short MP4 generation, Google Sheets range reads and Google Drive approved uploads |
| Security | Local tenant session and company scoping, employee grants, server-held credentials, one dedicated OAuth binding, expiring exact approvals, cancellation checks, request/time and spend caps, stored remote ID dedupe, and hash-checked downloads/uploads |

The release contains the SQLite schema in `server/storage.ts`, the authority checks in `server/execution.ts` and `server/http.ts`, and the provider, media and Google implementations in `server/`. [Third-party notices and provenance](THIRD_PARTY_NOTICES.md)

## Troubleshooting

| Symptom | Recovery |
| --- | --- |
| AI unavailable or no model on employee | Start in employee mode after setting the authorized Groq environment. In the employee’s final review open **Advanced settings**, select the configured model and save. |
| Groq model unavailable, rate-limited or malformed tool proposal | Verify model access in the Groq project and confirm sufficient remaining ledger room. Wait for quota recovery before retrying once with a shorter objective. Inspect the task’s advanced detail and recover existing artifacts before submitting again. |
| Sheets or Drive returns 401 or 403 | Check both APIs, OAuth testing access, dedicated login, company ID, resource IDs and employee grants. The resource must be accessible to the file-scoped client. Reauthorize through the launcher. |
| Destination check fails | Use the private folder provisioned by the launcher with owner access. Confirm the target and resource grants; keep public, domain and group sharing disabled. |
| No tool or document | Check employee abilities and account permission. A report is UTF-8 TXT, a poster is PNG and a reel is a five-second vertical MP4. PDF is unsupported. Check the local media prerequisites for PNG and MP4. |
| Approval expired, declined or cancelled | Inspect the recorded outcome and Drive before retrying. A fresh task needs a fresh decision on its actual files and destination. |
| Local app fails to start | Use a supported Node version, run `npm ci` and `npm run build`, check port 5181, and open the exact loopback address shown in the terminal. Check that the SQLite folder is writable. |
| Office fails to render | Retry the 3D view and enable WebGL or browser hardware acceleration. Company controls remain available. |

## Known limits

The prototype uses a single host-managed Google binding and lacks production sign-in, hosted deployment and commercial subscriptions. Live behavior depends on availability, permissions, budget, and model instruction-following. Explicit file requests and tool receipts improve validation. A provider can still produce a partial result or an unverified summary. New-user ease has been checked through automation. A person who did not build the prototype should still run this README before submission.

## Developer verification

```powershell
npm test
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
npm run test:employee
```

The tests use isolated databases and controlled transports where applicable. Keep the package’s lockfile for repeatable installation.
