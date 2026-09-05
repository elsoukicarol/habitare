#!/usr/bin/env bash
#
# Start the API and the Expo dev server together.
#
# The API runs in the background with its output prefixed "[api]". Expo runs in
# the foreground so it keeps the TTY, its QR code and its keypress menu (a, i,
# r, j). Ctrl-C stops both.
#
# No root dependency is used on purpose: this repo keeps node_modules per app.

set -euo pipefail
set -m   # own process group per background job, so we can kill the whole tree

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

for app in api mobile; do
  if [ ! -d "$root/apps/$app/node_modules" ]; then
    echo "apps/$app is not installed. Run: npm run setup" >&2
    exit 1
  fi
  if [ ! -f "$root/apps/$app/.env" ]; then
    echo "warning: apps/$app/.env is missing - see apps/$app/.env.example" >&2
  fi
done

api_pid=""

cleanup() {
  trap - EXIT INT TERM
  if [ -n "$api_pid" ] && kill -0 "$api_pid" 2>/dev/null; then
    kill -- "-$api_pid" 2>/dev/null || kill "$api_pid" 2>/dev/null || true
    wait "$api_pid" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

(
  npm --prefix "$root/apps/api" run start:dev 2>&1 |
    while IFS= read -r line; do printf '[api] %s\n' "$line"; done
) &
api_pid=$!

npm --prefix "$root/apps/mobile" run start
