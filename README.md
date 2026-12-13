# Zoom Clone — Video Conferencing Platform

A fullstack Zoom Web App clone featuring LiveKit Cloud SFU media routing (with native WebRTC mesh fallback), screen sharing, instant and recurring meeting scheduling, waiting room & passcode security, pre-join device preview, persistent embedded/PiP meeting sessions, real-time chat, reactions, and host controls.

## Live Deployment

- **Deployed App (Vercel):** [https://zoom-clone-ujjawal.vercel.app](https://zoom-clone-ujjawal.vercel.app)
- **Backend Cold-Start Note:** The FastAPI backend is hosted on **Render's free tier**, which spins down after inactivity—please allow **30–60 seconds** for the first request to wake the server up.

---

## Overview & Tech Stack

- **Frontend:** Next.js 15.5.29 (App Router, TypeScript), CSS Modules (`tokens.css`, `globals.css`, `utilities.css`, component `*.module.css` — **zero inline styles** and **zero `<style>` tags**), `livekit-client`, and a persistent `MeetingSessionProvider` supporting embedded room views, a `240×135` draggable Picture-in-Picture (PiP) overlay, active-speaker ordering, pin/fullscreen stage, pop-out chat (`/meeting-chat-popout`), browser-timezone scheduling, search overlay, and mobile portrait layout with camera switching/flipping.
- **Backend:** Python 3.15, FastAPI, Uvicorn (`--workers 1`), SQLAlchemy ORM, `livekit-api`, and FastAPI WebSockets (`ws_manager` with per-room `rooms` and `screen_sharers` isolation).
- **Database:** SQLite (`backend/zoom.db`, auto-created and seeded on startup via `backend/app/seed_cli.py`) tuned with `WAL` journal mode, `synchronous=NORMAL`, `busy_timeout=5000`, `cache_size=-16000`, and `temp_store=MEMORY`, plus indexed foreign/query keys (`ix_meetings_host_id`, `ix_participants_user_id`, `ix_chat_messages_meeting_created`).
- **Real-Time Media & Signaling:**
  - **Primary:** **LiveKit Cloud SFU** (`livekit-api` token minting + `livekit-client` room connection) when `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` are configured. Camera capture/encoding runs at `960×540 @ 24 fps / 700 kbps` (`degradationPreference: "balanced"`), screen share at `1080p / contentHint="detail" / 3 Mbps / maintain-resolution`, with `adaptiveStream: false` / `dynacast: false` (since `VideoTile` binds `MediaStream` via `el.srcObject`) and serialized track operations.
  - **Fallback:** Native peer-to-peer WebRTC Mesh (`RTCPeerConnection`) with FastAPI WebSocket signaling (`offer`, `answer`, `ice-candidate`) when LiveKit env vars are absent.
  - **Live Room Events:** Instant host controls (`force-mute`, `ask-unmute`, `removed`, `meeting-ended`), waiting room updates (polled at 2500 ms for hosts / 2000 ms for guests), `screen-share` state tracking, chat messages, and ephemeral reactions over `WS /ws/meetings/{code}?participant_id=<id>`.
- **Authentication & Security:** Email/password accounts (salted PBKDF2 password hashing, 7-day HS256 JWTs in `zoom_session` HTTP-only cookies), deterministic default-user workspace (`alex.morgan@zoom.local` / `Alex Morgan` via `get_or_create_default_host`), per-meeting signed participant tokens (`X-Participant-Token` / WebSocket subprotocol) alongside `X-Participant-Id`, and server-verified `host_token` (`host_secret`) checks that preserve host privileges on rejoin while preventing other default users from claiming host on an already-live meeting.

---

## High-Level Design (HLD)

```mermaid
flowchart LR
    Browser["Browser Client (Desktop / Mobile)"]
    Vercel["Vercel - Next.js 15.5.29 Frontend & /api/* Rewrite"]
    Provider["MeetingSessionProvider & 240x135 PiP"]
    Render["Render - FastAPI Uvicorn --workers 1"]
    SQLite["SQLite (WAL) - backend/zoom.db"]
    LiveKit["LiveKit Cloud SFU (Primary Media)"]
    WS["WebSocket Hub - rooms, screen_sharers, Chat, P2P Fallback"]

    Browser --> Vercel
    Vercel --> Provider
    Provider -- "REST /api/* via Next.js Rewrite" --> Render
    Provider -- "WS /ws/meetings/{code}" --> WS
    Render --> SQLite
    Render -- "Mint LiveKit JWT" --> LiveKit
    Provider <-- "Audio / Video / Screen Share" --> LiveKit
    Provider <-. "P2P WebRTC Fallback (when LiveKit unset)" .-> WS
    WS -- "In-Process Room State & 45s Auto-End" --> Render
```

---

## Database ER Diagram

Every table, column, and relationship below is verified directly against `backend/app/models/`:

```mermaid
erDiagram
    users ||--o{ meetings : owns
    users |o--o{ participants : "joins as"
    meetings ||--o{ participants : contains
    meetings ||--o{ chat_messages : contains
    meetings ||--o{ participant_reports : receives
    participants o|--o{ chat_messages : sends
    participants o|--o{ chat_messages : receives
    participants ||--o{ participant_reports : submits
    participants ||--o{ participant_reports : "is reported in"
    chat_messages ||--o{ chat_attachments : includes

    users {
        string id PK
        string name
        string email UK
        string password_hash "nullable for default user"
        string avatar_color
        datetime created_at
    }

    meetings {
        string id PK
        string meeting_code UK "10-digit code"
        string title
        text description "nullable"
        string host_id FK "indexed (ix_meetings_host_id)"
        string host_secret "nullable"
        string status "scheduled | live | ended"
        boolean is_instant
        datetime scheduled_at "nullable, indexed"
        integer duration_minutes "nullable"
        string timezone_name
        string recurrence
        integer recurrence_count
        string series_id "nullable, indexed"
        text invitees "nullable"
        string passcode "nullable"
        boolean waiting_room
        boolean is_locked
        boolean participants_can_unmute
        boolean participants_can_start_video
        boolean participants_can_chat
        boolean participants_can_rename_self
        boolean host_video
        boolean participant_video
        string audio_type
        integer join_before_host_minutes
        boolean mute_on_entry
        boolean record_locally
        string chat_permission
        datetime created_at
        datetime ended_at "nullable"
        datetime last_started_at "nullable"
    }

    participants {
        string id PK
        string meeting_id FK "indexed"
        string user_id FK "nullable, indexed (ix_participants_user_id)"
        string display_name
        string role "host | participant"
        boolean is_muted
        boolean is_video_on
        boolean is_waiting
        boolean allow_multi_pin
        boolean is_removed
        datetime joined_at
        datetime left_at "nullable"
    }

    chat_messages {
        string id PK
        string meeting_id FK
        string sender_participant_id FK "nullable"
        string sender_name
        string recipient_participant_id FK "nullable"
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
        string reason
        text details "nullable"
        datetime created_at
    }
```

---

## Application Workflow

```mermaid
flowchart TD
    Start["Welcome Screen or Default User Alex Morgan"] --> Dashboard["Home Dashboard and Calendar"]
    Dashboard --> Instant["New Instant Meeting"]
    Dashboard --> Schedule["Schedule Single or Recurring Meeting"]
    Dashboard --> Join["Join by 10-Digit Code or Invite Link"]

    Instant --> PreJoin["Pre-Join Screen - Camera, Mic, Name, Passcode"]
    Schedule --> PreJoin
    Join --> PreJoin

    PreJoin --> WaitingCheck{"Waiting Room Enabled?"}
    WaitingCheck -- "Yes for Guest" --> WaitingRoom["Waiting Room - Poll Status (2000ms Guest / 2500ms Host)"]
    WaitingCheck -- "No or Host" --> ActiveRoom["Embedded Meeting Room (LiveKit SFU / P2P Fallback)"]
    WaitingRoom -- "Host Admits" --> ActiveRoom

    ActiveRoom --> PiP["Minimize to 240x135 Draggable PiP Across Routes"]
    PiP --> ActiveRoom

    ActiveRoom --> Features["12-Tile Gallery, Active Speaker, Pin/Fullscreen, Mobile Camera Flip"]
    ActiveRoom --> ScreenShare["Screen Share (1080p) -> Auto-Presentation & Camera Restore"]
    ActiveRoom --> ChatReact["Group/Private Chat, Pop-out Chat, Reactions, Host Controls"]
    Features --> LeaveChoice{"Exit Path"}
    ScreenShare --> LeaveChoice
    ChatReact --> LeaveChoice

    LeaveChoice -- "Participant Leaves" --> AutoEnd["45s Grace Timer if Room Empty"]
    AutoEnd --> Ended["Meeting Ended - Recent and Expired View"]
    LeaveChoice -- "Host Ends for All" --> Ended
```

---

## API Surface Summary

### Health & Authentication
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Backend liveness probe (`{"status": "ok"}`). |
| `POST` | `/api/auth/signup` | Create email/password account and set 7-day HTTP-only JWT cookie. |
| `POST` | `/api/auth/login` | Authenticate account (rate-limited: 5 failures / 15 min per email+IP). |
| `GET` | `/api/auth/me` | Return current authenticated or default user from session cookie. |
| `POST` | `/api/auth/default` | Issue signed session cookie for default user (`Alex Morgan`). |
| `POST` | `/api/auth/logout` | Clear the session cookie. |
| `GET` / `PUT` | `/api/profile` | Read or update current user's display name. |

### Meetings, Controls & Waiting Room
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/meetings` | List upcoming, live, and recent/expired meetings for the current owner. |
| `POST` | `/api/meetings` | Create an instant, scheduled, or recurring meeting (returns `host_token`). |
| `GET` / `PUT` / `DELETE` | `/api/meetings/{code}` | Fetch meeting details, update settings/schedule, or delete meeting. |
| `GET` | `/api/meetings/{code}/passcode` | Retrieve passcode for an authorized host. |
| `GET` | `/api/meetings/{code}/waiting-room` | List waiting participants for the host. |
| `GET` | `/api/meetings/{code}/waiting-room/status` | Poll admission/removal status for a waiting participant. |
| `POST` | `/api/meetings/{code}/join` | Join/restart meeting; issues participant ID, `participant_token`, `host_token` (to the host only, preserving host role on rejoin while blocking host hijacking on live meetings), and LiveKit credentials (if configured). |
| `PATCH` | `/api/meetings/{code}/controls` | Host/participant actions (`mute`, `unmute`, `mute-all`, `admit`, `remove`, `end`, `lock`, `waiting-room`, permissions). |
| `POST` | `/api/meetings/{code}/reports` | Submit a participant abuse/conduct report. |
| `POST` | `/api/meetings/{code}/leave` | Leave meeting and start the 45-second auto-end timer if room is empty. |

### Chat & WebSocket
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/meetings/{code}/chat` | Paginated group and private chat history (`limit`, `offset`, `has_more`). |
| `GET` | `/api/meetings/chat/conversations` | List meeting chat threads accessible to the signed-in user. |
| `WS` | `/ws/meetings/{code}?participant_id=<id>` | Live room events, chat messages, reactions, host controls, and WebRTC fallback signaling (authenticated via `zoom-participant` + token subprotocol). |

---

## Local Setup & Seeding

### One-Command Setup (`./setup.sh`)

```bash
./setup.sh
```

This creates `backend/.venv`, installs backend and frontend dependencies, initializes `backend/.env` and `frontend/.env.local` (without overwriting existing files), and seeds `zoom.db`.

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
- Optional LiveKit Cloud SFU env vars in `backend/.env`: `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`. When omitted, calls automatically fall back to native WebRTC mesh.
- **Database Seeding:** Run `./reseed` from the repository root to reset and re-seed `zoom.db`, or `./reseed --save` to snapshot the current default user and meetings into `backend/app/default_seed.json`.
- **Backend Tests:**
  ```bash
  cd backend && .venv/bin/pytest -v
  ```

### 2. Frontend (Next.js 15)

```bash
cd frontend
npm install
cp .env.local.example .env.local   # defaults to NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev
```

- App runs at `http://localhost:3000`.
- **Typecheck, Lint, Build & Style Guard:**
  ```bash
  cd frontend && npx tsc --noEmit && npm run lint && npm run build && ! grep -rnE 'style=|<style' src/
  ```
  *(Note: Do not run `next build` while `next dev` is running, as they share `.next/`.)*

---

## Deployment Guide (Vercel Free + Render Free + LiveKit Cloud)

1. **LiveKit Cloud:** Create a free project in LiveKit Cloud and copy `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET`.
2. **Backend (Render Free Web Service):**
   - Root directory: `backend` (configured via `backend/render.yaml` and `backend/Procfile`).
   - Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`.
   - Required env vars: `PRODUCTION=true`, `AUTH_SECRET` (private random string >= 32 chars), `CORS_ORIGINS` (your Vercel URL), `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`.
3. **Frontend (Vercel Free):**
   - Root directory: `frontend`.
   - Set `NEXT_PUBLIC_API_URL` to your Render backend URL. Next.js rewrites proxy `/api/*` requests to Render so HTTP-only `SameSite=Lax` auth cookies work cleanly.

---

## Assumptions & Notes

- **Render Free Cold Start:** Render's free web service spins down after inactivity; the first request after idle can take **30–60 seconds** to wake up.
- **Single-Worker Requirement (`--workers 1`):** WebSocket connections (`ws_manager`) and the 45-second auto-end timers live in-process, so Uvicorn must run with `--workers 1`.
- **Render Free SQLite Ephemerality:** The local `zoom.db` file on Render Free is ephemeral across restarts/redeploys (as is the in-memory login rate limiter). Keep `AUTH_SECRET` consistent across restarts or attach persistent storage for durable data.
- **LiveKit SFU + WebRTC Fallback:** LiveKit Cloud handles multi-party SFU routing when configured; without LiveKit credentials, the app falls back to browser-to-browser WebRTC mesh (recommended for 2–6 participants) using Google STUN (`stun:stun.l.google.com:19302`) and optional `NEXT_PUBLIC_TURN_*` credentials.
- **Chat Attachments:** `chat_attachments` is a reserved database metadata model; file upload and download are not enabled.
- **Scope Exclusions:** No hand-raise feature is implemented. Meeting reactions are ephemeral WebSocket broadcasts and are not persisted to SQLite.
