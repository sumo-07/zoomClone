# Zoom Clone — Project Rules

## Tech Stack & Architecture
- **Frontend (`frontend/`):** Next.js 15 (App Router, TypeScript) + `livekit-client` (SFU).
- **Backend (`backend/`):** Python FastAPI + SQLAlchemy + SQLite (`zoom.db`, auto-seeded) + `livekit-api` + single-worker Uvicorn (`--workers 1` in `Procfile` and `render.yaml`).
- **Real-Time Media & Controls:** Audio/video/screen-share run over **LiveKit Cloud SFU** (credentials in gitignored `backend/.env`), with native WebRTC fallback if LiveKit env vars are absent. Instant host controls (`force-mute`, `ask-unmute`, `removed`, `meeting-ended`) and presence run over `WS /ws/meetings/{code}?participant_id=<id>`.
- **No Login Required:** Default host user (`Alex Morgan`) is assumed logged in; guests join with a display name. Host privileges are verified via `host_token` / single-host DB check and `X-Participant-Id` header on `PATCH /api/meetings/{code}/controls` (never via URL query params).

## Strict Code & CSS Rules
- **ZERO inline CSS (`style={...}`) and ZERO `<style>` tags** in `frontend/src/`. Use only modular CSS (`src/styles/tokens.css`, `globals.css`, `utilities.css`, and component `*.module.css`).
- **Keep code modular, concise, and DRY** with short, human-readable comments; no duplicate logic or redundant API endpoints.
- **Scope exclusions:** No hand raise feature; chat is optional/deferred.
- **Digits-only `meeting_code` in DB:** Format with spaces (`XXX XXX XXXX`) in the UI only.

## Verification & Dev Server Safety
- **Do NOT run `next build` while `next dev` is running** (they share `.next/` and break dev chunks). Use `npx tsc --noEmit && npm run lint` in `frontend/` and `.venv/bin/pytest -v` in `backend/`.
- **Git workflow:** Work and commit only verified changes on `staging` with short humanized commit messages; never merge `staging` -> `main` without explicit user confirmation.
