#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

for cmd in python3 node npm; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Error: '$cmd' is required but not installed." >&2
    exit 1
  fi
done

echo "==> Setting up backend..."
cd "$ROOT_DIR/backend"

if [ ! -d ".venv" ]; then
  python3 -m venv .venv
fi

.venv/bin/pip install -r requirements.txt

if [ ! -f ".env" ]; then
  cp .env.example .env
  echo "Created backend/.env from backend/.env.example"
else
  echo "Keeping existing backend/.env"
fi

.venv/bin/python -m app.seed_cli

echo "==> Setting up frontend..."
cd "$ROOT_DIR/frontend"
npm install

if [ ! -f ".env.local" ]; then
  cp .env.local.example .env.local
  echo "Created frontend/.env.local from frontend/.env.local.example"
else
  echo "Keeping existing frontend/.env.local"
fi

echo ""
echo "Setup complete! Start the app with:"
echo "  Backend  (:8000): cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000 --workers 1"
echo "  Frontend (:3000): cd frontend && npm run dev"
echo "  Reset/seed DB:    ./reseed (or ./reseed --save)"
