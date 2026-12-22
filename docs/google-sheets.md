# Send to Google Sheet

Biset can append your split report straight into your own Google Sheet instead of copy → paste. It's optional — **Report & Copy** keeps working as before.

## What it does

When you press **Send to Sheet**, the report rows are added to the tab for the bill date's month, named like `ก.ย. 69` (Thai short month + Buddhist-era year). If that tab doesn't exist yet, it's created by duplicating your **`Template`** tab. Rows are only ever appended — nothing is overwritten or deleted.

## Your sheet

Start from [`docs/biset-template.xlsx`](./biset-template.xlsx) (**File → Import → Upload** in Google Sheets, then replace `Person 1` / `Person 2` in `N21:O21`, the chart title, and the `H5:H64` / `J5:J64` dropdown validation with your own names), or make sure your existing sheet matches:

- A tab named exactly **`Template`**.
- Headers in row 4; item rows start at **row 5**.
- Columns **C:K**: Date, Lists, Prices, Category, Store, Who (1), How many (1), Who (2), How many (2).
- **2 people** (the template has two Who / How many column pairs). With more people set up in Biset, Send is disabled.

## Set up (about 5 minutes)

1. Open your Google Sheet → **Extensions → Apps Script**.
2. Replace the contents of `Code.gs` with [`apps-script/Code.gs`](../apps-script/Code.gs) from this repo, then **Save**.
3. **Deploy → New deployment** → ⚙️ next to "Select type" → **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone** — not "Anyone with Google account" (that returns a 403 "Access required" page)
4. **Deploy**, then authorize: choose your account → **Advanced** → **Go to … (unsafe)** → **Allow**. The warning appears because it's your own unverified script; it can only access this spreadsheet.
5. Copy the **Web app URL** (`https://script.google.com/macros/s/…/exec`).
6. In Biset: make a report with **Report & Copy** → **Send to Sheet** → paste the URL → **Test** (shows "Connected to <your sheet>") → **Save**.

To change or remove it later, use the ⚙️ **Sheet settings** button next to Send to Sheet.

## Updating the script

**Deploy → Manage deployments** → ✏️ → Version: **New version** → **Deploy**. Editing the existing deployment keeps the same URL.

## Security

Treat the Web app URL like a password. Anyone who has it can:

- **add rows** to your month tabs — including formulas — and **create new tabs** from your Template;
- see your **spreadsheet's name** (via the connection test).

The script can't delete or edit existing cells, but a malicious formula could, for example, try to send cell contents to an outside site when you open the sheet. So keep the URL private: Biset stores it only in your browser. Use **Disconnect** in ⚙️ Sheet settings on shared devices, and delete the deployment (**Deploy → Manage deployments**) if the URL leaks.

## Template fixes worth making

[`docs/biset-template.xlsx`](./biset-template.xlsx) already includes these fixes. If your sheet came from the original Biset template:

- `N26` should be `=SUMIFS(I5:I1003,F5:F1003,M26)` — it had `I13:I1006,F13:F1006`, which skips rows 5–12.
- `N34` / `O34` can be wrapped in `IFERROR(...,0)` to avoid `#DIV/0!` when totals are zero.
- Add any missing stores (e.g. Go Wholesale, Nitori, Lotus online, BigC online, Donki, IKEA, Other) to the data validation list on `G5:G64`.
- Replace the names in `N21:O21`, the chart title, and the `H5:H64` / `J5:J64` validation list with your own.
- `I2` and `K2` (`=E2*0.65`, `=E2*0.35`) are unused leftovers.
- `A1` had a stray `,`, and two placeholder chart images (`Chart1`, `Chart3`) can be removed.

## Troubleshooting

| Problem                             | Fix                                                                        |
| ----------------------------------- | -------------------------------------------------------------------------- |
| "Couldn't reach your sheet script…" | Deployment access isn't **Anyone**, or the URL is wrong. Check step 3.     |
| `No "Template" tab to copy`         | Rename your template tab to exactly `Template`.                            |
| Sending takes 15–30 seconds         | Normal for Apps Script now and then. Don't press Send twice.               |
| "didn't answer in time"             | The rows may still have been added — check the sheet before sending again. |
