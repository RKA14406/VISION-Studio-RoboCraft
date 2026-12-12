import { expect, test, type Page } from '@playwright/test'
import { layoutKey } from '../../src/studio/layout'
import { showcaseSessionKey } from '../../src/studio/showcase'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const sample = (page: Page) => page.evaluate(() => window.studioBenchmark!.sample())

async function openStudio(page: Page) {
  await page.goto('/?benchmark=1')
  await expect.poll(() => page.evaluate(() => window.studioBenchmark?.sample().triangles ?? 0)).toBeGreaterThan(100)
}

async function renameCompany(page: Page, name: string) {
  await button(page, 'Company settings').click()
  const settings = page.getByRole('dialog', { name: 'Company settings' })
  await settings.getByRole('textbox', { name: 'Company name' }).fill(name)
  await settings.getByRole('button', { name: 'Save name' }).click()
  await expect(settings.getByRole('status')).toHaveText('Company name saved.')
  await settings.getByRole('button', { name: 'Close company settings' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
}

test('uses one contextual drawer across keyboard modes, collapse and clean view', async ({ page }) => {
  await openStudio(page)
  const drawer = page.locator('[data-camera-panel]')
  await expect(button(page, 'Observe')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('complementary', { name: 'Room inspector' })).toBeVisible()

  await page.keyboard.press('b')
  await expect(button(page, 'Build')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: 'Expansion port' })).toBeVisible()
  await expect(drawer).toHaveCount(1)

  await page.keyboard.press('o')
  await expect(button(page, 'Operations')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('complementary', { name: 'Operations panel' })).toBeVisible()
  await expect(drawer).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Expansion port' })).toHaveCount(0)

  await button(page, 'Close operations panel').click()
  await expect(drawer).toHaveCount(0)
  await expect(button(page, 'Open studio panel')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('complementary', { name: 'Operations panel' })).toBeVisible()

  await page.keyboard.press('c')
  await expect(button(page, 'Exit clean view')).toHaveAttribute('aria-pressed', 'true')
  await expect(drawer).toHaveCount(0)
  await expect(page.locator('.scene-activity')).toHaveCount(0)
  await expect(button(page, 'Reset camera')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('complementary', { name: 'Operations panel' })).toBeVisible()
  await page.keyboard.press('v')
  await expect(page.getByRole('complementary', { name: 'Room inspector' })).toBeVisible()
})

test('picks a walking robot, follows it until orbit input and clears selection on deletion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openStudio(page)
  await button(page, 'Operations').click()
  await page.getByLabel('Simulation speed').selectOption('2')
  await button(page, 'Observe').click()

  const id = 'robot-engineering'
  const indicator = page.locator(`[data-activity-agent="${id}"]`)
  const walking = indicator.locator('[data-activity="walking"]')
  await expect(walking).toBeVisible({ timeout: 25_000 })
  const agent = (await sample(page)).agents.find(item => item.id === id)!
  expect(agent.activity).toBe('walking')
  await page.mouse.click(agent.screen[0], agent.screen[1])
  await expect.poll(async () => (await sample(page)).selectedRobot).toBe(id)
  const inspector = page.getByRole('complementary', { name: 'Room inspector' })
  await expect(inspector.getByText('Robot inspector', { exact: true })).toBeVisible()
  await expect(inspector.getByText('Pip', { exact: true })).toBeVisible()
  await expect(indicator).toHaveAttribute('data-detail', 'label')

  await button(page, 'Follow robot').click()
  await expect(button(page, 'Following')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await sample(page)).followingRobot).toBe(id)
  const view = (await sample(page)).position
  await expect.poll(async () => {
    const camera = (await sample(page)).position
    return Math.hypot(camera[0] - view[0], camera[2] - view[2])
  }).toBeGreaterThan(.04)

  const canvas = (await page.locator('#studio-view canvas').boundingBox())!
  const x = canvas.x + canvas.width * .26
  const y = canvas.y + canvas.height * .67
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 45, y + 20, { steps: 6 })
  await page.mouse.up()
  await expect.poll(async () => (await sample(page)).followingRobot).toBeNull()
  await expect.poll(async () => (await sample(page)).selectedRobot).toBe(id)

  await button(page, 'Edit department').click()
  await button(page, 'Remove room').click()
  await button(page, 'Confirm removal').click()
  await expect.poll(async () => (await sample(page)).selectedRobot).toBeNull()
  await expect.poll(async () => (await sample(page)).agents).toHaveLength(0)
  await expect(inspector.getByRole('heading', { name: 'Central hub' })).toBeVisible()
  await expect(indicator).toHaveCount(0)
  await button(page, 'Undo').click()
  await expect.poll(async () => (await sample(page)).agents).toHaveLength(1)
})

test('restores the personal company after a showcase edit and reload', async ({ page }) => {
  await openStudio(page)
  await renameCompany(page, 'Atlas Workshop')
  const personal = await page.evaluate(key => localStorage.getItem(key), layoutKey)
  expect(personal).toContain('Atlas Workshop')

  await button(page, 'Operations').click()
  await button(page, 'Load showcase company').click()
  await expect.poll(async () => (await sample(page)).agents).toHaveLength(6)
  await expect(button(page, 'Return to my company')).toBeVisible()
  await renameCompany(page, 'Showcase rehearsal')
  await expect.poll(() => page.evaluate(key => sessionStorage.getItem(key), showcaseSessionKey)).toContain('Showcase rehearsal')
  expect(await page.evaluate(key => localStorage.getItem(key), layoutKey)).toBe(personal)

  await page.reload()
  await expect.poll(() => page.evaluate(() => window.studioBenchmark?.sample().agents.length)).toBe(6)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Showcase rehearsal')
  await button(page, 'Return to my company').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Atlas Workshop')
  await expect.poll(async () => (await sample(page)).agents).toHaveLength(1)
  expect(await page.evaluate(key => localStorage.getItem(key), layoutKey)).toBe(personal)
  expect(await page.evaluate(key => sessionStorage.getItem(key), showcaseSessionKey)).toBeNull()
})

test('focuses a workflow handoff, respects pause and records rejection of the itemized mock quotation', async ({ page }) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openStudio(page)
  await button(page, 'Operations').click()
  await button(page, 'Load showcase company').click()
  await expect.poll(async () => (await sample(page)).agents).toHaveLength(6)
  await button(page, 'Start demonstration').click()

  const tasks = page.getByRole('list', { name: 'Task handoffs' })
  const intake = tasks.getByRole('button', { name: /^Log customer inquiry/ })
  await expect(intake).toHaveAttribute('aria-current', 'step')
  await button(page, 'Pause simulation').click()
  await expect(button(page, 'Resume simulation')).toBeVisible()
  const time = (await sample(page)).simulationTime
  const overview = (await sample(page)).zoom
  await intake.click()
  await expect.poll(async () => (await sample(page)).selectedRobot).toBe('robot-support')
  await expect.poll(async () => (await sample(page)).zoom).toBeGreaterThan(overview)
  const drawer = (await page.getByRole('complementary', { name: 'Operations panel' }).boundingBox())!
  const focused = (await sample(page)).agents.find(item => item.id === 'robot-support')!
  expect(focused.screen[0]).toBeLessThan(drawer.x)
  expect((await sample(page)).simulationTime).toBe(time)
  await expect(button(page, 'Operations')).toHaveAttribute('aria-pressed', 'true')
  await page.getByLabel('Simulation speed').selectOption('2')
  await button(page, 'Resume simulation').click()

  const quotation = page.getByRole('region', { name: 'Mock quotation' })
  await expect(quotation).toBeVisible({ timeout: 55_000 })
  await expect(quotation.getByText('Approval required', { exact: true })).toBeVisible()
  for (const item of ['One-page website', 'Responsive QA', 'Launch handoff', '280 JOD', '300 JOD']) {
    await expect(quotation.getByText(item, { exact: true })).toBeVisible()
  }
  await button(page, 'Reject').click()
  await expect(quotation.getByText('Rejected', { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Company simulation' }).getByRole('status')).toHaveText('Mock quotation rejected.')
  await expect(button(page, 'Approve mock quotation')).toHaveCount(0)
  await button(page, 'Reset simulation').click()
  await expect(quotation).toHaveCount(0)
  await expect(tasks).toHaveCount(0)
  await expect(button(page, 'Start demonstration')).toBeVisible()
  await expect.poll(async () => (await sample(page)).agents).toHaveLength(6)
})


test.describe('phone fallback', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('keeps the mode dock reachable and opens and closes Operations with touch', async ({ page }) => {
    await openStudio(page)
    const dock = page.getByRole('group', { name: 'Studio tools' })
    const controls = await dock.getByRole('button').all()
    for (const control of controls) {
      const box = (await control.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(390)
    }
    await button(page, 'Operations').tap()
    const panel = page.getByRole('complementary', { name: 'Operations panel' })
    await expect(panel).toBeVisible()
    await button(page, 'Load showcase company').tap()
    await expect.poll(async () => (await sample(page)).agents).toHaveLength(6)
    await button(page, 'Close operations panel').tap()
    await expect(panel).toHaveCount(0)
    await button(page, 'Workflow').tap()
    await expect(panel).toBeVisible()
    await button(page, 'Return to my company').tap()
    await expect.poll(async () => (await sample(page)).agents).toHaveLength(1)
  })
})
