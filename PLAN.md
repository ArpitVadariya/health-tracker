# Health Tracker: complete project plan

**Status: complete.** Published, installed on the phone and working in airplane mode.
App: https://arpitvadariya.github.io/health-tracker/

See [README.md](README.md) for the tech stack, database, calculations and backup rules.

## 1. Goal

Replace a Google Sheets health tracker with an installable, offline-first Android app (PWA)
for a Motorola Moto G67 Power. Records stay on the phone: no backend, login, cloud database,
paid API or AI API.

## 2. Requirements

**Daily fields:** date, wake up, exercise, breakfast, morning tea, lunch, afternoon tea, snacks,
dinner, water intake, bedtime, sleep hours (calculated), tea/coffee total (calculated), remarks.

**Monthly:** weight and other measurements, once at the start of each month.

**Screens:** Home, Daily Entry, History, Reports, Backup & Restore.

**Rules**
- Add, edit and delete records; only one record per date.
- JSON backup and restore, with Merge or Replace.
- CSV export, monthly and complete.
- Check a file completely before importing it.
- Never silently delete records, and keep them through app updates.
- Show the last backup date and a reminder.

## 3. Architecture

- Plain HTML, CSS and JavaScript (ES modules), with no framework or build step.
- One page with a bottom navigation bar.
- Only `js/db.js` touches IndexedDB. Calculations and backup logic are separate and testable.
- Chart.js and the fonts are stored in the project, so everything works offline.
- A service worker saves the app on the phone. An update replaces files only, never records.

## 4. Stages

| No. | Stage | Status |
|---|---|---|
| 1 | Base: layout, navigation, manifest, icons, offline cache | Done |
| 2 | Data layer, calculations and tests | Done |
| 3 | Daily entry and dashboard | Done |
| 4 | History | Done |
| 5 | Backup, restore and CSV export | Done |
| 6 | Reports with charts | Done |
| 7 | Publish to GitHub Pages and install on the phone | Done |

## 5. Added after the first version

| Addition | Status |
|---|---|
| Themes: 4 colours, 4 fonts, light, dark and automatic; icons and animations | Done |
| Sheet-style history table; quarterly and all-time reports | Done |
| Office tea, health problem and health note | Done |
| Office and PG water bottle buttons | Done |
| AM/PM times | Done |
| Daily score, goal rings, streaks, weekly summary, body trends, personal patterns | Done |
| Google Sheets CSV import | Done |
| Automatic JSON backup to Downloads, once a day on the first Save | Done |

## 6. Checks

- Unit tests (`node --test`) for calculations, backup validation, CSV and insights.
- Database tests in the browser (`tests/db.html`).
- On the phone: installed, airplane mode, CSV import and automatic backup confirmed.

## 7. Routine

- **Daily:** fill in Entry and tap Save.
- **Weekly:** upload the newest JSON backup to Google Drive.
- **Monthly:** add weight and measurements.

## 8. Ideas for later (not built)

- Quick add buttons for water and tea on Home
- Meal suggestions from earlier entries
- Automatic upload of backups to Google Drive
- Android APK
- Screen time and steps fields
- Health problem report
- Optional AI analysis, only when asked, with the user's own API key
