# Biset (ใบเสร็จ)

[![Vercel](https://deploy-badge.vercel.app/vercel/biset)](https://biset.vercel.app)

**Biset** — named after the Thai word **ใบเสร็จ** (*bai-set*, meaning *receipt*) — is a lightweight PWA and CLI for splitting shared grocery and household expenses. Scan or log items from a receipt, categorize them, and copy or send a split report straight to your spreadsheet.

Everything runs locally in your browser (or terminal) — there is no backend.

**Live:** https://biset.vercel.app

## Screenshots

| Expense list & split report | Receipt scanner (`/scan`) |
| --- | --- |
| ![Expense list and split report](e2e/snapshots.spec.ts-snapshots/home-report-desktop-chromium-linux.png) | ![Receipt scanner](e2e/snapshots.spec.ts-snapshots/scan-desktop-chromium-linux.png) |

<details>
<summary>More UI snapshots (mobile & modals)</summary>

| Mobile home | People setup | Connect Google Sheet |
| --- | --- | --- |
| <img src="e2e/snapshots.spec.ts-snapshots/home-empty-mobile-chromium-linux.png" width="240" alt="Mobile home" /> | ![People setup modal](e2e/snapshots.spec.ts-snapshots/home-people-setup-chromium-linux.png) | ![Connect Google Sheet modal](e2e/snapshots.spec.ts-snapshots/home-sheet-connect-chromium-linux.png) |

</details>

## Features

- **Expense list** — log items with a category and price, pick the store, bill date, and who paid.
- **Custom people & split** — configure 2–6 people and percentage shares (totalling 100%); saved on your device.
- **Split report** — groups items by category, splits each total by the configured percentages (the payer absorbs rounding), and copies tab-separated values ready to paste into Google Sheets or Excel.
- **Receipt scanning (`/scan`)** — upload or photograph a receipt (JPG, PNG, or iPhone HEIC), crop it, and turn it into items:
  - **Gemini AI** — extracts items, net prices after discounts, receipt date, store, and prefilled categories (automatically mapping fresh meal items to `week1`–`week5` from the receipt date). Uses your own [Gemini API key](https://aistudio.google.com/apikey), stored only in your browser.
  - **Tesseract.js** — offline fallback for Thai + English, no key required.
- **Send to Google Sheet** (optional) — append the split report directly to your sheet's Thai month tab (`ก.ย. 69`, etc.) instead of copy-pasting. See [docs/google-sheets.md](docs/google-sheets.md).
- **AI-friendly CLI** — run the same split, scan, and Google Sheets logic from the terminal or AI CLIs with structured JSON/TSV output.
- **Installable PWA** — works offline once installed and prompts when a new version is available.

## Configuration

On first launch, Biset asks who shares the expenses and each person's percentage share (2–6 people, totalling 100%). Settings are stored locally in your browser and can be edited anytime via the people icon next to **Who pays?**.

Preset stores and categories live in [`src/utils/options.ts`](src/utils/options.ts) (`STORES`, `TYPES`).

## CLI (for AI CLIs & scripts)

Biset ships with a zero-dependency CLI (`cli/index.ts`) that shares the same validation, split calculation, OCR, and Google Sheets sync logic as the web app:

```sh
bun run cli --help
bun run cli list                                       # valid store & category keys
bun run cli config set-people '[{"name":"Alice","percentage":65},{"name":"Bob","percentage":35}]'
echo '[{"name":"Milk","type":"week1","price":45}]' | bun run cli report --store tops
bun run cli report --store tops --date 2026-09-27 --items-file items.json --format tsv --send
bun run cli scan ./receipt.jpg --engine auto           # extracts date, store, week & categorized items
bun run cli scan ./receipt.jpg --engine command --cmd 'claude -p "Read {image}"'
bun run cli sheet test
```

When using `--engine command` (or saving a default with `bun run cli config set-scan-cmd <cmd>`), Biset runs any AI agent CLI at runtime: it substitutes `{image}` and `{prompt}` placeholders, passes the OCR prompt on `stdin`, sets `BISET_IMAGE_PATH` / `BISET_MIME_TYPE` / `BISET_OCR_PROMPT`, and parses the returned JSON (raw, fenced, or embedded in prose). With `--engine auto`, the order is `command` → `gemini` → `tesseract`.

Config is stored in `~/.config/biset/config.json` (override with `BISET_CONFIG`). Secrets and overrides can also be passed via `GEMINI_API_KEY`, `BISET_SCAN_COMMAND`, and `BISET_SHEET_URL`.

## Development

Requires [Bun](https://bun.sh) ≥ 1.3 and Node 24.

```sh
bun install
bun run dev                   # Dev server at http://localhost:8080
bun run build                 # Type-check + production build
```

## Testing & Code Quality

| Check | Tool | Command |
| --- | --- | --- |
| Type checking | `vue-tsc` (TypeScript) | `bun run type-check` |
| Linting | `oxlint` (`typescript`, `vue`, `unicorn`, `oxc`) | `bun run lint` / `bun run lint:fix` |
| Formatting | `oxfmt` | `bun run fmt:check` / `bun run fmt` |
| Unit tests | Vitest (7 suites: report, people, sheet sync, OCR, HEIC, CLI) | `bun run test:unit` |
| E2E tests | Playwright (`smoke`, `sheet`) | `bun run test:e2e` |
| UI visual snapshots | Playwright (7 full-page desktop/mobile/modal baselines) | `bun run test:snapshots` / `bun run test:snapshots:update` |

GitHub Actions ([`.github/workflows/ui-snapshots.yml`](.github/workflows/ui-snapshots.yml)) runs type-checking, linting, unit tests, production build, Playwright E2E tests, and UI snapshot diffs automatically on pushes to `main` and pull requests.

## Privacy

Receipts are processed locally in your browser (or CLI). When a Gemini API key is configured, the receipt image is sent directly to Google's Gemini API; nothing is sent to any third-party server.

## License

[MIT](LICENSE)
