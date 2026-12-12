import { expect, test, type Page } from '@playwright/test'

const sample = (page: Page) => page.evaluate(() => window.studioBenchmark!.sample())
async function enter(page: Page) {
  await page.goto('/?benchmark=1')
  await expect.poll(() => page.evaluate(() => window.studioBenchmark?.sample().triangles ?? 0)).toBeGreaterThan(100)
}

test('picks actual room geometry and opens the unused 3D expansion port', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await enter(page)
  for (const id of ['hub', 'engineering', 'expansion']) {
    const [x,y] = (await sample(page)).points[id]
    await page.mouse.click(x,y)
    if (id === 'expansion') await expect(page.getByRole('heading', { name: 'Expansion port' })).toBeVisible()
    else await expect(page.getByRole('navigation', { name: 'Ground floor rooms' })
      .getByRole('button', {name: new RegExp('select .*' + id, 'i')})).toHaveAttribute('aria-pressed', 'true')
  }
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', {name:'Expansion port'})).toHaveCount(0)
  await expect(page.getByRole('button', {name:'Observe',exact:true})).toHaveAttribute('aria-pressed','true')
  expect(errors).toEqual([])
})

test('focuses, zooms, rotates, pans and restores the overview while paused', async ({ page }) => {
  await page.emulateMedia({ reducedMotion:'reduce' })
  await enter(page)
  await page.getByRole('button', {name:'Pause simulation'}).click()
  await expect(page.getByRole('button', {name:'Resume simulation'})).toBeVisible()
  const before = await sample(page)
  await page.getByRole('button', {name:'Focus selected room'}).click()
  await expect.poll(async () => (await sample(page)).zoom).toBeGreaterThan(before.zoom)
  await page.getByRole('button', {name:'Reset camera'}).click()
  await expect.poll(async () => (await sample(page)).zoom).toBeCloseTo(before.zoom,1)
  await page.getByRole('button', {name:'Zoom in'}).click()
  await expect.poll(async () => (await sample(page)).zoom).toBeGreaterThan(before.zoom)
  await page.getByRole('button', {name:'Rotate right'}).click()
  await expect.poll(async () => (await sample(page)).position[0]).toBeGreaterThan(before.position[0]+0.2)
  const rotated = await sample(page)
  const canvas = await page.locator('#studio-view canvas').boundingBox()
  const x = canvas!.x + canvas!.width * .42, y = canvas!.y + canvas!.height * .65
  await page.mouse.move(x,y)
  await page.keyboard.down('Shift')
  await page.mouse.down()
  await page.mouse.move(x+70,y+30,{steps:8})
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await expect.poll(async () => Math.abs((await sample(page)).points.hub[0] - rotated.points.hub[0])).toBeGreaterThan(15)
  await page.keyboard.press('r')
  await expect.poll(async () => (await sample(page)).zoom).toBeCloseTo(before.zoom,1)
  await page.getByRole('button', {name:'Resume simulation'}).click()
  await expect(page.getByRole('button', {name:'Pause simulation'})).toBeVisible()
})

test('retains display quality and exposes build preview through the keyboard', async ({ page }) => {
  await enter(page)
  await page.getByRole('button', {name:'Display settings'}).click()
  await page.getByRole('radio',{name:'Balanced'}).check()
  await page.getByRole('button',{name:'Close display settings'}).click()
  await page.reload()
  await page.getByRole('button',{name:'Display settings'}).click()
  await expect(page.getByRole('radio',{name:'Balanced'})).toBeChecked()
  await page.keyboard.press('Escape')
  await page.keyboard.press('b')
  await expect(page.getByRole('heading',{name:'Expansion port'})).toBeVisible()
  await page.keyboard.press('v')
  await expect(page.getByRole('heading',{name:'Expansion port'})).toHaveCount(0)
})

test('recovers a lost WebGL context and retains accessible mobile room controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enter(page)
  const lost = await page.locator('#studio-view canvas').evaluate(canvas => {
    const gl = (canvas as HTMLCanvasElement).getContext('webgl2')
    const extension = gl?.getExtension('WEBGL_lose_context')
    extension?.loseContext()
    return Boolean(extension)
  })
  expect(lost).toBe(true)
  await expect(page.getByRole('status')).toContainText('3D view unavailable')
  await page.getByRole('button', { name: 'Engineering', exact: true }).click()
  await page.getByRole('button', { name: 'Select Central hub' }).click()
  await expect(page.getByRole('heading', { name: 'Central hub' })).toBeVisible()
  await page.getByRole('button', { name: 'Close room details' }).click()
  await page.getByRole('button', { name: 'Retry 3D view' }).click()
  await expect.poll(() => page.evaluate(() => window.studioBenchmark?.sample().triangles ?? 0)).toBeGreaterThan(100)
  await expect(page.getByRole('button', { name: 'Central hub', exact: true })).toBeVisible()
})
