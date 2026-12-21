import { test, expect, type Page } from '@playwright/test'

const FIXED_DATE = '2026-09-27'

const setUpPeople = (page: Page) =>
  page.addInitScript(() => {
    localStorage.setItem(
      'biset_people',
      JSON.stringify([
        { name: 'Ton', percentage: 65 },
        { name: 'Amm', percentage: 35 }
      ])
    )
  })

const addSampleItems = async (page: Page) => {
  await page.fill('#bill_date', FIXED_DATE)
  await page.selectOption('#store', 'tops')

  const items = [
    { name: 'milk', type: 'week1', price: '40' },
    { name: 'rice', type: 'week1', price: '189.5' },
    { name: 'mango', type: 'fruits', price: '12.5' }
  ]

  for (const item of items) {
    await page.fill('#input_name', item.name)
    await page.selectOption('#input_type', item.type)
    await page.fill('#input_price', item.price)
    await page.locator('#input_price').press('Enter')
  }
}

test.describe('UI snapshots', () => {
  test('home — first-launch people setup modal', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('dialog', { name: 'Set up people' })).toBeVisible()
    await expect(page).toHaveScreenshot('home-people-setup.png', { fullPage: true })
  })

  test('home — empty state (desktop)', async ({ page }) => {
    await setUpPeople(page)
    await page.goto('/')
    await page.fill('#bill_date', FIXED_DATE)
    await expect(page).toHaveTitle(/Biset/)
    await expect(page).toHaveScreenshot('home-empty-desktop.png', { fullPage: true })
  })

  test('home — empty state (mobile)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await setUpPeople(page)
    await page.goto('/')
    await page.fill('#bill_date_mobile', FIXED_DATE)
    await expect(page).toHaveTitle(/Biset/)
    await expect(page).toHaveScreenshot('home-empty-mobile.png', { fullPage: true })
  })

  test('home — items and split report (desktop)', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await setUpPeople(page)
    await page.goto('/')
    await addSampleItems(page)
    await page.getByRole('button', { name: /Report & Copy/ }).click()
    await expect(page.getByRole('button', { name: 'Send to Sheet' })).toBeVisible()
    await expect(page).toHaveScreenshot('home-report-desktop.png', { fullPage: true })
  })

  test('home — connect Google Sheet modal', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await setUpPeople(page)
    await page.goto('/')
    await addSampleItems(page)
    await page.getByRole('button', { name: /Report & Copy/ }).click()
    await page.getByRole('button', { name: 'Send to Sheet' }).click()
    await expect(page.getByRole('dialog', { name: 'Connect Google Sheet' })).toBeVisible()
    await expect(page).toHaveScreenshot('home-sheet-connect.png', { fullPage: true })
  })

  test('scan — landing page (desktop)', async ({ page }) => {
    await setUpPeople(page)
    await page.goto('/scan')
    await expect(page).toHaveTitle(/Biset/)
    await expect(page).toHaveScreenshot('scan-desktop.png', { fullPage: true })
  })

  test('scan — landing page (mobile)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await setUpPeople(page)
    await page.goto('/scan')
    await expect(page).toHaveTitle(/Biset/)
    await expect(page).toHaveScreenshot('scan-mobile.png', { fullPage: true })
  })
})
