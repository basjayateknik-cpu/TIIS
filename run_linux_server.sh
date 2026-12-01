#!/usr/bin/env bash
# ==============================================================================
# TIIS Chiller Plant Simulation Software - Single-File Linux Server Launcher
# ==============================================================================
# Default Ports (avoids 8000, 7300, 5001, 5002, 5003, 5004, 5006, 5008, 18789):
#   - Frontend Web (Next.js + /api proxy): 5010
#   - Backend API  (FastAPI / Uvicorn)   : 8010 (internal loopback by default)
#
# Usage:
#   bash run_linux_server.sh                       # Install, build, start in background
#   bash run_linux_server.sh --host tiis.basjti.com # Optional public host/domain
#   bash run_linux_server.sh --web-port 5010 --api-port 8010
#   bash run_linux_server.sh --foreground          # Run in foreground (Ctrl+C to stop)
#   bash run_linux_server.sh --stop                # Stop background services
#   bash run_linux_server.sh --status              # Show service status
#   bash run_linux_server.sh --logs                # Tail service logs
#
# One-liner on a fresh Linux server:
#   curl -fsSL https://raw.githubusercontent.com/basjayateknik-cpu/TIIS/main/run_linux_server.sh -o run_linux_server.sh && bash run_linux_server.sh
# ==============================================================================
set -euo pipefail

REPO_URL="${TIIS_REPO_URL:-https://github.com/basjayateknik-cpu/TIIS.git}"
API_PORT="${TIIS_API_PORT:-8010}"
WEB_PORT="${TIIS_WEB_PORT:-5010}"
WEB_BIND_HOST="${TIIS_BIND_HOST:-0.0.0.0}"
API_BIND_HOST="${TIIS_API_BIND_HOST:-127.0.0.1}"
PUBLIC_HOST="${TIIS_PUBLIC_HOST:-}"
RESERVED_PORTS=(8000 7300 5001 5002 5003 5004 5006 5008 18789)
ACTION="start"
FOREGROUND="false"
UPDATE_REPO="false"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --host)
      PUBLIC_HOST="${2:-}"
      shift 2
      ;;
    --api-port)
      API_PORT="${2:-8010}"
      shift 2
      ;;
    --web-port)
      WEB_PORT="${2:-5010}"
      shift 2
      ;;
    --update|-u)
      UPDATE_REPO="true"
      shift
      ;;
    --foreground|-f)
      FOREGROUND="true"
      shift
      ;;
    --stop|stop)
      ACTION="stop"
      shift
      ;;
    --status|status)
      ACTION="status"
      shift
      ;;
    --logs|logs)
      ACTION="logs"
      shift
      ;;
    --help|-h)
      sed -n '2,21p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Unknown option: $1 (use --help for usage)"
      exit 1
      ;;
  esac
done

log() { echo "[TIIS] $*"; }
err() { echo "[TIIS ERROR] $*" >&2; }

for rp in "${RESERVED_PORTS[@]}"; do
  if [[ "$API_PORT" == "$rp" || "$WEB_PORT" == "$rp" ]]; then
    err "Port $rp is in the reserved/excluded list (${RESERVED_PORTS[*]}). Choose a different port."
    exit 1
  fi
done

if [[ "$API_PORT" == "$WEB_PORT" ]]; then
  err "API_PORT ($API_PORT) and WEB_PORT ($WEB_PORT) cannot be identical."
  exit 1
fi

# Determine project root (either current dir / script dir, or clone into ./TIIS)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -d "$SCRIPT_DIR/backend/tiis" && -d "$SCRIPT_DIR/frontend/app" ]]; then
  APP_DIR="$SCRIPT_DIR"
  if [[ "$UPDATE_REPO" == "true" && -d "$APP_DIR/.git" ]]; then
    log "Pulling latest updates in $APP_DIR ..."
    git -C "$APP_DIR" pull --ff-only || true
  fi
elif [[ -d "$PWD/backend/tiis" && -d "$PWD/frontend/app" ]]; then
  APP_DIR="$PWD"
  if [[ "$UPDATE_REPO" == "true" && -d "$APP_DIR/.git" ]]; then
    log "Pulling latest updates in $APP_DIR ..."
    git -C "$APP_DIR" pull --ff-only || true
  fi
else
  APP_DIR="${TIIS_INSTALL_DIR:-$PWD/TIIS}"
  if [[ ! -d "$APP_DIR/.git" ]]; then
    log "Project files not found locally. Cloning $REPO_URL into $APP_DIR ..."
    command -v git >/dev/null 2>&1 || { err "git is required to clone the repository."; exit 1; }
    git clone "$REPO_URL" "$APP_DIR"
  else
    log "Updating existing repository in $APP_DIR ..."
    git -C "$APP_DIR" pull --ff-only || true
  fi
fi

if [[ -d "$APP_DIR/.git" ]]; then
  log "Using commit $(git -C "$APP_DIR" rev-parse --short HEAD 2>/dev/null || echo 'unknown')"
fi

cd "$APP_DIR"
RUN_DIR="$APP_DIR/.tiis_run"
LOG_DIR="$RUN_DIR/logs"
API_PID_FILE="$RUN_DIR/api.pid"
WEB_PID_FILE="$RUN_DIR/web.pid"
mkdir -p "$LOG_DIR"

is_running() {
  local pid_file="$1"
  [[ -f "$pid_file" ]] || return 1
  local pid
  pid="$(cat "$pid_file" 2>/dev/null || true)"
  [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null
}

stop_services() {
  local stopped=0
  for name_file in "Frontend:$WEB_PID_FILE" "Backend:$API_PID_FILE"; do
    local label="${name_file%%:*}"
    local pfile="${name_file#*:}"
    if is_running "$pfile"; then
      local pid
      pid="$(cat "$pfile")"
      log "Stopping $label (PID $pid)..."
      pkill -TERM -P "$pid" 2>/dev/null || true
      kill "$pid" 2>/dev/null || true
      for _ in $(seq 1 15); do
        kill -0 "$pid" 2>/dev/null || break
        sleep 0.5
      done
      pkill -KILL -P "$pid" 2>/dev/null || true
      kill -9 "$pid" 2>/dev/null || true
      stopped=1
    fi
    rm -f "$pfile"
  done
  # Also clean up any orphaned child processes belonging to this APP_DIR
  pkill -TERM -f "$APP_DIR/frontend/node_modules/.bin/next" 2>/dev/null || true
  pkill -TERM -f "$APP_DIR/backend/.venv/bin/uvicorn" 2>/dev/null || true
  sleep 1
  if [[ "$stopped" -eq 0 ]]; then
    log "No running TIIS processes found."
  else
    log "TIIS services stopped."
  fi
}

show_status() {
  if is_running "$API_PID_FILE"; then
    log "Backend API : RUNNING (PID $(cat "$API_PID_FILE")) on ${API_BIND_HOST}:${API_PORT}"
  else
    log "Backend API : STOPPED"
  fi
  if is_running "$WEB_PID_FILE"; then
    log "Frontend Web: RUNNING (PID $(cat "$WEB_PID_FILE")) on ${WEB_BIND_HOST}:${WEB_PORT}"
  else
    log "Frontend Web: STOPPED"
  fi
  if command -v curl >/dev/null 2>&1; then
    curl -fsS "http://127.0.0.1:${API_PORT}/api/health" >/dev/null 2>&1 \
      && log "API Health  : OK (http://127.0.0.1:${API_PORT}/api/health)" \
      || log "API Health  : UNREACHABLE"
  fi
}

case "$ACTION" in
  stop)
    stop_services
    exit 0
    ;;
  status)
    show_status
    exit 0
    ;;
  logs)
    touch "$LOG_DIR/api.log" "$LOG_DIR/web.log"
    tail -n 60 -f "$LOG_DIR/api.log" "$LOG_DIR/web.log"
    exit 0
    ;;
esac

# Auto-detect server IP if --host / TIIS_PUBLIC_HOST is not explicitly provided
detect_host_ip() {
  if command -v hostname >/dev/null 2>&1; then
    local ip
    ip="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
    if [[ -n "$ip" ]]; then
      echo "$ip"
      return
    fi
  fi
  if command -v ip >/dev/null 2>&1; then
    local ip
    ip="$(ip route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src") print $(i+1)}' | head -n1 || true)"
    if [[ -n "$ip" ]]; then
      echo "$ip"
      return
    fi
  fi
  echo "localhost"
}

if [[ -z "$PUBLIC_HOST" ]]; then
  PUBLIC_HOST="$(detect_host_ip)"
fi

# Install system dependencies on Debian/Ubuntu if missing and running with privileges
ensure_system_deps() {
  local need_python=0 need_node=0
  command -v python3 >/dev/null 2>&1 || need_python=1
  python3 -m venv --help >/dev/null 2>&1 || need_python=1

  if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
    local node_major
    node_major="$(node -v | sed 's/^v//' | cut -d. -f1)"
    if [[ "${node_major:-0}" -lt 18 ]]; then
      need_node=1
    fi
  else
    need_node=1
  fi

  if [[ "$need_python" -eq 0 && "$need_node" -eq 0 ]]; then
    return 0
  fi

  local SUDO=""
  if [[ "$(id -u)" -ne 0 ]] && command -v sudo >/dev/null 2>&1; then
    SUDO="sudo"
  elif [[ "$(id -u)" -ne 0 ]]; then
    err "Missing dependencies (python3/python3-venv or Node.js >= 18). Run as root or install them first."
    exit 1
  fi

  if command -v apt-get >/dev/null 2>&1; then
    log "Installing missing system packages via apt-get..."
    $SUDO apt-get update -y
    $SUDO apt-get install -y curl ca-certificates git build-essential python3 python3-venv python3-pip
    if [[ "$need_node" -eq 1 ]]; then
      log "Installing Node.js 22 LTS via NodeSource..."
      curl -fsSL https://deb.nodesource.com/setup_22.x | $SUDO -E bash -
      $SUDO apt-get install -y nodejs
    fi
  else
    err "Missing python3/python3-venv or Node.js >= 18. Please install them for your Linux distribution."
    exit 1
  fi
}

ensure_system_deps

# Stop any prior TIIS instance before checking port availability
stop_services

check_port_free() {
  local port="$1"
  local label="$2"
  if python3 -c "import socket,sys; s=socket.socket(); rc=s.connect_ex(('127.0.0.1', int(sys.argv[1]))); s.close(); sys.exit(0 if rc != 0 else 1)" "$port"; then
    return 0
  else
    err "Port $port ($label) is already in use by another service. Specify a free port with --web-port / --api-port."
    exit 1
  fi
}

check_port_free "$API_PORT" "Backend API"
check_port_free "$WEB_PORT" "Frontend Web"

# Load .env if present
if [[ -f "$APP_DIR/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$APP_DIR/.env"
  set +a
fi

# Frontend uses same-origin /api/* rewrites proxied to 127.0.0.1:API_PORT,
# so published domains (e.g. Cloudflare Tunnel) and LAN IPs work with a single port.
export TIIS_INTERNAL_API_URL="http://127.0.0.1:${API_PORT}"
export NEXT_PUBLIC_TIIS_API_URL=""
export TIIS_ALLOWED_ORIGINS="${TIIS_ALLOWED_ORIGINS:-http://localhost:${WEB_PORT},http://127.0.0.1:${WEB_PORT},http://${PUBLIC_HOST}:${WEB_PORT},https://${PUBLIC_HOST}}"

log "Configuring Backend (Python venv + FastAPI on ${API_BIND_HOST}:${API_PORT})..."
if [[ ! -d "$APP_DIR/backend/.venv" ]]; then
  python3 -m venv "$APP_DIR/backend/.venv"
fi
"$APP_DIR/backend/.venv/bin/python" -m pip install --upgrade pip >/dev/null
"$APP_DIR/backend/.venv/bin/pip" install -r "$APP_DIR/backend/requirements.txt"

log "Configuring Frontend (Next.js production build on ${WEB_BIND_HOST}:${WEB_PORT})..."
log "Same-origin /api/* proxy -> $TIIS_INTERNAL_API_URL"
cd "$APP_DIR/frontend"
npm install --no-audit --no-fund
rm -rf .next
npm run build
cd "$APP_DIR"

if [[ "$FOREGROUND" == "true" ]]; then
  log "Starting TIIS in foreground mode (Ctrl+C to stop)..."
  (
    cd "$APP_DIR/backend"
    exec "$APP_DIR/backend/.venv/bin/uvicorn" tiis.api:app --host "$API_BIND_HOST" --port "$API_PORT"
  ) &
  API_PID=$!
  echo "$API_PID" > "$API_PID_FILE"
  trap 'stop_services' EXIT INT TERM
  cd "$APP_DIR/frontend"
  exec "$APP_DIR/frontend/node_modules/.bin/next" start -H "$WEB_BIND_HOST" -p "$WEB_PORT"
fi

log "Starting Backend API in background on ${API_BIND_HOST}:${API_PORT}..."
nohup bash -c "cd '$APP_DIR/backend' && exec '$APP_DIR/backend/.venv/bin/uvicorn' tiis.api:app --host '$API_BIND_HOST' --port '$API_PORT'" \
  >"$LOG_DIR/api.log" 2>&1 &
echo $! > "$API_PID_FILE"

API_OK=0
for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${API_PORT}/api/health" >/dev/null 2>&1; then
    API_OK=1
    break
  fi
  sleep 1
done

if [[ "$API_OK" -ne 1 ]]; then
  err "Backend API failed to become healthy on 127.0.0.1:${API_PORT}. Last 30 lines of api.log:"
  tail -n 30 "$LOG_DIR/api.log" || true
  exit 1
fi

log "Starting Frontend Web in background on ${WEB_BIND_HOST}:${WEB_PORT}..."
nohup bash -c "cd '$APP_DIR/frontend' && exec '$APP_DIR/frontend/node_modules/.bin/next' start -H '$WEB_BIND_HOST' -p '$WEB_PORT'" \
  >"$LOG_DIR/web.log" 2>&1 &
echo $! > "$WEB_PID_FILE"

sleep 2
echo ""
log "=================================================================="
log "TIIS Chiller Plant Simulator is UP!"
log "  Web App (Tunnel/LAN) : http://${PUBLIC_HOST}:${WEB_PORT}"
log "  API Internal         : http://${API_BIND_HOST}:${API_PORT} (proxied via /api/*)"
log "  API Health           : $([[ $API_OK -eq 1 ]] && echo 'OK' || echo 'Check logs')"
log "  Logs                 : bash $0 --logs"
log "  Status               : bash $0 --status"
log "  Stop                 : bash $0 --stop"
log "=================================================================="
