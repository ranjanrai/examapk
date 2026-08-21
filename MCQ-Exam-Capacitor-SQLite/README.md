# MCQ Examination System — Capacitor + SQLite

This project packages the supplied `index.html` examination system as a Capacitor Android app and changes the local persistence architecture from JSON auto-restore/localStorage-only to **SQLite-first persistence**.

## What changed

- `index.html` remains the main application UI and JavaScript logic.
- `MCQ_System_Full_Backup.json` is **not automatically fetched at startup**.
- The Android app creates a native SQLite database named `mcq_exam`.
- Existing localStorage data is migrated into SQLite on first launch when present.
- SQLite data is copied back to the local cache during startup so the existing synchronous application code remains compatible.
- Writes/removals through `localStorage` are mirrored into SQLite.
- Separate SQLite tables are created for questions, users, results, attempts, settings, plus an `app_kv` compatibility table.
- JSON import/export can still be retained as an explicit backup/restore mechanism; it is no longer the primary runtime database.

## Build

Requirements:

- Node.js LTS
- Android Studio
- Android SDK
- JDK 17

Run:

```bash
npm install
npm run sync
npx cap open android
```

Then in Android Studio:

**Build → Generate App Bundles or APKs → Generate APKs**

## Database model

SQLite database: `mcq_exam`

- `questions(id, data, updated_at)`
- `users(id, data, updated_at)`
- `results(id, data, updated_at)`
- `attempts(username, data, updated_at)`
- `settings(id, data, updated_at)`
- `app_kv(key, value, updated_at)`

The `data` fields preserve the application's existing object structures so the current UI does not have to be rewritten all at once.

## Important

The application still has explicit JSON backup/import/export features because they are useful for moving data between installations. Those files are backup artifacts, not the primary runtime store.

The existing Firestore code in the supplied application is also retained. If centralized multi-device exam administration is desired, the next step is to use an API/server database (for example MySQL) and synchronize the local SQLite database with that server.
