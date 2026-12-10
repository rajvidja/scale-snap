# Scale Snap

Private, offline-first body weight and body fat % tracker built as an installable Progressive Web App (React + TypeScript + Vite).

All data lives locally in your browser via IndexedDB (`Dexie`). Camera OCR runs 100% on-device using `tesseract.js` (`ssd_int` 7-segment LCD model with `eng` fallback) against an in-memory `<canvas>` that is cleared immediately after OCR — no files, downloads, gallery saves, or cloud calls.

## Project Structure

- `src/data/` — IndexedDB schema (`db.ts`), repository (`entriesRepository.ts`), metrics/averages (`metrics.ts`), CSV export/import (`csvBackup.ts`)
- `src/features/` — `today/`, `scanner/`, `entry/`, `trends/`, `history/`, `settings/`
- `src/ui/` — Theme tokens & CSS (`ui/theme/`), shared components (`TabBar`, `GoalGaugeCard`, `DirectionalBadge`, `InstallBanner`, `SheetModal`), haptics (`ui/utils/haptics.ts`)
- `public/tesseract/` — Bundled `tesseract.js` worker, WASM cores, and offline traineddata (`ssd_int.traineddata.gz`, `eng.traineddata.gz`)

## Local Development & Phone Testing (HTTPS)

Camera access (`getUserMedia`) on phones requires HTTPS. Vite is configured with `@vitejs/plugin-basic-ssl` so you can test directly over Wi-Fi:

```bash
npm install
npm run dev -- --host
```

Open the printed `https://<your-local-ip>:5173` URL on your phone (accept the self-signed local development certificate once when prompted).

## Tests & Production Build

```bash
npm test
npm run build
```

## Deploy to Vercel (Free Permanent HTTPS URL)

1. Install the Vercel CLI (if not already installed):
   ```bash
   npm i -g vercel
   ```
2. Log in to your Vercel account:
   ```bash
   vercel login
   ```
3. Build and deploy from the project root:
   ```bash
   npm run build
   vercel --prod
   ```
   When prompted:
   - **Set up and deploy?** `Y`
   - **Framework Preset:** `Vite`
   - **Output Directory:** `dist`
4. Open the `https://*.vercel.app` URL on your phone:
   - **Android Chrome:** Tap **Install App** (or Chrome menu → **Install app**).
   - **iPhone Safari:** Tap **Share** → **Add to Home Screen**.
