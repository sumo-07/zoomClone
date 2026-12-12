# Zoom Clone — Video Conferencing Platform

A fullstack Zoom Web App clone featuring real peer-to-peer WebRTC video/audio calls, screen sharing, meeting scheduling, instant meetings, pre-join device preview, and host controls.

## Tech Stack

- **Frontend:** Next.js 15 (App Router, TypeScript, CSS Modules — zero inline styles)
- **Backend:** Python 3, FastAPI, Uvicorn (single worker), SQLAlchemy, WebSockets
- **Database:** SQLite (`zoom.db`, auto-created and seeded on startup)
- **Real-Time Media:** WebRTC Mesh (`RTCPeerConnection`) with FastAPI WebSocket signaling

## Features

- **Zoom-Style Dashboard:** Top navigation bar, live clock & date widget, **New Meeting**, **Join Meeting**, **Schedule Meeting**, **Upcoming Meetings**, and **Recent Meetings**.
- **Pre-Join Screen:** Live camera preview, display name input, and mic/camera toggles before entering any instant, scheduled, or invite-link meeting.
- **Real WebRTC Calls:** Browser-to-browser audio/video mesh with screen sharing (`getDisplayMedia` + `replaceTrack`), muted/camera-off indicators, and automatic WebSocket reconnection.
- **Host Controls:** Mute specific participant (or Mute All), Ask to Unmute, Remove participant, and End Meeting for all, backed by `X-Participant-Id` host verification.
- **Lifecycle & Auto-End:** Scheduled meetings can be joined early (host starting sets status to `live`), leaving sets `left_at`, and empty rooms auto-end after a 45-second grace period.

## Database Schema

- `users`: Default host user (`Alex Morgan`) seeded automatically.
- `meetings`: Digits-only `meeting_code` (formatted as `XXX XXX XXXX` in the UI), `title`, `description`, `host_id`, `status` (`scheduled` | `live` | `ended`), `is_instant`, nullable `scheduled_at` (indexed) and `duration_minutes`, `created_at`, `ended_at`.
- `participants`: Indexed `meeting_id`, `user_id` (nullable for guests), `display_name`, `role` (`host` | `participant`), `is_muted`, `is_video_on`, `is_removed`, `joined_at`, `left_at`.

## Local Setup

### 1. Backend (FastAPI + SQLite)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000 --workers 1
```

- API runs at `http://localhost:8000` (health check: `GET /api/health`).
- Run backend tests:
  ```bash
  .venv/bin/pytest -v
  ```

### 2. Frontend (Next.js)

```bash
cd frontend
npm install
cp .env.local.example .env.local   # defaults to NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev
```

- App runs at `http://localhost:3000`.

## Deployment (Free Tier)

- **Frontend (Vercel Free):** Root directory `frontend`, set `NEXT_PUBLIC_API_URL` to your Render backend URL.
- **Backend (Render Free Web Service):** Root directory `backend`, uses `render.yaml` / `Procfile` (`uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`), set `CORS_ORIGINS` to your Vercel URL.

## Assumptions & Notes

- **No Login Required:** Assumes a default logged-in host user (`Alex Morgan`) on the dashboard; guests enter a display name when joining.
- **WebRTC Mesh Limit:** Uses peer-to-peer mesh networking, which is best suited for **2–6 participants** per room.
- **STUN / TURN:** Uses Google's public STUN server (`stun:stun.l.google.com:19302`) by default. Optional TURN credentials can be configured via `NEXT_PUBLIC_TURN_URL`, `NEXT_PUBLIC_TURN_USERNAME`, and `NEXT_PUBLIC_TURN_CREDENTIAL` for restrictive NAT/firewall networks.
- **Render Free Tier Cold Start:** Render's free web service sleeps after inactivity, so the first request after idle can take **30–60 seconds** to wake up.
