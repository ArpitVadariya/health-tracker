# Health Tracker

An offline-first personal health diary that installs on an Android phone like a normal app.
It replaces a Google Sheets tracker. All records stay on the phone.

**Open the app:** https://arpitvadariya.github.io/health-tracker/

## Features

| Area | What it does |
|---|---|
| Daily entry | Wake up, exercise, meals, three tea counts, water, bedtime, remarks, health problem and note |
| Water bottles | One tap per office or PG bottle, with a size for each |
| Monthly measurements | Weight, and optionally waist, chest, hips, blood pressure, blood sugar, notes |
| Home | Daily score, goal rings, streaks, weekly summary, today's timeline |
| History | Cards with date filters, or a sheet-style table by month |
| Reports | Weekly, monthly, quarterly and all-time charts, body trends, BMI, personal patterns |
| Backup | JSON backup and restore, CSV export, Google Sheets CSV import |
| Appearance | 4 colours, 4 fonts, light, dark or automatic |

## Install on Android

1. Open the app link in Chrome.
2. Tap **⋮ → Add to Home screen → Install**.
3. Open it once while online. After that it works without internet.

## Tech stack

| Part | Choice |
|---|---|
| Language | HTML, CSS, vanilla JavaScript (ES modules) |
| Database | IndexedDB, in the browser on the phone |
| Offline | Service Worker that caches every app file |
| Install | Web app manifest (PWA) |
| Charts | Chart.js 4.4.1, stored in `vendor/` |
| Fonts | Nunito, Inter, Poppins, stored in `fonts/` |
| Hosting | GitHub Pages (static files) |
| Tests | Node's built-in test runner, plus a browser page for the database |

No framework, build step, backend, login, cloud database, paid API or AI API.

## How it works

```
Screens (js/screens/)  →  db.js  →  IndexedDB
        │
        └─ logic.js, insights.js, backup.js  (calculations only, no database)
```

1. The first visit downloads the app, and `sw.js` saves it on the phone.
2. Later visits load from the phone, so no internet is needed.
3. Saving a form writes one record to IndexedDB.
4. Totals, sleep, score and patterns are calculated when shown, never stored.
5. An app update replaces the files only. Records are not touched.

## Database

Name: `health-tracker-db`, version 1.

| Store | Key | Contents |
|---|---|---|
| `daily` | `date` (YYYY-MM-DD) | `wakeUp`, `exercise`, `breakfast`, `morningTea`, `officeTea`, `lunch`, `afternoonTea`, `snacks`, `dinner`, `waterLitres`, `bedtime`, `remarks`, `healthType`, `healthNote`, `updatedAt` |
| `monthly` | `month` (YYYY-MM) | `measuredOn`, `weightKg`, `waistCm`, `chestCm`, `hipsCm`, `bloodPressure`, `bloodSugar`, `notes`, `updatedAt` |
| `meta` | `key` | Last backup date, goals and height |

The date is the key, so there can be only one record per day. Colour, font, mode and bottle sizes are kept in `localStorage`.

## Calculations

- **Sleep hours:** previous day's bedtime to this day's wake-up, across midnight.
- **Tea/Coffee total:** morning + office + afternoon.
- **Daily score (0–100):** sleep 30, water 30, exercise 25, tea/coffee 15. Each cup over the limit takes 5.
  Default goals are 8 hours, 3 litres and 2 cups. The score is for motivation, not a medical measure.
- **Patterns:** need at least 3 days on each side of a comparison. A pattern is not proof of a cause.

## Backup and restore

- A JSON backup is saved to Downloads automatically, once a day, on the first **Save** of a daily entry.
- **JSON** holds all daily and monthly records. Goals, height and appearance are not included.
- The whole file is checked before anything is written. A bad file changes nothing.
- **Merge** adds missing records and keeps the phone's version unless you choose the backup's.
- **Replace** saves a safety copy first, then asks for confirmation.
- **CSV** export is for Excel or Sheets. A sheet with `Date` and `Wake Up` columns can also be imported; it only merges.

Clearing Chrome's site data erases the records, so keep a recent JSON backup somewhere else.

## Privacy

This repository holds code only. Health records are never uploaded. Backup and CSV files must not be committed.

## Project layout

```
index.html            all screens
manifest.webmanifest  app name and icons
sw.js                 offline cache
css/  js/  fonts/  icons/  vendor/
tests/                unit tests and database tests
CLAUDE.md             rules for working on the code
```

## Run and test on a PC

```
python -m http.server 8080
node --test
```

Open http://localhost:8080, and http://localhost:8080/tests/db.html for the database tests. There is no build step.

## Publishing an update

1. Change the files.
2. Increase `VERSION` in `sw.js`, and add any new file to its `ASSETS` list.
3. Run `node --test`, then commit and push to `main`.
4. On the phone, open the app while online and tap **Update**.
