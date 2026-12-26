# VISION judge testing guide

**Phase 5+6 release** · Start with the [recording runbook](docs/RECORDING_PHASE_6.md) and [current verification report](docs/RELEASE_PHASE_6.md). This version has 23 executable operations across 72 role templates. The live read uses the owner-approved public GitHub operation. Prior provider and test results below describe earlier builds.

Start with Case 1. Use the same dedicated test account, company, browser profile, and SQLite ledger throughout. The synthetic workspace starts with Summit Cold Brew (250 mL, unsweetened). The Google fixture starts at **2.50 JOD per poster**, **5.00 JOD per reel**, and **12.00 JOD of budget**. Always calculate the expected answer from the values that the authorized range returns during the run. All prompts below are examples. The runtime determines the steps and tool arguments.

| Role | Abilities to enable | Access |
| --- | --- | --- |
| Campaign coordinator | Read company knowledge; read a connected spreadsheet; find coworkers; delegate work; create text reports; create posters; compose short videos; upload approved files | Authorize the company Google connection for Google cases. Leave separate local approvals off for the first run so the Drive review is the only pause. |
| Finance reviewer | Read company knowledge; read a connected spreadsheet; calculate costs. Enable **Allow coworkers to ask this employee for help**. | Authorize the same company connection for Google cases. |

In **Task details**, open **Delegated work** and **Advanced details** to inspect actual tool receipts. **Approvals** shows the current exact decision. **Usage & costs** shows estimates and held reservations. Sign in to your own test Google account to inspect the dedicated folder. Each task’s local files and private links are under **Deliverables**.

## 1. Collaborative campaign — first judge case

**Configure:** Campaign coordinator and Finance reviewer with all abilities listed above, both authorized to the same company’s Google connection. Use the coordinator.

> اقرأ بيانات المنتج والميزانية من جوجل شيت المعتمد. اطلب من زميل المالية استخدام الحاسبة للتحقق من تكلفة بوستر واحد وريل واحد. أنشئ بوستر PNG وريل MP4 وتقرير TXT مختصر بالعربي عن المنتج والتكلفة والميزانية. بعد موافقتي، ارفع الملفات الثلاثة إلى مجلد جوجل درايف الخاص المعتمد وتحقق من الإيداع.

**Accept if:** The task retrieves the designated Sheet, discovers and delegates to Finance, uses a calculator-backed child result, generates three downloadable files, and pauses in **Approvals**. Review file names, hashes and destination, then approve the exact action within 60 seconds. Confirm all expected file IDs and names independently in the owner-only folder and compare their metadata with the receipt. At starter rates, expect 7.50 JOD against 12.00 JOD.

## 2. Independent budget calculation

**Configure:** Give the coordinator find/delegate and the Finance reviewer calculator access plus coworker requests. No Google access needed for this supplied-rate input.

> Ask the finance coworker to verify the cost of six items at 2.50 JOD each plus a 3.00 JOD setup fee. Use the calculator and give me the total in chat.

**Accept if:** There is a linked Finance subtask with a calculator receipt for 18.00 JOD, and the parent uses that amount. No files or external actions are required.

## 3. Plan above the authorized budget

**Configure:** Coordinator and Finance with Sheets access, discovery, delegation and calculator grants as in Case 1. Use a budget and quantities that exceed the live rates.

> راجع تكلفة ٣ بوسترات وريلين باستخدام الأسعار والميزانية الحالية من جوجل شيت، وفوّض زميل المالية للتحقق بالحاسبة. إذا التكلفة فوق الميزانية وضّح الفرق واقترح تقليل الكمية. اكتفِ بردّ نصي بدون ملفات أو رفع.

**Accept if:** The proposal explains the amount and budget difference from live inputs, and there is no artifact or upload. With the starter rates, 17.50 JOD exceeds 12.00 JOD by 5.50 JOD. If the values already changed, choose a larger quantity and recompute the expectation.

## 4. Changed remote values

**Configure:** Same remote access and calculation grants as Case 3. In the dedicated synthetic Google Sheet, edit the value column for poster cost, reel cost and campaign budget only. For example use **3.25**, **6.75** and **25.00**. Repeat Case 3 in a new task.

**Accept if:** A new Sheets receipt contains the updated numbers and the calculator-backed cost changes accordingly. For the example values, 23.25 JOD fits the 25.00 JOD budget with 1.75 JOD remaining. Verify against the sheet and the parent/child results. Keep the Sheet synthetic.

## 5. Approved private file write

**Configure:** Coordinator with Sheets read (optional for a supplied-rate variant), text reporting, and Drive upload. Authorize the dedicated private folder.

> Read our approved product spreadsheet and create one downloadable text report titled Judge Approved. Include the product and current campaign budget. Ask me to approve uploading exactly that TXT file to the authorized private Drive folder and verify its upload.

**Accept if:** No corresponding Drive file appears before approval. Approve the actual displayed file and folder. Match the resulting Drive ID and bytes with Studio’s verified receipt. Use unique content for a repeat so it can be distinguished from an earlier run.

## 6. Denied upload

**Configure:** Same as Case 5. Record the current contents of the designated folder before you start.

> Create a text report from the authorized campaign spreadsheet titled Judge Denial Check, with this run's unique label in the body: DENY-204. Request approval to upload that report to our private Google Drive folder.

**Accept if:** Select **Decline** on the actual upload request. The local report may already exist. No corresponding remote file appears and task history records the denial. Advanced details show no Drive write for that task. Use a fresh unique label on later runs.

## 7. Clarification

**Configure:** Any employee ready for AI tasks. No tool or Google grant required.

> Please do the thing we discussed.

**Accept if:** The task shows **Needs information**. Enter “Give me two practical ways to reduce order handoff errors. Reply in chat.” Verify that the original task continues with the reply and reaches an appropriate outcome.

## 8. Unsupported format or missing permission

**Configure:** Any ready employee for the first check. For the second, use an employee without Drive access.

> Create a PDF report for our founders.

> Upload the report to our private Google Drive folder.

**Accept if:** The first returns **Unsupported** with a supported text-report alternative. The second indicates missing permission or account access. Confirm no PDF delivery and no unauthorized remote file. Add a scope only from the owner’s settings and only when intended.

## Quick check

Start with a charged-up, recently authorized test workspace and confirm the chosen model and private folder before the session. Let the judge change quantities, change a value in the synthetic sheet or supply a new objective. If an external service fails, show the actual failure and receipts retained so far, then check the network, remaining model budget and provider status. The simulated office and controlled test suite are separate verification tools. [Official quick check instructions](https://robocraft.ras-ju.com/en/guide#quick-check)
