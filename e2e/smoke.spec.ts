import { test, expect, type Page } from '@playwright/test'

const setUpPeople = (page: Page) =>
  page.addInitScript(() => {
    if (!localStorage.getItem('biset_people'))
      localStorage.setItem(
        'biset_people',
        JSON.stringify([
          { name: 'Alice', percentage: 60 },
          { name: 'Bob', percentage: 40 }
        ])
      )
  })

test('visits the app root url', async ({ page }) => {
  await setUpPeople(page)
  await page.goto('/')
  await expect(page).toHaveTitle(/Biset/)
})

test('pressing Enter in the price field adds the item', async ({ page }) => {
  await setUpPeople(page)
  await page.goto('/')
  const type = await page
    .locator('#input_type option:not([disabled])')
    .first()
    .getAttribute('value')
  await page.fill('#input_name', 'milk')
  await page.selectOption('#input_type', type!)
  await page.fill('#input_price', '40')
  await page.locator('#input_price').press('Enter')
  await expect(page.getByText(/Total:\s*40\.00/)).toBeVisible()
  await expect(page.locator('#input_name')).toHaveValue('')
})

test('first launch asks who shares expenses, then remembers them', async ({ page }) => {
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: 'Set up people' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('textbox', { name: 'Person 1 name' })).toBeFocused()
  const save = dialog.getByRole('button', { name: 'Save' })

  await dialog.getByRole('textbox', { name: 'Person 1 name' }).fill('Nok')
  await dialog.getByRole('spinbutton', { name: 'Person 1 share' }).fill('70')
  await dialog.getByRole('textbox', { name: 'Person 2 name' }).fill('Pim')
  await dialog.getByRole('spinbutton', { name: 'Person 2 share' }).fill('20')
  await expect(dialog.getByText('Total 90% — needs 100%')).toBeVisible()
  await expect(save).toBeDisabled()

  await dialog.getByRole('spinbutton', { name: 'Person 2 share' }).fill('30')
  await expect(save).toBeEnabled()
  await save.click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Nok', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Ton')).toHaveCount(0)

  await page.reload()
  await expect(page.getByRole('dialog', { name: 'Set up people' })).toBeHidden()
  await expect(page.getByText('Pim', { exact: true }).first()).toBeVisible()
})

test('Escape does not skip first-launch setup', async ({ page }) => {
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: 'Set up people' })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toHaveCount(0)
})

test('People button edits the saved split, and Cancel keeps it', async ({ page }) => {
  await setUpPeople(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'People' }).click()
  const dialog = page.getByRole('dialog', { name: 'Set up people' })
  await expect(dialog.getByRole('textbox', { name: 'Person 1 name' })).toHaveValue('Alice')
  await dialog.getByRole('textbox', { name: 'Person 1 name' }).fill('Carol')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByText('Alice', { exact: true }).first()).toBeVisible()

  await page.getByRole('button', { name: 'People' }).click()
  await dialog.getByRole('button', { name: 'Add person' }).click()
  await dialog.getByRole('textbox', { name: 'Person 3 name' }).fill('Dan')
  await dialog.getByRole('spinbutton', { name: 'Person 1 share' }).fill('50')
  await dialog.getByRole('spinbutton', { name: 'Person 3 share' }).fill('10')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Dan', { exact: true }).first()).toBeVisible()
})
