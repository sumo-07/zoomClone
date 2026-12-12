# Zoom Clone — Video Conferencing Platform

A fullstack Zoom Web App clone featuring real peer-to-peer WebRTC video/audio calls, screen sharing, meeting scheduling, instant meetings, pre-join device preview, and host controls.

## Tech Stack

- **Frontend:** Next.js 15 (App Router, TypeScript, CSS Modules — zero inline styles)
- **Backend:** Python 3, FastAPI, Uvicorn (single worker), SQLAlchemy, WebSockets
- **Database:** SQLite (`zoom.db`, auto-created and seeded on startup)
- **Real-Time Media:** WebRTC Mesh (`RTCPeerConnection`) with FastAPI WebSocket signaling
- **Authentication:** Email/password accounts with seven-day HS256 JWTs in HTTP-only cookies, plus shared default-user mode.

## Features

- **Zoom-Style Dashboard:** Top navigation bar, live clock & date widget, **New Meeting**, **Join Meeting**, **Schedule Meeting**, **Upcoming Meetings**, and **Recent Meetings**.
- **Pre-Join Screen:** Live camera preview, display name input, and mic/camera toggles before entering any instant, scheduled, or invite-link meeting.
- **Real WebRTC Calls:** Browser-to-browser audio/video mesh with screen sharing (`getDisplayMedia` + `replaceTrack`), muted/camera-off indicators, and automatic WebSocket reconnection.
- **Host Controls:** Toggle a participant's microphone or camera, Mute All, Remove participants, and End Meeting for all, backed by `X-Participant-Id` host verification.
- **Meeting Chat:** Live group and private messages, paginated history, a dashboard conversation view, safe inline formatting, and host chat permissions.
- **Meeting Reactions:** Temporary animated emoji reactions sent over the meeting WebSocket; reactions are not stored.
- **Meeting Settings:** Per-meeting waiting room, meeting lock, and attendee permissions for unmuting, starting video, chatting, and renaming. Settings are persisted and enforced by the backend.
- **Media Device Selection:** Switch the active microphone or camera from the meeting controls.
- **Lifecycle & Auto-End:** Scheduled meetings can be joined early (host starting sets status to `live`), leaving sets `left_at`, and empty rooms auto-end after a 45-second grace period.
- **Data isolation:** Alex Morgan's default identity shares the seeded meetings. Account users see meetings they own; guests joining by invite do not gain dashboard access.
- **Authentication:** PBKDF2 password hashing, normalized unique emails, account sessions, and default-user continuation.

## Database Schema

- `users`: Shared default host (`Alex Morgan`) seeded automatically and account users; `password_hash` is nullable for the default account.
- `meetings`: Digits-only `meeting_code` (formatted as `XXX XXX XXXX` in the UI), `title`, `description`, `host_id`, `status` (`scheduled` | `live` | `ended`), `is_instant`, nullable `scheduled_at` (indexed) and `duration_minutes`, `created_at`, `ended_at`.
- `participants`: Indexed `meeting_id`, `user_id` (nullable for guests), `display_name`, `role` (`host` | `participant`), `is_muted`, `is_video_on`, `is_removed`, `joined_at`, `left_at`.
- `chat_messages`: Meeting-scoped group/private messages with a sender-name snapshot, optional participant recipient, and UTC creation time. Reactions are ephemeral and are not stored.
- `chat_attachments`: Reserved metadata model; file upload and download are not enabled.

```mermaid
erDiagram
    users ||--o{ meetings : owns
    meetings ||--o{ participants : contains
    meetings ||--o{ participant_reports : receives
    meetings ||--o{ chat_messages : contains
    participants o|--o{ chat_messages : sends
    participants o|--o{ chat_messages : receives
    chat_messages ||--o{ chat_attachments : includes
    users {
        string id PK
        string name
        string email UK
        string password_hash "nullable for shared default user"
        string avatar_color
        datetime created_at
    }
    meetings {
        string id PK
        string meeting_code UK
        string host_id FK
        string title
        string status
        datetime scheduled_at
    }
    participants {
        string id PK
        string meeting_id FK
        string user_id FK "nullable for guests"
        string display_name
        string role
    }
    chat_messages {
        string id PK
        string meeting_id FK
        string sender_participant_id FK "nullable for system messages"
        string recipient_participant_id FK "nullable for group messages"
        string sender_name "snapshot"
        text body
        datetime created_at
    }
    chat_attachments {
        string id PK
        string message_id FK
        string filename
        string content_type
        integer size_bytes
        string storage_path
    }
    participant_reports {
        string id PK
        string meeting_id FK
        string reporter_id FK
        string target_id FK
    }
```

## Local Setup

### 1. Backend (FastAPI + SQLite)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export AUTH_SECRET="$(python -c 'import secrets; print(secrets.token_urlsafe(48))')"
uvicorn app.main:app --reload --port 8000 --workers 1
```

- API runs at `http://localhost:8000` (health check: `GET /api/health`).
- Run backend tests:
  ```bash
  .venv/bin/pytest -v
  ```
- Reset & re-seed `zoom.db` anytime with `./reseed` from the repo root (or `./reseed --save` to snapshot the current default user and meetings into `backend/app/default_seed.json`).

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
- **Backend (Render Free Web Service):** Root directory `backend`, uses `render.yaml` / `Procfile` (`uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`). Set a private `AUTH_SECRET` (at least 32 characters) and `CORS_ORIGINS` to the explicit Vercel origin(s). Production startup fails if the secret is missing/short or the development fallback is used.
- The browser calls `/api` on the Vercel origin; Next.js rewrites proxy API requests to Render. The account JWT cookie is HTTP-only, secure in production, and SameSite=Lax. Each meeting join also receives a seven-day signed participant credential held in page memory; the browser sends it as a WebSocket subprotocol and as `X-Participant-Token` for participant-scoped controls, waiting-room access, chat history, reports, and leaving. The backend checks that it is bound to both the participant and meeting, alongside the existing participant-ID and host checks.

## Assumptions & Notes

- **Default and account sessions:** Without a cookie, API calls continue as the shared Alex Morgan default user for compatibility. The landing page can issue a signed default-user cookie. Email/password account data is separated by meeting owner. Guests can join with a code or invite link and are not assigned dashboard ownership.
- **Signup rules:** Names are trimmed/collapsed and allow 2–50 letters, spaces, hyphens, and apostrophes. Emails are trimmed/lowercased and unique. Passwords must be 8–64 characters and include a lowercase letter, uppercase letter, number, and special character. They cannot have leading/trailing spaces, contain the email local part, or match the built-in common-password blocklist. The signup form shows these rules live and accepts the password only when all checks are green. Confirmation must match. Login is rate limited to five failures per email/IP per 15 minutes.
- **JWT lifetime:** Tokens last seven days. Logout clears the browser cookie; stateless JWTs are not revoked and remain valid until expiration if copied.
- **Render Free / SQLite limitation:** The local SQLite file on Render Free is not persistent across service restarts/redeploys, so account records and meetings can reset. The in-memory login rate limit also resets on restart. Use persistent storage or a managed database such as Turso for durable accounts. Keep the same AUTH_SECRET across restarts; deleted-user tokens are rejected.
- **WebRTC Mesh Limit:** Uses peer-to-peer mesh networking, which is best suited for **2–6 participants** per room.
- **STUN / TURN:** Uses Google's public STUN server (`stun:stun.l.google.com:19302`) by default. Optional TURN credentials can be configured via `NEXT_PUBLIC_TURN_URL`, `NEXT_PUBLIC_TURN_USERNAME`, and `NEXT_PUBLIC_TURN_CREDENTIAL` for restrictive NAT/firewall networks.
- **Render Free Tier Cold Start:** Render's free web service sleeps after inactivity, so the first request after idle can take **30–60 seconds** to wake up.
