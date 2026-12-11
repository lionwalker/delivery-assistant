# Delivery Assistant

**v2.2.0 — Cached data and performance improvements**

A mobile-first workflow automation application for night-time newspaper delivery. It replaces repetitive route planning, paper-count aggregation and payroll reporting tasks with a Google Apps Script web app backed by Google Sheets. Built for a real personal delivery workflow, with iterative improvements informed by day-to-day use.

## Problem and approach

Night delivery work requires preparation for the next delivery date, changing route assignments, exact paper counts and twice-monthly earnings reports. The application separates planned assignments from completed work, validates quantities and preserves historical route prices. WhatsApp reports are prepared automatically but sent manually.

## Features in this release

- Dashboard and paper pages display saved counts without automatically contacting the provider on navigation.
- Manual refresh, active assignment changes and scheduled polling still retrieve live counts.
- Corrects publication code `VIKO` to `VKO`; legacy cached counts require fresh retrieval.
- Reuses loaded views and billing data for up to 60 seconds; includes weekly schedule in the view response.
- Memoizes sheet rows within a server execution and separates read-only operations from write locks.
- Retains 13:00 rollover, weekly planning, price snapshots and optional push notifications.

## Architecture

```mermaid
flowchart TD
    A[iPhone / Safari web app] --> B[Apps Script backend]
    B --> C[(Google Sheets)]
    B --> D[Authorized delivery summary provider]
    E[Time-driven trigger] --> B
    B --> F[Optional notifications]
    A --> G[Prefilled WhatsApp message]
```

**Stack:** JavaScript, HTML, CSS, Google Apps Script, Google Sheets, REST-style HTTP requests, Node.js built-in test utilities. The app runs in Apps Script; Node.js is used only for local tests.

## Repository layout

| File | Purpose |
| --- | --- |
| `Code.gs` | Backend, provider integration, scheduling, billing and validation |
| `Index.html` | Mobile web interface |
| `test-local.js` | Local parser and business-logic regression tests |
| `CHANGELOG.md` | Release history |

## Run the local tests

Install Node.js 18 or newer, then run:

```bash
node test-local.js
```

Tests use anonymized, generated HTML and mocked data, without contacting Google or the delivery provider. No credentials are needed.

## Private deployment (authorized users only)

1. Create a private test spreadsheet with a `Prices` tab (A: Route ID, B: Price) and a `Form responses 1` tab (A: Timestamp, B: Date, C: Routes). Use synthetic seven-digit route IDs and test prices. If migrating an existing workbook, make a private copy first.
2. Create a standalone Google Apps Script project. Set timezone to `Europe/Helsinki`. Paste `Code.gs` into the script and create an HTML file named `Index` with `Index.html` contents.
3. Set private Script Properties as shown below. Never commit actual values.
4. Run `initializeApp` to create the app tabs and initialize column C (`App Price`). Review permissions.
5. Deploy as a web app, execute as yourself, access **Only myself**. Open the private URL in Safari and optionally add it to the iPhone Home Screen.
6. Test with sample records. For authorized provider access only, enable automation with `installAutomation`; use `removeAutomation` to stop it.

| Property | Purpose |
| --- | --- |
| `SPREADSHEET_ID` | Private test spreadsheet ID |
| `ORIGINAL_SPREADSHEET_ID` | Protected original workbook ID, if migrating (do not share) |
| `APP_CUTOVER_DATE` | First delivery date recorded by this app, YYYY-MM-DD |
| `FALCON_BASE_URL` | Approved HTTPS provider origin, no path |
| `FALCON_DEPOT` | Authorized depot identifier |
| `FALCON_USERNAME`, `FALCON_PASSWORD` | Private authorized credentials |
| `FALCON_AUTOMATION_APPROVED` | `YES` only with employer authorization |
| `SUPERVISOR_PHONE` | Optional verified international number |
| `NOTIFY_EMAIL` | Optional personal notification email |
| `PUSHOVER_USER`, `PUSHOVER_TOKEN` | Optional private push credentials |

The public portfolio copy deliberately removes the real provider hostname, spreadsheet ID, default depot and operational route identifiers. Configure those privately if authorized. It is not a public demo or a provider API product. Keep `ALLOW_LIVE_SHEET` unset during testing. The provider adapter assumes the original HTML/login contract and is not guaranteed to work with other providers.

## Application Screenshots

### Dashboard and Route Scheduling

<p align="center">
  <img src="screenshots/dashboard.jpg" width="280" alt="Dashboard">
  <img src="screenshots/weekly-schedule.jpg" width="280" alt="Weekly Schedule">
</p>

### Paper Collection and Billing

<p align="center">
  <img src="screenshots/paper-counts.jpg" width="280" alt="Paper Counts">
  <img src="screenshots/billing.jpg" width="280" alt="Billing">
</p>

### Settings and Notifications

<p align="center">
  <img src="screenshots/settings.jpg" width="280" alt="Settings">
  <img src="screenshots/notification.jpg" width="280" alt="Notification">
</p>

## Data integrity and safety

- Preserve legacy prices in column B; use column C for current app prices. Completed records retain their applied price.
- Billing periods are 1–15 and 16–end of month; only completed work is counted.
- Missing/unpublished data is not assumed to be zero; verify paper quantities at pickup.
- Keep credentials, raw provider responses, personal data and actual financial records outside source control. Use only approved read-only access.

## Limitations

Performance changes are not a measured latency benchmark. Refresh once after upgrading to replace cached VIKO records. WhatsApp sending requires user confirmation; no native offline support or finalized-shift correction UI. Local tests do not establish end-to-end live reliability. Historical releases are retained for review; use the latest corrected version for new testing.

## Development notes

This project was developed with AI-assisted implementation and iterative requirements refinement. The release snapshots were prepared retrospectively for portfolio presentation; see [CHANGELOG.md](CHANGELOG.md).
