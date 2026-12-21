import { test, expect, type Page } from '@playwright/test'

export const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbTESTdeployment_id-1/exec'

export async function setUp(page: Page, opts: { people?: 2 | 3; sheet?: boolean } = {}) {
  await page.addInitScript(
    ({ people, sheet, url }) => {
      const list = [
        { name: 'Ton', percentage: 65 },
        { name: 'Amm', percentage: 35 }
      ]
      if (people === 3) {
        list[0].percentage = 50
        list[1].percentage = 30
        list.push({ name: 'Pim', percentage: 20 })
      }
      localStorage.setItem('biset_people', JSON.stringify(list))
      if (sheet) localStorage.setItem('biset_sheet_url', url)
    },
    { people: opts.people ?? 2, sheet: !!opts.sheet, url: SCRIPT_URL }
  )
}

/** Fake Apps Script: GET → sheet name, POST → handler(body) */
export async function fakeScript(
  page: Page,
  onPost: (body: { tab: string; rows: unknown[][] }) => unknown
) {
  const posts: { tab: string; rows: unknown[][] }[] = []
  await page.route('https://script.google.com/**', async (route) => {
    const req = route.request()
    const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' }
    if (req.method() === 'GET')
      return route.fulfill({
        headers: cors,
        body: JSON.stringify({ ok: true, sheet: 'Home expenses' })
      })
    const body = JSON.parse(req.postData() ?? '{}')
    posts.push(body)
    return route.fulfill({ headers: cors, body: JSON.stringify(await onPost(body)) })
  })
  return posts
}

export async function makeReport(page: Page) {
  await page.selectOption('#store', 'tops')
  const type = await page
    .locator('#input_type option:not([disabled])')
    .first()
    .getAttribute('value')
  await page.fill('#input_name', 'milk')
  await page.selectOption('#input_type', type!)
  await page.fill('#input_price', '40')
  await page.locator('#input_price').press('Enter')
  await page.getByRole('button', { name: /Report & Copy/ }).click()
}

test('connect a sheet: validates the URL, tests it, saves it', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setUp(page)
  await fakeScript(page, () => ({ ok: true }))
  await page.goto('/')
  await makeReport(page)

  await page.getByRole('button', { name: 'Send to Sheet' }).click()
  const dialog = page.getByRole('dialog', { name: 'Connect Google Sheet' })
  await expect(dialog).toBeVisible()
  const url = dialog.getByRole('textbox', { name: 'Script URL' })

  await url.fill('https://script.google.com/macros/s/abc/dev')
  await expect(dialog.getByText(/ends with \/exec/)).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled()

  await url.fill(`  ${SCRIPT_URL}\n`)
  await dialog.getByRole('button', { name: 'Test' }).click()
  await expect(dialog.getByText('Connected to Home expenses')).toBeVisible()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  expect(await page.evaluate(() => localStorage.getItem('biset_sheet_url'))).toBe(SCRIPT_URL)
})

test('disconnect forgets the sheet', async ({ page }) => {
  await setUp(page, { sheet: true })
  await page.goto('/')
  await makeReport(page)
  await page.getByRole('button', { name: 'Sheet settings' }).click()
  const dialog = page.getByRole('dialog', { name: 'Connect Google Sheet' })
  await expect(dialog.getByRole('textbox', { name: 'Script URL' })).toHaveValue(SCRIPT_URL)
  await dialog.getByRole('button', { name: 'Disconnect' }).click()
  await expect(dialog).toBeHidden()
  expect(await page.evaluate(() => localStorage.getItem('biset_sheet_url'))).toBeNull()
})

test('sends the report to the month tab once, then locks until a new report', async ({
  page,
  context
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setUp(page, { sheet: true })
  let release!: () => void
  const slow = new Promise<void>((r) => (release = r))
  const posts = await fakeScript(page, async (body) => {
    await slow
    return { ok: true, tab: body.tab, created: true, firstRow: 5, count: body.rows.length }
  })
  await page.goto('/')
  await page.fill('#bill_date', '2026-09-27')
  await makeReport(page)

  const send = page.getByRole('button', { name: 'Send to Sheet' })
  await send.click()
  await expect(page.getByRole('button', { name: 'Sending…' })).toBeDisabled()
  await page.getByRole('button', { name: 'Sending…' }).click({ force: true }) // double tap
  release()
  await expect(page.getByText('Sent 1 row to ก.ย. 69 (new tab) ✓')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sent ✓' })).toBeDisabled()
  expect(posts).toHaveLength(1)
  expect(posts[0]).toEqual({
    tab: 'ก.ย. 69',
    rows: [['2026-09-27', 'milk', '=40', expect.any(String), 'Tops', 'Ton', 26, 'Amm', 14]]
  })

  await page.getByRole('button', { name: /Report & Copy/ }).click()
  await expect(page.getByRole('button', { name: 'Send to Sheet' })).toBeEnabled()
})

test('shows the script error and lets you try again', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setUp(page, { sheet: true })
  await fakeScript(page, () => ({ ok: false, error: 'No "Template" tab to copy' }))
  await page.goto('/')
  await makeReport(page)
  await page.getByRole('button', { name: 'Send to Sheet' }).click()
  await expect(page.getByText('No "Template" tab to copy')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Send to Sheet' })).toBeEnabled()
})

test('Send is unavailable for more than 2 people or without a bill date', async ({
  page,
  context
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setUp(page, { people: 3, sheet: true })
  await page.goto('/')
  await makeReport(page)
  await expect(page.getByRole('button', { name: 'Send to Sheet' })).toBeDisabled()
  await expect(page.getByText('Your sheet template has columns for 2 people')).toBeVisible()
})

test('Send needs a bill date', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setUp(page, { sheet: true })
  await page.goto('/')
  await makeReport(page)
  await page.fill('#bill_date', '')
  await expect(page.getByRole('button', { name: 'Send to Sheet' })).toBeDisabled()
  await expect(page.getByText('Pick a bill date first')).toBeVisible()
})

test('Report & Copy is locked while a send is in flight, so a new report cannot show the old send as done', async ({
  page,
  context
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setUp(page, { sheet: true })
  let release!: () => void
  const slow = new Promise<void>((r) => (release = r))
  await fakeScript(page, async (body) => {
    await slow
    return { ok: true, tab: body.tab, created: false, firstRow: 5, count: body.rows.length }
  })
  await page.goto('/')
  await makeReport(page)
  await page.getByRole('button', { name: 'Send to Sheet' }).click()
  await expect(page.getByRole('button', { name: 'Sending…' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Report & Copy/ })).toBeDisabled()
  release()
  await expect(page.getByRole('button', { name: 'Sent ✓' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Report & Copy/ })).toBeEnabled()
})

test('Send uses the store currently selected', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await setUp(page, { sheet: true })
  const posts = await fakeScript(page, (body) => ({
    ok: true,
    tab: body.tab,
    created: false,
    firstRow: 5,
    count: body.rows.length
  }))
  await page.goto('/')
  await makeReport(page) // store: Tops
  await page.selectOption('#store', 'bigc')
  await page.getByRole('button', { name: 'Send to Sheet' }).click()
  await expect(page.getByRole('button', { name: 'Sent ✓' })).toBeVisible()
  expect(posts[0].rows[0][4]).toBe('BigC')
})
