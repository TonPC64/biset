// Biset → Google Sheets receiver — setup: https://github.com/TonPC64/biset/blob/main/docs/google-sheets.md
// Appends report rows to the month tab (e.g. "ก.ย. 69"), creating it from "Template" if missing.
const TEMPLATE_TAB = 'Template'
const FIRST_ROW = 5 // first item row (row 4 = headers)
const FIRST_COL = 3 // column C (Date)
const WIDTH = 9 // C:K = Date, Lists, Prices, Category, Store, Who1, HowMany1, Who2, HowMany2

function doGet() {
  return json({ ok: true, sheet: SpreadsheetApp.getActive().getName() })
}

function doPost(e) {
  const lock = LockService.getDocumentLock()
  try {
    const { tab, rows } = JSON.parse(e.postData.contents)
    if (typeof tab !== 'string' || !tab.trim()) throw new Error('Missing tab name')
    if (!Array.isArray(rows) || rows.length === 0) throw new Error('No rows to write')

    lock.waitLock(10000)
    const ss = SpreadsheetApp.getActive()
    let sheet = ss.getSheetByName(tab)
    let created = false
    if (!sheet) {
      const template = ss.getSheetByName(TEMPLATE_TAB)
      if (!template) throw new Error(`No "${TEMPLATE_TAB}" tab to copy`)
      sheet = template.copyTo(ss).setName(tab)
      ss.setActiveSheet(sheet)
      ss.moveActiveSheet(ss.getNumSheets())
      created = true
    }

    // next empty row = after the last row that has anything in C:K
    const existing = sheet
      .getRange(FIRST_ROW, FIRST_COL, sheet.getMaxRows() - FIRST_ROW + 1, WIDTH)
      .getValues()
    let next = FIRST_ROW
    existing.forEach((r, i) => {
      if (r.some((v) => v !== '')) next = FIRST_ROW + i + 1
    })

    const values = rows.map((r) => {
      const out = r.slice(0, WIDTH)
      while (out.length < WIDTH) out.push('')
      out[0] = r[0] ? new Date(`${r[0]}T00:00:00`) : '' // ISO date → real date cell
      return out
    })
    sheet.getRange(next, FIRST_COL, values.length, WIDTH).setValues(values)

    return json({ ok: true, tab, created, firstRow: next, count: values.length })
  } catch (err) {
    return json({ ok: false, error: String((err && err.message) || err) })
  } finally {
    lock.releaseLock()
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  )
}
