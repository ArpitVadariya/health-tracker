# Health Tracker

Offline-first PWA for one Android phone (Moto G67 Power). Replaces a Google Sheets tracker.

## Rules
- Plain HTML, CSS, ES modules. No framework, build step, backend, login or external request. Chart.js (vendored) is the only library; fonts are local files in `fonts/`.
- Colours are CSS variables in `css/styles.css`, each with light and dark values. Choices live in `js/theme.js`.
- Only `js/db.js` touches IndexedDB. `js/logic.js`, `js/insights.js` and `js/backup.js` stay free of DOM and database code.
- Keep the daily fields and their meaning (`healthType` and `healthNote` were added later). Sleep Hours and Tea/Coffee Total are calculated, never stored.
- Sleep = previous day's bedtime to this day's wake-up.
- Database upgrades only add. Never silently delete or overwrite records.
- A change to the record shape needs: `DB_VERSION` / `SCHEMA_VERSION` as required, and support for older backups.
- **After changing any app file, bump `VERSION` in `sw.js`.** New files also go in its `ASSETS` list.
- Never commit backups or CSV exports.

## Commands
- Run: `python -m http.server 8080` then open http://localhost:8080
- Unit tests: `node --test`
- Database tests: with the server running, open http://localhost:8080/tests/db.html
- Build: none. The folder is published as it is.

## Publish (GitHub Pages)
Push `main` to a public repository, then Settings → Pages → Deploy from a branch → `main` / root.
