# Health Tracker: project plan

## Goal
Replace a Google Sheets health tracker with an installable, offline-first Android app (PWA).
Records stay on the phone: no backend, login or cloud.

## Original approved plan

**Architecture**
- Plain HTML, CSS and JavaScript (ES modules), with no framework or build step.
- Five screens: Home, Entry, History, Reports, Backup.
- Only `js/db.js` touches IndexedDB. Calculations and backup logic are separate and testable.
- Chart.js is stored in the project so charts work offline.

**Stages**

| No. | Stage | Status |
|---|---|---|
| 1 | Base: layout, navigation, manifest, icons, offline cache | Done |
| 2 | Data layer, calculations and tests | Done |
| 3 | Daily entry and dashboard | Done |
| 4 | History | Done |
| 5 | Backup, restore and CSV export | Done |
| 6 | Reports with charts | Done |
| 7 | Publish to GitHub Pages and install on the phone | Done; airplane mode test to be confirmed |

**Rules kept**
- One record per date.
- Sleep hours and tea/coffee total are calculated, not stored.
- A backup is checked completely before anything is imported.
- Records are never silently deleted, and app updates keep them.

## Added after the first version
- Themes: 4 colours, 4 fonts, light, dark and automatic; icons and animations
- Sheet-style history table; quarterly and all-time reports
- Office tea, health problem and health note
- Office and PG water bottle buttons
- AM/PM times
- Daily score, goal rings, streaks, weekly summary, body trends, personal patterns
- Google Sheets CSV import

## Ideas for later (not built)
- Quick add buttons for water and tea on Home
- Meal suggestions from earlier entries
- Weekly backup reminder
- Share a backup straight to Google Drive
- Screen time and steps fields
- Health problem report
- Optional AI analysis, only when asked, with the user's own API key
