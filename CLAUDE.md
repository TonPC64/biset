# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

Biset is a client-side PWA for tracking shared grocery/household expenses. Users log items from receipts, categorize them, then generate a split-expense report (tab-separated) that copies directly to clipboard for pasting into spreadsheets. All logic runs in the browser — no backend.

## Commands

```sh
bun install          # Install dependencies
bun run dev          # Dev server on port 8080
bun run build        # Type-check + production build
bun run lint         # Lint with oxlint (lint:fix to auto-fix)
bun run fmt          # Format with oxfmt (fmt:check to verify)
bun run type-check   # Vue TypeScript type check only

# Tests
bun run test:unit        # Unit/component tests with Vitest (headless)
bun run test:unit:dev    # Unit/component tests with Vitest (watch mode)
bun run test:e2e         # E2E tests with Playwright against production build
bun run test:e2e:dev     # E2E tests with Playwright UI
```

## Architecture

The app is a single-page Vue 3 application. Almost all business logic lives in one file:

**[src/views/Biset.vue](src/views/Biset.vue)** — the entire core feature: item input form, item list table, expense-split report generation, and clipboard copy. It uses the Options API (`defineComponent`) mixed with a `<script setup>` block at the top for icon/composable imports. This dual-script pattern is intentional — the Options API component needs access to `this`, while `useClipboard` from `@vueuse/core` is called inside a method at runtime (not at setup time).

**Report generation logic** ([Biset.vue `report()`](src/views/Biset.vue#L652)): Items are grouped by `type` key into a `ReportGroup`. For each group, each person's share is calculated by `Math.round(priceSum * percentage / 100)`, with the payer receiving the remainder to avoid rounding drift. The report is serialized as tab-separated values for direct paste into Excel/Sheets.

**[src/views/Scan.vue](src/views/Scan.vue)** (route `/scan`) — receipt scanning: upload/crop a photo ([CroppedImage.vue](src/components/CroppedImage.vue)), then OCR with Gemini ([geminiOcr.ts](src/utils/geminiOcr.ts), user's own API key in localStorage) or offline Tesseract.js (`tha+eng`) parsed by [receiptParser.ts](src/utils/receiptParser.ts). Parsed rows are reviewed, then added to the Biset list.

**HEIC photos** are decoded in a Web Worker ([heic.worker.ts](src/utils/heic.worker.ts)) with libheif's separate `.wasm` ([heic.ts](src/utils/heic.ts)); the `.wasm` is excluded from the PWA precache.

## Tech Stack

- **Vue 3** + **TypeScript** — Options API in Biset.vue (not Composition API)
- **Tailwind CSS** + **DaisyUI** — all styling via utility classes; DaisyUI components (`select`, `table`, `btn`, `modal`, `toast`)
- **Vite** + **vite-plugin-pwa** — PWA manifest auto-generated
- **Vitest** — unit/component tests (`src/**/__tests__/`)
- **Playwright** — E2E tests (`e2e/`)
- **Bun** — package manager and script runner

## Data Shape

People and split percentages are user settings, not code: [peopleSettings.ts](src/utils/peopleSettings.ts) validates and stores them in localStorage (`biset_people`), and [PeopleSetup.vue](src/components/PeopleSetup.vue) is the setup modal — required on first launch, reopened from the icon next to "Who pays?". `STORES` and `TYPES` option lists live in [src/utils/options.ts](src/utils/options.ts) and are shared by `Biset.vue`, `Scan.vue`, Gemini OCR, and the CLI (`cli/index.ts`).
