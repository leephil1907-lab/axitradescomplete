#!/bin/sh
set -eu

if [ "${NODE_ENV:-production}" = "production" ] && [ -z "${DATABASE_URL:-}" ]; then
  echo "[axi] DATABASE_URL is required in production; refusing to start with file-backed financial persistence." >&2
  exit 1
fi

exec "$@"
