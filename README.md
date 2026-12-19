# Shelf

Shelf makes reading feel like something people are drawn to, not a chore. It is a privacy-first, offline-capable web app and PWA where your library, reading progress, bookmarks, habit streaks, and word bank stay on your device.

## Features

- **Today**: Daily reading goal ring (5, 10, 15, or 30 min), 7-day streak strip, Continue reading card, Wikipedia "On this day in history" with offline fallback, Expression of the day, Guess-the-year history quiz, spaced-repetition Word bank flashcards (1, 3, 7, 16, 35 days), and daily curated picks.
- **Discover**: Hand-picked public-domain catalog from Standard Ebooks organized by shelf (including computed "Quick reads"), instant search, book preview sheets, and one-tap offline EPUB download.
- **Library**: Local IndexedDB storage (via Dexie) with file picker and drag-and-drop import, deduplication, 480px WebP cover thumbnails, search, type filter, storage usage reporting, and automatic migration from the `shelf-offline-v1` single-file prototype.
- **Reader**: Safe allowlist-sanitized EPUB reader, CBZ comic viewer with swipe/arrow keys, mobile-friendly PDF viewer via `pdfjs-dist` with page memory, Office documents (`docx`, `xlsx`, `pptx`, `odt`, `ods`, `odp`), Markdown, CSV/TSV, text/code, images, audio/video, and ZIP archives. Includes bookmarks, display themes (Dark, Sepia, Light), fonts, sizing without losing your place, and tap-to-define via Wiktionary.
- **PWA**: Installable on mobile and desktop with offline app shell caching via `vite-plugin-pwa`.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Scripts

- `npm run dev` - Start the development server on port 3000.
- `npm run build` - Build the production bundle into `dist/`.
- `npm run preview` - Preview the production build locally.
- `npm run typecheck` - Run strict TypeScript typechecking (`tsc --noEmit`).
- `npm test` - Run Vitest unit tests (parsers, progress, streaks, quiz, spaced repetition, migration).
- `npm run test:e2e` - Run Playwright end-to-end tests against the built preview server.

## Deploying as a Static Site

Shelf runs entirely in the browser with no backend server required.

### Vercel

1. Push the repository to GitHub/GitLab/Bitbucket and import it in Vercel.
2. Build Command: `npm run build`
3. Output Directory: `dist`
4. Add a rewrite rule in `vercel.json` so deep links like `/discover`, `/library`, and `/read/:id` serve `index.html`:

```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

### Netlify

1. Connect the repository in Netlify.
2. Build Command: `npm run build`
3. Publish Directory: `dist`
4. Add `public/_redirects`:

```text
/* /index.html 200
```

## Adding Books to the Catalog

All public-domain books live in `src/data/catalog.ts` inside `RAW_CATALOG`. Each entry is a tuple:

```ts
[
  path,        // Standard Ebooks URL path, e.g. 'mary-shelley/frankenstein'
  title,       // Display title
  author,      // Author name
  words,       // Approximate word count (used for read time and Quick reads < 41,000)
  coverHash,   // Cover image SHA hash from Standard Ebooks
  shelf,       // One of: 'history' | 'africa' | 'mind' | 'thrills' | 'myths' | 'classics' | 'faith'
  hook,        // Short 1-2 sentence pitch
  downloadFile // Optional: override filename if it differs from path.split('/').join('_') + '.epub'
]
```

Note: Standard Ebooks downloads must include `?source=download` (handled automatically by `bookDownloadUrl` in `src/data/catalog.ts`) and are validated against the ZIP signature (`0x50 0x4b`).
