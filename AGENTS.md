# Agent Guidance

## Read first

Read `README.md` and this file before work. The shared private Codex guidance
in `~/.codex/AGENTS.md` supplies cross-project safety rules. Read
`handoff/ACTIVE.md` for current state, then inspect `git status` and recent
history before changing files.

## Project workflow

- This is a Node.js/Express and SQLite ADS-B flight-tracking dashboard; it has
  no build step.
- Use Node.js 18 or newer. Install dependencies with `npm install` when needed.
- Local development uses `npm run dev`; the normal server command is
  `npm start`.
- Configuration belongs in the local `.env`, created from `.env.example`.
  Never commit ADS-B, SSH, encryption-key, location, or admin-token values.
- Validate a focused change by exercising the affected route or UI. Use the
  shared screenshot tool for visual changes when practical.

## Handoff

At the end of meaningful work, update `handoff/ACTIVE.md` with current state,
validation performed, open work, and operational risks.
