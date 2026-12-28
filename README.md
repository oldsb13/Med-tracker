# Pouch — Daily Pill & Supplement Tracker (PWA)

A tactile, offline-first Progressive Web App inspired by realistic blister/sachet pill packs.

## Features

- **Interactive 3D Pill Pouch** — Realistic heat-sealed translucent cellophane pouch containing physics-driven pills that stack, tumble, collide, drag, fling, and respond to phone tilt (`DeviceOrientationEvent`).
- **Pull or Tap to Take** — Pull a pill down through the bottom funnel or open its detail card and tap **Take now** to animate it out into the multi-colored segmented progress ring with a subtle tactile sound and `+1` flash.
- **Nutrient Breakdown Blister Tubes** — Tap any pill to open its detail card, where colorful micro-beads cascade into 3 vertical translucent sachet tubes proportional to each ingredient's daily value percentage.
- **Frosted-Glass Snooze & Skip Menu** — Tap the clock button to skip today's dose or push it forward by 30 minutes, 1 hour, or 4 hours.
- **Instant Undo** — After taking, skipping, or snoozing a dose, the right control temporarily turns into Undo (`↩`) so you can drop the pill right back into the pouch.
- **Weekly Segmented Ring Strip & Checklist** — Tap the progress ring to inspect your week (`M`–`S`), view taken timestamps, check off doses manually, and switch between days.
- **Custom Supplements** — Add, edit, or delete your own medications/supplements with custom shapes, colors, schedules, and 3 nutrient breakdown bars.
- **Offline-First PWA** — Includes `manifest.webmanifest`, app icons, and a service worker (`sw.js`) for offline caching and Home Screen installation. All data stays locally on your device in `localStorage`.

## Run Locally

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser (or deploy the static folder directly to GitHub Pages, Netlify, Cloudflare Pages, or Vercel — no build step required).