# Carlsbad Baseball Calendar V22 — safe repair

- Fix saved opponent selection to populate the saved school/field address even when Home/Away is TBD. Home uses the configured team home field; Away/TBD uses saved opponent information. Manually selected venues remain available.
- Saved school list has explicit Edit and Delete actions, with confirmation. Deleting a school does not delete existing events.
- **Critical data-safety fix:** removed the historical automatic seed routine that could DELETE all calendar events if a special marker was absent. Existing database rows are not changed or re-seeded by this release.
- No new database, project, or environment variables are created by this ZIP. The existing `DATABASE_URL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, and `GOOGLE_PLACES_API_KEY` must remain configured in the **original Vercel project**.
- Deploy to the **same existing Vercel project connected to the current working database**, not by creating a new Vercel project from an upload. Verify environment variable names (do not expose values) before deployment. Keep a backup.
- This ZIP has not undergone a full production build in this environment.

## V23 March layout fix
The public month grid now uses shrinkable equal-width columns and clips overflowing cards, with two-line opponent names. Busy days retain all event buttons without widening columns. No database or API changes.

## V24: March calendar layout correction

V23 only changed text wrapping, leaving grid rows to expand based on busy dates. V24 uses a fixed 124px height for each desktop calendar week row, with 26px weekday headings. Day cells scroll internally when they have more events than can fit. This keeps every event accessible without stretching entire weeks or cutting off March 30. The same calendar CSS applies to public and Coach Admin views. No data or database changes.

Test March 2027 in Safari: the five calendar week rows should be equal height. Scroll within March 8, 16, 18, 24, 26, or 30 to see all events. Mobile retains its existing compact view.

## V25 — compact month height
Reduces the fixed 124px week rows to viewport-aware rows capped at 104px, with internal day scrolling. Keeps the final week of March 2027 in view on common desktop heights. Each event remains clickable by scrolling inside a busy date. No database changes.


## V26 - Home screen icon
Adds the approved purple and white calendar artwork as Apple touch icon, browser favicon and web app manifest icons. Existing header logo and database code are unchanged. Existing home screen shortcuts may need to be removed and re-added. No offline support is added.

## V27 — player availability and coach PINs

Players report practices and games they cannot attend at `/availability` with a personal PIN. Coaches review those reports in Coach Admin. Assistant coaches sign in with their own PIN. The head coach still signs in with the existing admin password (`ADMIN_PASSWORD`). That password is the only super-admin login and is the only way to add, reset, or remove coach PINs.

No new environment variables. Keep `DATABASE_URL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, and `GOOGLE_PLACES_API_KEY` as they are. Do not change `SESSION_SECRET` after PINs are issued: it signs login sessions and the PIN lookup keys. New tables (`players`, `coaches`, `absences`, `pin_attempts`) are created automatically in the existing database on the first request. PINs are stored hashed. Absence reports are not included in the public calendar or `GET /api/events`.

Coach and player sessions last 30 days, stay in an httpOnly cookie, and are restored when the page is reloaded.

## Player and coach sign-up

Players create their own 4–6 digit PIN at `/availability/signup` with the team sign-up code. The head coach sets that code on the Roster tab in Coach Admin. Assistant coaches can see it there and share it. The account works immediately.

Coaches request a PIN at `/admin/signup` with a separate coach sign-up code. Only the head coach can see or change that code, on the Coach PINs tab. New coach accounts stay pending until the head coach approves them there. PINs must be unique. A taken PIN returns "Choose a different PIN" and does not say who has it. The Roster tab marks players who share a name. No new environment variables. Sign-up codes are stored in `app_settings`, created automatically with the other tables.

Assistant coaches are limited to the level on their coach account. Varsity coaches manage Varsity only. JV and Frosh start combined: both coaches manage JV, Frosh, and shared JV/Frosh players, absences, and events. The head coach can turn **JV & Frosh combined** off on the Coach PINs tab. After that, a JV coach manages JV plus shared JV/Frosh, and a Frosh coach manages Frosh plus shared JV/Frosh. Shared JV/Frosh events and players stay editable by both. A coach whose level is JV/Frosh keeps JV, Frosh, and JV/Frosh in either mode. Everyone can still view the full calendar. Only the head coach can edit All Levels events, change a coach's level, or flip the combined switch. The server enforces this, not just the screen.

Sign-up adds any missing player or coach PIN columns on the existing database before saving a PIN. A PIN that is already used returns "That PIN is already used. Choose a different PIN." Failures are logged on the server.
