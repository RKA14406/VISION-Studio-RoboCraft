import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const baseUrl = process.argv[2] ?? 'http://127.0.0.1:4173'
const output = process.argv[3] ?? 'test-results/studio-capture'
const screenshotOnly = process.argv.includes('--screenshots-only')
const args = process.platform === 'win32'
  ? ['--enable-gpu', '--ignore-gpu-blocklist', '--force-high-performance-gpu', '--use-angle=d3d11']
  : []

await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'chromium', args })
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
  const diagnostics = []
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type())) diagnostics.push({ level: message.type(), message: message.text() })
  })
  page.on('pageerror', error => diagnostics.push({ level: 'error', message: error.message }))
  await page.goto(`${baseUrl}/?benchmark=1`)
  await page.waitForFunction(() => window.studioBenchmark?.sample().calls > 0, null, { timeout: 45000 })

  for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [390, 844]]) {
    await page.setViewportSize({ width, height })
    await page.getByRole('button', { name: 'Reset camera', exact: true }).click()
    await page.mouse.move(1, 1)
    await page.waitForTimeout(1500)
    if (width === 1920 && !screenshotOnly) {
      await page.waitForTimeout(3000)
      await page.evaluate(() => window.studioBenchmark.clear())
      await page.waitForTimeout(10000)
      const { frames, position, points, ...rendererStats } = await page.evaluate(() => window.studioBenchmark.sample())
      const sorted = frames.toSorted((a, b) => a - b)
      const percentile = q => sorted[Math.floor(sorted.length * q)]
      const total = frames.reduce((sum, ms) => sum + ms, 0)
      const result = { browser: browser.version(), width, height, ...rendererStats, count: frames.length,
        averageFps: 1000 * frames.length / total, medianMs: percentile(.5), p95Ms: percentile(.95) }
      await writeFile(join(output, 'performance.json'), JSON.stringify(result, null, 2) + '\n')
      console.log(result)
    }
    await page.screenshot({ path: join(output, `${width}x${height}.png`) })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Focus room', exact: true }).click()
  await page.mouse.move(1, 1)
  await page.waitForTimeout(1500)
  await page.screenshot({ path: join(output, 'engineering-focus.png') })
  await writeFile(join(output, 'browser-diagnostics.json'), JSON.stringify(diagnostics, null, 2) + '\n')
  if (diagnostics.some(entry => entry.level === 'error')) throw new Error('Browser rendered with errors. See browser-diagnostics.json.')
} finally {
  await browser.close()
}
