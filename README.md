# Biset

[![Vercel](https://deploy-badge.vercel.app/vercel/biset)](https://biset.vercel.app)

A small PWA for splitting shared grocery and household expenses. Log items from a receipt, tag each with a category, and copy a split report straight into a spreadsheet.

Everything runs in the browser — there is no backend.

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

- **Expense list** — add items with a category and price, pick the store and who paid.
- **Your own people** — set who shares the bills and each person's percentage; saved on your device.
- **Split report** — groups items by category, splits each total by the configured percentages (the payer absorbs rounding), and copies it as tab-separated values ready to paste into Google Sheets or Excel.
- **Receipt scanning** (`/scan`) — upload or photograph a receipt (JPG, PNG or iPhone HEIC), crop it, and turn it into items:
  - **Gemini** — most accurate; uses your own [Gemini API key](https://aistudio.google.com/apikey), stored only in your browser.
  - **Tesseract.js** — offline fallback for Thai + English, no key needed.
- **Send to Google Sheet** (optional) — append the report to your own sheet's month tab instead of pasting. See [docs/google-sheets.md](docs/google-sheets.md).
- **Installable PWA** — works offline once installed and prompts when a new version is available.

## Configuration

On first launch the app asks who shares the expenses and each person's share (2–6 people, totalling 100%). This is saved in your browser; change it any time with the people icon next to **Who pays?**.

Stores and categories are set in [`src/utils/options.ts`](src/utils/options.ts) (`STORES`, `TYPES`).

## CLI (for AI CLIs & scripts)

Biset includes a lightweight CLI that reuses the same report, validation, OCR, and Google Sheets logic with JSON/TSV output:

```sh
bun run cli --help
bun run cli list
bun run cli config set-people '[{"name":"Ton","percentage":65},{"name":"Amm","percentage":35}]'
echo '[{"name":"Milk","type":"week1","price":45}]' | bun run cli report --store tops
bun run cli report --store tops --date 2026-09-27 --items-file items.json --format tsv --send
bun run cli scan ./receipt.jpg --engine auto
bun run cli sheet test
```

Config is stored in `~/.config/biset/config.json` (override with `BISET_CONFIG`). Secrets can also be passed via `GEMINI_API_KEY` and `BISET_SHEET_URL`.

## Development

Requires [Bun](https://bun.sh) ≥ 1.3 and Node 24.

```sh
bun install
bun run dev          # http://localhost:8080
bun run build        # type-check + production build
bun run lint         # oxlint
bun run fmt          # oxfmt
bun run test:unit    # Vitest
bun run test:e2e            # Playwright (against the production build)
bun run test:snapshots      # Playwright UI snapshot checks for every page
bun run test:snapshots:update # Generate or update baseline UI snapshots
```

## Privacy

Receipts are processed in your browser. With a Gemini key set, the receipt image is sent directly from your browser to Google's Gemini API; nothing is sent anywhere else.

## License

[MIT](LICENSE)
