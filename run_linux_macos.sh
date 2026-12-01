#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt
(cd backend && .venv/bin/uvicorn tiis.api:app --host 127.0.0.1 --port 8000) &
PID=$!
trap 'kill $PID 2>/dev/null || true' EXIT
cd frontend
npm install --no-audit --no-fund
export NEXT_PUBLIC_TIIS_API_URL=http://localhost:8000
npm run dev
