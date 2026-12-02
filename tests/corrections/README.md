# Match correction regression tests

Tests use a local PostgreSQL engine (PGlite), seeded fictional users and matches, and Playwright. They do not log into or modify the production database. Browser REST requests are intercepted and executed against the local database, including the real migration RPCs and RLS.

## Install

```sh
npm install --prefix tests/corrections
npx --prefix tests/corrections playwright install --with-deps chromium
```

## Database / permissions

```sh
node tests/corrections/database.cjs
```

Covers repeatable migration, atomic scores and rollback, scorer/team/type changes, cancellation, reasons, stale revisions, notifications, live/post-match corrections, finalisation, admin reopening, immutable audit trail, invalid inputs and unauthorised API calls.

## Browser

Build the app with **test-only** configuration (do not deploy this build):

```sh
REACT_APP_SUPABASE_URL=https://placeholder.supabase.co REACT_APP_SUPABASE_ANON_KEY=test-anon-key npm run build
node tests/corrections/server.cjs
```

In another terminal:

```sh
node tests/corrections/browser.cjs
```

The server defaults to port 8765. Set TEST_BASE_URL if using another static SPA server. Screenshots go to ignored `artifacts/`. Covers phone and desktop controls, scored-player edit, cancellation, post-full-time entry, finalisation, completed-match history, admin reopening, fan timeline and player goal tallies.

## Production setup

Run `supabase/migration-event-corrections.sql` in Supabase SQL Editor. It adds RPCs, audit storage, soft-cancellation and report columns, and replaces broad commissioner write access with assigned-match checks. New controls remain disabled with a setup notice until the database migration is present. Existing historical scores are preserved; corrections apply deltas, not a destructive recount. Older events only acquire audit entries when changed after installation.

If match notification helpers are already installed, corrections also send notifications. This migration does not install the broader match-start notification system; that remains in `migration-match-notifications.sql`. When setting up a fresh database, run the notifications migration before the corrections migration (the latter includes the full event-type constraint, including fouls).

The match-history selector is explicitly calendar year, not a new cross-year league-season data model.

## Grouped match notifications

```sh
node tests/corrections/notification-groups-browser.cjs
```

Uses intercepted REST and Phoenix WebSocket events with fictional data (no production writes). Tests one expandable group per fixture, independent unrelated notifications, read isolation, retained history beyond 200 alerts, live inserts updating the same group, phone/desktop layouts, and navigation to the live score/timeline. Uses the test build/server described above. Optional TEST_SUPABASE_URL and TEST_BASE_URL let the same test verify a deployed frontend while all backend traffic remains intercepted. Unit grouping tests live in `src/utils/notificationGroups.test.js` and run with the app's CRA test command.

## Dashboard password gate

```sh
node tests/corrections/dashboard-gate-browser.cjs
```

Intercepted-backend Playwright tests cover an actual assignment-notification click, wrong/correct PINs, preserving the exact match URL, no protected page mounting/data fetch while locked, role-internal navigation, leaving and returning via browser history, refresh, legacy links, page-cache restore handling, network failures, resets during verification, first-time password creation/save failures, all five role dashboards via direct links/notifications/header button, and PIN-free fan match viewing. Existing regression fixtures now include password setup and unlock steps.

The PIN gate is an application-navigation lock, using the existing dashboard password hash. It does not replace Supabase role/RLS authorisation. Verification grants live only in React memory for the current restricted-area visit; no unlock flags are persisted in browser storage.

## Grouped public navigation

```sh
node tests/corrections/grouped-navigation-browser.cjs
```

Tests the four-link fan navigation (Home, kuma-stand, Standings, News), Standings/Table/Matches/Teams grouping including team/match deep links, News-to-kuma-stand and kuma-stand-to-Messages icon-only floating shortcuts, green unread-message indicators, matching 48px shortcut styling and placement above the betting chip, parent back links, no floating controls over an open chat, 320px/375px layouts without horizontal overflow, and desktop/light-theme rendering. All backend requests use fictional fixtures/members/messages and are intercepted; no live data is changed. Mock responses expose Content-Range so badge counts exercise the real SDK counting path.

Contextual community icons remain on their original pages, hide after three seconds, and reveal again on tap/pointerdown, captured scrolling (including nested panels), keyboard activity, window focus, page restore, visible-tab changes and route changes. The matching betting chip also hides after three seconds, including on pages without a community shortcut. After five idle seconds, the four public navigation labels become icons; link targets, active states, unread badges, and tap-target sizes stay unchanged. The same activity restores labels and both floating shortcuts. Unit fake-timer tests cover exact timing and listener cleanup; the grouped-navigation browser test checks real CSS hiding, non-focusability while hidden, activity/route reset behaviour and betting-only pages and three-/five-second independent timers.

The supplied stadium photograph is scoped to `/social` (kuma-stand), with theme-aware contrast overlays. News, Messages, Standings and other routes retain their aquatic backgrounds. Browser assertions and phone/desktop screenshots cover this isolation in both themes.

The collapsed shortcut tray leaves a keyboard-operable right-edge toggle. It preserves the same three-second activity reveal, excludes Betting from the Betting page and floating shortcuts from open conversations, and adds a kuma-stand-only post-composer button above Messages and Betting.

## Advert management and launch screen

```sh
node tests/corrections/advert-launch-browser.cjs
```

Uses fictional admin/fan profiles, intercepted settings and storage requests, and local images. Covers legacy single-banner migration, multiple adverts, ordering, disabled items, upload validation, admin-only access, failed saves, launch rotation/Skip/timing, Home carousel controls, and fallback from settings/image failures. Screenshots are saved to ignored `artifacts/`.

## Social composer and shortcut tray

```sh
node tests/corrections/social-shortcut-composer-browser.cjs
node tests/corrections/social-post-actions-browser.cjs
```

Both use intercepted fictional data. They cover draft retention and post failures/success, tray timing and manual controls, applicable-route exclusions, populated post actions, and phone widths of 320px, 375px and 390px in both themes. Browser screenshots are saved to ignored `artifacts/`.

## Social post actions

```sh
node tests/corrections/social-post-actions-browser.cjs
```

Uses fictional posts and intercepts all backend traffic. Verifies populated liked and unliked post action layouts at 320px, 375px and 390px, two-digit counts, 44px tap targets, action-content spacing, no overflow, a single wider-screen row, and the existing like, react, comment and gift handlers.
