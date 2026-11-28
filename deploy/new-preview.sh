#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${KATUP_PORT:-19020}"
export KATUP_PUBLIC_MODE=1
export KATUP_STANDALONE=1
export KATUP_STATE="${KATUP_STATE:-$ROOT/.runtime-new}"
export SUMO_HOME="${SUMO_HOME:-/usr/share/sumo}"
export PYTHONUNBUFFERED=1
mkdir -p "$KATUP_STATE"
PYTHON="${KATUP_PYTHON:-/home/ubuntu/projects/katup-llm/.venv/bin/python}"
cd "$ROOT"
exec "$PYTHON" -m uvicorn deploy.server:app --host 127.0.0.1 --port "$PORT" --no-access-log
