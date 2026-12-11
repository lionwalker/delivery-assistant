# Delivery Assistant

**v2.0.0 — Mobile-first workflow redesign**

A mobile-first workflow automation application for night-time newspaper delivery. It replaces repetitive route planning, paper-count aggregation and payroll reporting tasks with a Google Apps Script web app backed by Google Sheets. Built for a real personal delivery workflow, with iterative improvements informed by day-to-day use.

## Problem and approach

Night delivery work requires preparation for the next delivery date, changing route assignments, exact paper counts and twice-monthly earnings reports. The application separates planned assignments from completed work, validates quantities and preserves historical route prices. WhatsApp reports are prepared automatically but sent manually.

## Features in this release

- Dark, mobile-first dashboard with inline paper counts and zero quantities hidden.
- Weekly planner supports nonconsecutive days and full assignment replacement.
- Automatic paper retrieval after active assignment changes and on eligible dashboard loads.
- One-action finalization for all assigned routes, with a partial-delivery fallback.
- Optional Pushover iPhone notifications alongside email; no separate stock confirmation.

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

## Data integrity and safety

- Preserve legacy prices in column B; use column C for current app prices. Completed records retain their applied price.
- Billing periods are 1–15 and 16–end of month; only completed work is counted.
- Missing/unpublished data is not assumed to be zero; verify paper quantities at pickup.
- Keep credentials, raw provider responses, personal data and actual financial records outside source control. Use only approved read-only access.

## Limitations

Known issue: the original publication mapping uses VIKO; corrected in v2.2.0. WhatsApp sending requires user confirmation; no native offline support or finalized-shift correction UI. Local tests do not establish end-to-end live reliability. Historical releases are retained for review; use the latest corrected version for new testing.

## Development notes

This project was developed with AI-assisted implementation and iterative requirements refinement. The release snapshots were prepared retrospectively for portfolio presentation; see [CHANGELOG.md](CHANGELOG.md).
