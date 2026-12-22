---
name: biset
description: Scan grocery receipts and split shared household expenses to Google Sheets or TSV/JSON using the Biset (ใบเสร็จ) CLI. Use when asked to scan a receipt image, split a bill, list valid Biset store/category keys, generate a split report, or sync expenses to Google Sheets.
---

# Biset CLI

Biset (`bun run cli` / `biset`) is a zero-dependency CLI for scanning receipts, categorizing items, computing split-expense reports, and syncing rows to Google Sheets.

## Prerequisites

- Run from the `biset` repository root (with `bun install` completed for `scan` with `gemini` or `tesseract`).
- Config lives at `~/.config/biset/config.json` (override with `BISET_CONFIG`).
- Optional env vars: `GEMINI_API_KEY`, `BISET_SCAN_COMMAND`, `BISET_SHEET_URL`.

## Core Workflow

1. **Discover valid store and category keys** (never guess keys):
   ```sh
   bun run cli list --format json
   ```

2. **Check or configure people and split percentages** (must total 100%, 2–6 people):
   ```sh
   bun run cli config show
   bun run cli config set-people '[{"name":"Ton","percentage":65},{"name":"Amm","percentage":35}]'
   ```

3. **Scan a receipt image**:
   ```sh
   # Auto selects: command -> gemini -> tesseract
   bun run cli scan ./receipt.jpg --engine auto

   # Explicitly invoke any external AI agent CLI at runtime
   bun run cli scan ./receipt.jpg --engine command --cmd 'claude -p "Read {image}"'

   # Or save a default external agent command once
   bun run cli config set-scan-cmd 'my-agent --image {image}'
   ```
   When using `--engine command`, Biset substitutes `{image}` and `{prompt}`, writes the OCR prompt to `stdin`, sets `BISET_IMAGE_PATH` / `BISET_MIME_TYPE` / `BISET_OCR_PROMPT`, and parses raw, fenced, or prose-embedded JSON.

   If the calling agent already has vision, it can read the receipt image directly and skip `scan`, passing the verified items straight to `report`.

4. **Review items and generate the split report**:
   ```sh
   bun run cli report \
     --store tops \
     --date 2026-09-27 \
     --payer 0 \
     --items-file items.json \
     --format json
   ```
   - `--format tsv` prints tab-separated rows ready to paste into Sheets/Excel.
   - `--send` appends rows to the configured Google Sheet (requires exactly 2 people and `BISET_SHEET_URL` / `config set-sheet-url`).
   - Test Sheet connectivity with `bun run cli sheet test`.

## Exit Codes

- `0` — success
- `1` — runtime failure (e.g., external scan command failed, invalid JSON output, network error)
- `2` — usage/validation error (missing args, invalid store/category, missing config)
