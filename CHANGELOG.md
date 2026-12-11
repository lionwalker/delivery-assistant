# Changelog

Release snapshots imported retrospectively; not original commit timestamps.

## v2.1.0 — Overnight delivery date handling

- Dashboard defaults to tomorrow at 13:00 Europe/Helsinki time, including on resume.
- Separate 18:00 cutoff for finalizing tomorrow's delivery.
- Date selection for reviewing previous shifts, plus rollover checks while open.
- Handles midnight, year-end, leap years and Finnish summer/winter time.
- Retains V2 scheduling, notifications and one-action completion.

## v2.0.0 — Mobile-first workflow redesign

- Dark, mobile-first dashboard with inline paper counts and zero quantities hidden.
- Weekly planner supports nonconsecutive days and full assignment replacement.
- Automatic paper retrieval after active assignment changes and on eligible dashboard loads.
- One-action finalization for all assigned routes, with a partial-delivery fallback.
- Optional Pushover iPhone notifications alongside email; no separate stock confirmation.

## v1.0.0 — Initial automation platform

- Date-range route planning with per-day assignment replacement.
- Authenticated, read-only newspaper summary retrieval; validates route, date and table totals.
- Combined paper quantities, physical inventory reconciliation and individual route completion.
- Fixed applied prices at finalization; separate legacy and app price columns.
- Half-month billing and prefilled WhatsApp messages; optional email alerts.
