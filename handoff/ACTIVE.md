# Active Handoff

## 2026-08-03 Docker documentation/runtime patch 1.11.1

- Added a Docker-first README quick start and corrected the full Docker/update
  documentation for multi-architecture images, immutable tags, host UID/GID,
  Compose secret quoting, SSH-key mounts, Docker-socket group access, and health
  checks.
- The runtime now defaults to the non-root `node` user and includes the Docker
  CLI as well as the existing SSH clients, so both documented local and remote
  feeder-detection modes work from the published image.
- Added focused container-contract regression tests. All 120 tests pass in both
  source trees. The exact sanitized image builds, starts as UID/GID 1000, writes
  bind-mounted data with host ownership, reaches the host Docker daemon through
  an explicitly supplied socket group, exposes the expected health/API response,
  includes both SSH authentication clients, and passes the image leak scan.
- Released sanitized source commit `cc7d805` as `v1.11.1`.
- Published `tempeduck/radar-dash:1.11.1` for linux/amd64 and linux/arm64 at
  index digest
  `sha256:76eca33cd4dd0ecd38ee532d4446ec1a200650df3381ba4a261b3557d7dfdc03`,
  with provenance and SBOM attestations. The separately promoted `latest` tag
  resolves to the identical index and platform digests.
- Pulled the immutable public tag and repeated the documented default-user,
  bind-mount, Docker-socket, client availability, HTTP, branding, and image leak
  checks successfully.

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
- Released source commit `4c8eb7d` as `v1.11.0`. The GitHub release is public.
- Published `tempeduck/radar-dash:1.11.0` for linux/amd64 and linux/arm64 with
  provenance and SBOM attestations. The validated index digest is
  `sha256:d7ee4f9803a382d32c12ca2838cbcd9d38542a4f8eca97d38429237c152ae18b`.
  The separately promoted `latest` tag resolves to the same index and platform
  digests.
- Pulled the immutable public tag and repeated the clean-room HTTP, version,
  branding, non-root, persistence, and image-filesystem leak checks successfully.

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
