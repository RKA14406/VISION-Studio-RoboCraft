# Recording VISION Studio · AI company mission

## Primary take · Atlas Field Systems

Use this take only after a real provider has completed it and the owner has verified the external read. The previous Phase 6 GitHub receipt, injected failures, local tool runs and preview screenshots cannot establish that. The Atlas fixture supplies synthetic facts, roles and permissions. It creates no tasks, receipts, answers or approvals.

### Private setup before recording

Use a separate directory and the source ZIP. On Windows use Node 26, PowerShell 7 and Chromium. Keep provider credentials, account information and unrelated browser sessions out of the recording. Use an isolated test account. From the project root run

~~~powershell
npm.cmd ci --no-audit --no-fund
npx.cmd playwright install chromium
npm.cmd run build
pwsh -NoProfile -File scripts/Start-AI-Qualification.ps1 -Provider groq -LimitMicrousd 250000
~~~

This launcher uses the existing server environment mechanism. It clears inherited provider settings for its child, prompts for explicit spending authorization and masks the key. Cancel unless the owner approves the cost. Never paste a key into chat, the app, a command argument or a document. Check the rates before confirming. The defaults are [Groq GPT-OSS-120B](https://console.groq.com/docs/model/openai/gpt-oss-120b) at USD 0.33 input and 0.71 output per million tokens, or [OpenAI GPT-4.1 mini](https://developers.openai.com/api/docs/models/gpt-4.1-mini) at USD 0.40 and 1.60 with `-Provider openai`. Stop if pricing differs. The local cumulative ledger uses estimated USD and retains unresolved reservations. Compare to provider billing separately. It uses .vision-local/atlas-qualification.sqlite. Keep the same database, provider and port for both objectives. Ctrl+C stops the server.

Open a second terminal in the same directory and run

~~~powershell
node scripts/prepare-competition-demo.mjs --ai --chromium http://127.0.0.1:5182/
~~~

This opens the dedicated Atlas browser profile. A configured key is untested until actual inference returns. Atlas needs no Google credential. Its only external business tool is an approved public GitHub metadata GET. The server never sends repository contents, credentials or private business data to GitHub. The selected model receives the synthetic brief, allowed role information and relevant tool data. Rerunning the helper preserves employee edits and skips retired identities. Check that the employees still match the provider, budgets and grants. A mismatch requires owner review in Build.

### Show the actual handoffs

1. In Operate show the five hired employees. Select **Company**, explicitly check **Use configured AI** and enter the following objective.

> Discover coworkers and delegate to two different specialists. Read company records for the pilot. Calculate budget variance by category using those figures. Inspect GitHub RKA14406/VISION-Studio-RoboCraft with my approval. Use the receipts to create a PDF report with the total overrun, escalation decision and verified default branch.

2. Choose **Plan mission**. This previews the eligible lead, model, permissions and ceiling. It makes no inference call. Choose **Run mission** only within the authorized budget. Planning now happens through the provider. Show Network and Full details. Expect a discovery receipt and distinct handoffs to the records and finance specialists. Use the actual names, sequence and outcomes on screen. The model chooses its calls and may ask for clarification.
3. When a GitHub action pauses, show the pending request and verify its exact owner and repository. The owner must personally choose **Approve exact action** within 60 seconds for a single public read. If wrong, decline. Never approve automatically. A timeout or refusal ends this path. No Drive upload, publication or private repository access is needed.
4. Inspect the company knowledge receipt, finance CSV, public repository JSON and PDF. Independently sum the three rows. Planned is 350 JOD and actual is 396 JOD, a 46 JOD overrun above the 30 JOD escalation threshold. Compare the repository ID, default branch and timestamp against the [public repository metadata](https://api.github.com/repos/RKA14406/VISION-Studio-RoboCraft) if a separate check is authorized. Check the PDF against both sources. A file digest only verifies bytes. If the people, arithmetic, repository evidence or report are missing or inconsistent, treat this as an incomplete take.
5. Show request IDs, per-employee costs and receipts after refresh. Close the Atlas browser window and keep the server running. Run the audit in the same directory. Optionally append the root task ID to inspect an earlier AI mission within the recent history.

~~~powershell
node scripts/audit-ai-mission.mjs http://127.0.0.1:5182/ > .vision-local/atlas-audit.json
~~~

The audit reads only the existing owner session, recomputes SHA-256 over each download and checks the GitHub decision, request and HTTP response order when a GitHub receipt exists. Match provider request IDs and usage independently with the provider. Exclude credentials and private data from the submission. Do not equate a clean local audit with proof of inference.

### Different objective and failure checks

Reopen the same Atlas profile. Select Company and AI explicitly. Use this independent objective if the spending authorization covers it.

> Work with a colleague. Before tomorrow's opening, which of these messages needs the duty manager first? Prepare a handover sheet for "A duplicate charge", "My delivery is late", and "I suspect login fraud".

Inspect which employee the model actually chooses. Check the exported routing sheet, priority and advice. Nothing should be sent. This wording has no offline rule match. If the provider fails, show the failure and any retained results. For a separate denial rehearsal within an authorized budget, request only the GitHub inspection and decline. Verify there is no GitHub request or result for that attempt. A retry needs a fresh mission and decision. Google Sheets and private Drive require a separate authorized configuration in the [Google setup](../README.md) and [judge guide](../Judge_Testing_Guide.md). The Atlas launcher intentionally leaves those disconnected.

## Backup take · Juniper · explicit offline rules

Use the Juniper mission below for a repeatable, zero-model-spend demonstration. The six employees are synthetic and their abilities are real. This is a rules-based plan running actual company tools. Explain that distinction on screen. The subsequent public GitHub lookup is a separate live external read. A fresh take requires a fresh owner decision.

### Start the backup on Windows

Use Node 26 with npm, PowerShell 7, Python 3 with the python command, and FFmpeg with libass on PATH. Check that Chromium can use hardware acceleration. Extract the **source ZIP** into its own directory. Run these commands there. Omit installation and build if you are using the already running candidate on port 5181.

~~~powershell
npm.cmd ci --no-audit --no-fund
npx.cmd playwright install chromium
npm.cmd run build
$env:VISION_AUTHORIZE_LIVE='NO'
$env:VISION_EXECUTION_DB='.vision-local/recording.sqlite'
npm.cmd run preview:employee
~~~

In a second PowerShell window in that same directory run the following command. It opens a dedicated persistent Chromium profile on loopback. Keep this window for the take. If another instance of this profile is open, close that instance first. No model or Google credentials are needed.

~~~powershell
node scripts/prepare-competition-demo.mjs --mission --chromium
~~~

The helper creates the fixture only in its isolated browser profile and company. It adds absent starter employees, skips retired identities, preserves edited grants, and creates no results, tasks or approvals. A clean profile and a new database give an empty history. Use a consistent port for persistence.

### Offline technical take

1. Use 1920 × 1080 landscape and keep the technical recording under ten minutes. Start with the problem of transferring approved product facts, costs and creative material across teams. Show Build, Marketplace, skill suggestions and the employee-specific grant and review checkboxes. Templates are prospective roles. Return to Operate.
2. Select **Company** in the assignment menu. Keep Local rules selected. Do not claim AI reasoning. Enter the objective below and press **Plan mission**. Show Orbit and all five specialists, then **Run mission**.

> Research company facts, calculate 9 kits at 1.875 JOD plus 4.250 JOD, create a content calendar 2026-12-28, a poster and a PDF report for "Sora"

3. Orbit discovers coworkers and delegates. Scout reads local company knowledge, Vale calculates the cost and Reed schedules drafts. Pixel waits for owner review of the actual title, caption and closing text. Switch to Network to see receipt arrows and the pending request. Check the values before choosing **Approve exact action** within 60 seconds. No automatic approval. If the timer expires, inspect the retained work and run a new plan.
4. Inspect the CSV, vertical PNG and PDF under Full details. The actual arithmetic is 9 × 1.875 + 4.250 = **21.125 JOD**. This is a business estimate, separate from the model cost. Open a verified preview, download the files, show their creators and receipt hashes, then refresh. Repeat with 7 kits for **17.375 JOD**. Declining the poster preserves the calendar and prevents poster and PDF production.
5. Return to Company. With internet available, enter **Inspect GitHub RKA14406/VISION-Studio-RoboCraft**. Plan, run, and inspect the exact public destination. Show the pending state and the absence of a receipt. The owner can approve this read. Open the verified JSON and compare it to the public repository. Repeat, decline and inspect the absence of an external request. A denied request, rate limit or offline result is never a successful lookup.
6. For surprise input try **Calculate 14 units at 2.375 JOD plus 1.500 JOD** for **34.750 JOD**, or **Create a chart** with the CSV below in Supporting data. Ask for a WhatsApp send to show an unavailable service. Finish with safeguards and boundaries. Keep the public Reel separate and follow the [recording checklist](RECORDING.md).

~~~csv
Branch,Orders
Amman,27
Irbid,18
Aqaba,31
~~~

