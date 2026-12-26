# Client projects · Arabic judge walkthrough

This opt-in workflow adds a synthetic Amman agency, مدار الرقمية, to the existing Studio. Five configured employees handle a ceramics store launch for طِين. Use a fresh browser profile for a new owner. This mode is local and needs no cloud keys. It uses a separate database, rate card and test inbox. Keep those on the machine.

## Launch on Windows

Tested with Node 26, Python 3.12, Playwright Chromium, FFmpeg for recording only, and a running local Ollama installation with gemma4:latest. Allow time for the model download and first load. Start Ollama if its desktop application is closed. Run from the repository root in PowerShell.

```powershell
npm ci
npx playwright install chromium
python -m pip install --target .vision-local/python aiosmtpd==1.4.6 openpyxl==3.1.5
ollama pull gemma4:latest
npm run build
node scripts/launch-project.mjs
```

In a second terminal at the same path run the following command.

```powershell
node scripts/prepare-client.mjs
```

This opens the actual application at http://127.0.0.1:5193 in a dedicated browser profile. It creates a validated floor plan and the five roles via normal company and employee setup. No project, execution or decision is preloaded. Keep this browser profile to see previous runs. Close the earlier window before reusing the profile. Keep the server console open. Stop the server with Ctrl+C when finished.

## Quick check

1. On **Client projects**, click **استخدام مثال جاهز** and read the Arabic brief. Start with **تحليل الطلب وتوزيع المهام**. The manager runs locally. During work the camera follows active employees. Room buttons allow manual inspection.
2. Read the objectives, people, tools and cost. Approve the plan only if correct. Check the engineering schedule and line items. With the supplied rate card the four required items cost 620 + 160 + 110 + 310 = 1,200 JOD. The model can suggest an affordable optional service.
3. Choose **حذف الإضافة وإعادة التسعير**. Check the regenerated plan and the fresh price before accepting. Budget 1,500 JOD leaves 300 JOD. The 14 days start at receipt of the required inputs. Media spend and subscriptions are excluded.
4. Check the proposed copy and catalogue image. Authorize the local render if appropriate. This costs zero in provider fees. No publishing occurs.
5. Open both files, return to the project, and inspect the exact message, recipient and attachments. Only the synthetic address `store@tin.test` is supported. Choose **رفض وإيقاف** to exercise refusal. For a successful run, approve the test send. Read the receipt, download a file and reopen the project history. The matching original message is in `.vision-local/client-inbox`. The SMTP service has no forwarding path.
6. To try another input, start a new project and change the single budget to 1450 or change the number of days. Use an Arabic store request, one JOD budget and 10–45 days. An optional item is available only when the selected scope and budget allow it. This specialized workflow assumes the supplied agency and client catalogue. Other Studio employee tasks remain separate.

## How it works and what to inspect

The application checks owner, company, roster and capabilities. Each review is tied to the current proposal with a fresh reference and a 30-minute expiry. Revisions require a new decision. Existing task and artifact storage, employee permissions, calculator and office projection are reused. Ollama produces structured plans, scope decisions, finance comments, campaign copy and a closing sentence. The workflow defines the roles, constraints, schedule rules, templates and available operations. Day and budget parsing, exact integer fils, arithmetic, composition, delivery and verification use code.

The rate service on loopback port 17261 reads `.vision-local/services.xlsx`, initialized from `demo/services.json`. The isolated SMTP sink listens on loopback port 25261. A stable Message-ID deduplicates retries. Delivery checks the stored recipient, subject, body and each attachment. Local prototype only. Do not expose these ports publicly or use real client data. The dedicated launcher removes cloud keys from its process and selects `.vision-local/client-projects.sqlite`. Existing Studio startup instructions are unchanged.

For an automated rehearsal, stop the demo launcher first. Run `node scripts/launch-project.mjs --test-api` and in a second terminal run `node scripts/rehearse-project.mjs`. This uses port 5194 and a separate rehearsal DB. It makes real local model calls, exercises changed, stale and duplicate decisions and validates the downloaded bytes. It uses the same isolated mailbox. An automated test cannot establish human review.

The catalogue input `demo/tin.png` was generated ahead of execution with the assistant image generation tool for this fictional client. The running app composes its campaign artwork and three-page Arabic offer using local Chromium and the generated text. IBM Plex Arabic is bundled with its OFL license in `public/plex-OFL.txt`. No paid image generation or live social publishing is implemented in this flow. Live storefront setup, social posting and production mail integration for this workflow remain future work.

