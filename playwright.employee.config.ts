import { defineConfig } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const port=5189
const url=`http://127.0.0.1:${port}`
export default defineConfig({
  testDir:'./tests/employee-e2e',
  workers:1,
  outputDir:'test-results-employee',
  timeout:120000,
  use:{channel:'chromium',baseURL:url,viewport:{width:1440,height:900},trace:'retain-on-failure',acceptDownloads:true,
    launchOptions:{args:['--enable-gpu','--ignore-gpu-blocklist','--force-high-performance-gpu','--use-angle=d3d11']}},
  webServer:{command:`npm exec vite -- preview --host 127.0.0.1 --port ${port} --strictPort --mode employee`,url,
    reuseExistingServer:false,env:{VISION_AUTHORIZE_LIVE:'NO',OPENAI_API_KEY:'',GROQ_API_KEY:'',
      VISION_EXECUTION_DB:`.vision-local/e2e-${randomUUID()}.sqlite`}},
})
