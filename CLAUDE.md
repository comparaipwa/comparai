# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Public PWA (GitHub repo `comparaipwa/comparai`; local folder `pwa-buscador-frontend`) built with Vite + vanilla JS, no framework, for comparing prices across Mercado Livre, Amazon, Shopee and AliExpress. The backend is the private sibling repository `../pwa-buscador-backend` (a Supabase Edge Function), which is a separate Git repository.

**This repository is public.** It must only ever know `VITE_API_URL`. Never add a Supabase key (anon or service role), a marketplace credential or a `.env` file. Anything prefixed `VITE_` is shipped to the browser.

## Commands

- `npm run dev`: dev server on :5173. The service worker is not registered in dev.
- `npm run build` / `npm run preview`: production build and preview. Use preview to test the service worker and offline behavior.
- Deploy: push to `main`, and `.github/workflows/pages.yml` publishes to https://comparaipwa.github.io/comparai/ using the repo variable `VITE_API_URL`.
- No test runner or linter is set up yet.

## Architecture

- `src/services/api.js` is the only module that talks to the backend. The response contract (`query`, `cached`, `updatedAt`, `expiresAt`, `sources{status,count,message}`, `products[]` as `NormalizedProduct`) is defined by the backend's `search-products/index.ts`. Change both repos together.
- `src/main.js` holds one `state` object and re-renders by rebuilding DOM nodes with the `el()` helper. API data must go through `textContent`/attributes (never `innerHTML`), and links go through `safeHref()`. Offer links use `target="_blank" rel="noopener noreferrer"`.
- Per-store problems come from `sources[store].status` and show as notices; they never block the other stores' results. Mock products (`isMock`) are never shown: every store with no real products gets a "Buscar no/na <loja>" button (`storeSearchUrl()` in `src/format.js`) that opens the store's own search in a new tab.
- The search term lives in `?q=` (pushState/popstate), so searches can be shared and reloaded.
- `public/service-worker.js` caches only same-origin shell files. On install it also reads `index.html` to precache the hashed `assets/*.js|css`. Bump `CACHE_VERSION` when changing it. `base: "./"` in `vite.config.js` keeps every path relative for subfolder hosting.
