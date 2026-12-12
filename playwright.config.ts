import { defineConfig } from '@playwright/test'

const preview = process.env.STUDIO_E2E_URL
const baseURL = preview ?? 'http://127.0.0.1:5173'
const hardware = process.env.STUDIO_E2E_HARDWARE === '1'

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  timeout: 75_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    ...(hardware ? {channel:'chromium'} : {}),
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: { args: hardware && process.platform === 'win32'
      ? ['--enable-gpu','--ignore-gpu-blocklist','--force-high-performance-gpu','--use-angle=d3d11']
      : ['--enable-unsafe-swiftshader'] },
  },
  webServer: preview ? undefined : {
    command: 'npm run dev -- --port 5173 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})
