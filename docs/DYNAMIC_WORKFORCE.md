# Shared departments in VISION Studio

**Phase 5+6 release** · Start with the [recording runbook](RECORDING_PHASE_6.md) and [current verification report](RELEASE_PHASE_6.md). This version has 23 executable operations across 72 role templates. The live read uses the owner-approved public GitHub operation. Prior provider and test results below describe earlier builds.

This update supersedes the staffing limits and removal guidance in the earlier [release report](FINAL_PHASE.md). Use the existing employee launcher and company profile. Reload an older open tab after updating the preview.

## Try it

1. Open My Company and select an existing department. Use **Hire here** or configure another copy of a role in Marketplace. Select the same office and grant only the abilities this employee needs. Confirm the review.
2. Select a desk, robot, employee list entry or network node. The assignment selector uses that employee's ID. In a shared room the inspector offers an individual picker. Open **View employee** to edit the profile. Names can repeat, so matching names show short ID suffixes in assignment controls.
3. With a second office on the floor, select **Transfer employee** and confirm the destination. This keeps the employee, grants, budget, history and robot identity. An active employee must finish or cancel work first. The full editor also permits a different office.
4. Select **Remove employee** and confirm. This removes the workstation, profile and access. Prior tasks, receipts, files, costs and the former employee's audit identity remain. The service rejects removal during active work, approval or a pending clarification. Empty departments remain on the floor until removed explicitly in Build.

## Why the original hire could replace someone

The old wizard filtered out occupied offices, copied a template robot identifier into the profile and used the same request for creation and editing. The server interpreted that identifier as an update and SQLite accepted conflicts on the company and robot pair. The layout, simulation and map also projected a single template robot per office even when the company had never hired anyone.

- The service now allocates both IDs on hire. HTTP configuration for existing setup scripts is insert-only. Changes address an employee within the authenticated company and reject mismatched robot IDs. SQLite updates by employee key. A scoped retirement record prevents identifier reuse. The direct in-process save helper remains compatible with legacy fixtures.
- The roster is authoritative. The browser stores room ID, slot, style, name and accent in the version 3 floor document on edits. Older v1/v2 layouts load with their existing locations. A floor import cannot create employees or grant access. Layout undo, removal and import reject dropping occupied departments.
- The 3D floor is derived from the layout and the persisted roster in hire order. Desks are spaced on a grid with a clear entrance aisle. Side rooms expand outward, shifting only their adjoining quadrants in depth. Matching entrance offsets keep corridors aligned. Each employee receives a shared-geometry workstation and their own robot rig. Expansion and contraction interpolate for about 460 ms, with immediate changes for reduced motion.
- The inspector, network, cameras, department status, assignment and approval views resolve employee identity separately from room identity. The old simulation remains available in its explicitly separate demonstration. Production room activity comes from execution records. The optional Arabic project checks staff eligibility and reuses the exact project members at approval.

## Verification

Run from the project folder with the preview stopped. The browser tests use isolated SQLite files or in-memory databases and controlled model responses. No live inference, purchases or uploads are needed.

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:employee
$env:STUDIO_E2E_HARDWARE='1'
npm.cmd run test:e2e
```

- **Layout** checks 0, 1, 2, 5 and 10 hires in every slot with five neighbors, monotonic growth to 24, aligned corridors, workstation clearance, a 24-person mixed floor, reversible transfers and reload. See tests/workforceLayout.test.ts.
- **Service** checks duplicate-role hires, distinct IDs, mismatched edits, cross-company rejection, permission and transfer integrity, active-task and approval locks, clarification, removal, replacement, retained receipts and scoped artifact downloads. See tests/dynamicWorkforce.test.ts.
- **Browser** exercises ten real hiring forms, two different permission sets, exact robot selection, editing, movement, removal and reload. A second test clicks every robot on a six-department floor with 19 people, then transfers and removes a worker in place. The controlled mission runs both within a department and across departments, with actual calculator results, changed input, verified reports and denied approval. The existing no-WebGL test remains included.
- **Scope** stays at six physical departments and 24 employees per company. One active root task per company is still enforced with linked delegation. Floor plans remain browser-local and company-scoped. A different browser needs its own layout or an exported floor. Keep the matching database and browser profile. No live provider path was exercised.

Screenshots in the evidence archive include staff-0 through staff-10 for the requested sizes, staff-network, staff-busy, staff-transfer, staff-removed, staff-contracted and staff-team-* for the controlled handoff. Release measurements are recorded in staff-employee.log. The performance samples measure the render loop on this machine over 3.2 seconds each. They do not certify GPU delivery or sustained thermal behavior.

## Results on the test laptop

TypeScript and the production build passed. All 114 unit and integration checks, 9 employee browser tests and 15 hardware-rendered scene tests passed. The SQLite restart test closed the file, reopened it and checked two same-name employees, their transferred department and the retired identity. An earlier classic-editor browser check caught duplicate sibling keys. Namespacing the editor key fixed it. Existing Vite bundle-size and Three.js Clock warnings remain.

At 1920 × 1080 on the RTX 3050 Laptop GPU with D3D11, the 19-person HD sample recorded 143.4 render callbacks/s and a 7.8 ms 95th percentile interval. The 18-person SD sample after transfer and removal recorded 129.7 callbacks/s and 10.3 ms. Other browser tests ran concurrently. The two samples cover different states and cannot establish a quality-mode speed comparison.

