# Windows launch instructions

Open PowerShell 7 in the extracted `VISION_Studio` directory. Use Node.js 26.13.0 for the exact tested version. Ensure Python 3 and FFmpeg with `ass` and `libx264` are on PATH for posters and reels.

```powershell
npm ci
npm run build
./scripts/Launch-VISION.ps1 -CheckOnly
./scripts/Launch-VISION.ps1
```

If local script policy prevents the launcher, use the package script:

```powershell
$env:VISION_EXECUTION_DB = Join-Path (Get-Location).Path '.vision-local/competition.sqlite'
npm run dev:employee
```

Open [127.0.0.1:5181](http://127.0.0.1:5181/). Keep the server terminal open. Stop it with Ctrl+C when changing provider settings or starting the Google OAuth launcher. Keep the same origin, browser profile and SQLite file while configuring Google.

Configure the private environment in the README before attempting live tasks. The helper `node scripts/prepare-competition-demo.mjs` prepares the two-employee synthetic company in a dedicated Edge profile. The Google launcher must use port 5181. See the README for consent and resource provisioning, and the testing guide for expected outcomes. [README](../README.md) · [Judge testing guide](../Judge_Testing_Guide.md)

## Public competition release

[Source and README](https://github.com/RKA14406/VISION-Studio-RoboCraft) · [GitHub release](https://github.com/RKA14406/VISION-Studio-RoboCraft/releases/tag/robocraft-phase-2) · [Direct MVP download](https://github.com/RKA14406/VISION-Studio-RoboCraft/releases/download/robocraft-phase-2/VISION_Studio_MVP.zip)
