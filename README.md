# Dispatch Routes – TEST COPY

A practice copy of the routes app that runs on made-up data kept in your browser.
Nothing done here reaches the real app or its Firebase database.

- Crew app: index.html · Office: admin.html
- Tap **Sign-ins** on the orange bar for the test logins.
- **Load my real backup** loads a backup file from the real app (Import & backup → Save backup file), so you can practise on your real sites and routes.
- **Reset test data** puts the sample data back.

## Moving a change to the real app
Copy the changed files to the real dispatch-routes repo, EXCEPT these test-only files:
backend.js, test-mode.js, backend-mock.js (harmless), index.html, admin.html, manifest.webmanifest, admin.webmanifest, sw.js, README.md.

## Dispatch features added Nov 29 (check the Firebase rules before moving to the real app)
- Snow events now also save: `callMs`, `callBy`, `assign`, `mods` (sites added/skipped/moved for that event), `notes`, `machines`, `snowCm`, `trig` (trigger per route).
- New collection `calls` (client call log): office admins read/write; crews don't need it.
- New collection `sitemaps` (one picture per site; crews and office read, office writes). Sites get `mapAt`.
- New file logo.png (built-in logo for field tickets) and new doc `settings/company` (company details, optional replacement logo): office admins read/write.
- Sites can have `monthMax` = { plow, sidewalk, sanding } (services included per month, by type). Quick job routes can have `svc`.
- Admins (not just Jody) must be allowed to update those event fields while an event is running.
