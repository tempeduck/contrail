# Active Handoff

## 2026-08-03 public 1.11.0 release

- Synchronized the current application through the two-phase sanitized mirror
  workflow and added deterministic public Contrail branding.
- Added the Wall, history analytics, receiver-health, route-quality, and route
  confidence implementation and their complete test coverage.
- Updated the runtime image with SSH clients required by remote feeder detection.
- Added a manual multi-architecture Docker publication workflow that publishes
  an immutable version before separately promoting that validated image to
  `latest`.
- Validation: independent leak scan clean; 118 tests pass; Compose and server
  syntax pass; exact public Docker image builds and starts as a non-root user;
  fresh-data root, update, and stats endpoints return HTTP 200; image filesystem
  leak scan clean.
- Release source and Docker publication are pending at the time of this entry.

## Current state

- Handoff tracking and native Codex guidance were added on 2026-07-17.

## Validation performed

- Documentation-only migration; no application code, database, or service was
  changed.

## Open work / next steps

- Record the next substantive development or deployment activity here.

## Risks and operational notes

- Keep ADS-B station location, credentials, SSH details, encryption keys, and
  admin tokens in local configuration only.
