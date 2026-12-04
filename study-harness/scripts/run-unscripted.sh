#!/usr/bin/env bash
# Runs the six features without the Drehbuch, several times each, and keeps every run in $OUT.
#
# Keys come from the environment, or from ENV_FILE (a .env with LIVE_MODEL, LIVE_API_KEY, LIVE_UPSTREAM).
# For an isolated run (as in live-run.ts) set SANDBOX_UID and PROBE_UID to users that can execute NODE_BIN and
# OPENCODE_BIN; both binaries must be outside /root. Example:
#   ENV_FILE=/root/repositories/masterthesis/.env SANDBOX_UID=61234 PROBE_UID=61235 \
#   NODE_BIN=/opt/unscripted-bin/node OPENCODE_BIN=/opt/unscripted-bin/opencode \
#   study-harness/scripts/run-unscripted.sh
#
# ISOLATE_TMP=1 gives every run a private /tmp (mount namespace), so it cannot read other runs or host files. It needs
# root, unshare and binaries outside /tmp; OUT may be anywhere because it is bound into the namespace.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/../.." && pwd)
OUT=${OUT:-/tmp/unscripted-runs}
STORIES=${STORIES:-"US1 US2 US3 US4 US5 US6"}
RUNS=${RUNS:-5}
PARALLEL=${PARALLEL:-3}
TIMEOUT_MIN=${TIMEOUT_MIN:-15}
NODE_BIN=${NODE_BIN:-$(command -v node)}
OPENCODE_BIN=${OPENCODE_BIN:-"$ROOT/node_modules/.bin/opencode"}
TSX=${TSX:-"$ROOT/node_modules/tsx/dist/cli.mjs"}
BASE_PORT=${BASE_PORT:-5300}
ISOLATE_TMP=${ISOLATE_TMP:-0}
umask 077

if [ -n "${ENV_FILE:-}" ]; then
  while IFS='=' read -r key value; do
    case "$key" in LIVE_MODEL|LIVE_API_KEY|LIVE_UPSTREAM) [ -n "${!key:-}" ] || export "$key=$value" ;; esac
  done < <(grep -E '^[A-Z_]+=' "$ENV_FILE")
fi
[ -n "${LIVE_API_KEY:-}" ] || { echo "set LIVE_API_KEY (or ENV_FILE)" >&2; exit 2; }
[ -x "$NODE_BIN" ] || { echo "NODE_BIN is not executable: $NODE_BIN" >&2; exit 2; }
[ -x "$OPENCODE_BIN" ] || { echo "OPENCODE_BIN is not executable: $OPENCODE_BIN" >&2; exit 2; }
mkdir -p "$OUT/logs"
chmod 700 "$OUT" "$OUT/logs"

jobs=0
index=0
for story in $STORIES; do
  for run in $(seq 1 "$RUNS"); do
    while [ "$(jobs -rp | wc -l)" -ge "$PARALLEL" ]; do wait -n || true; done
    port=$((BASE_PORT + index * 4))
    index=$((index + 1))
    log="$OUT/logs/${story}-${run}.log"
    (
      export PATH="$(dirname "$NODE_BIN"):$PATH"
      if [ -n "${SANDBOX_UID:-}" ]; then export SANDBOX_UID; fi
      if [ -n "${PROBE_UID:-}" ]; then export PROBE_UID; fi
      export OPENCODE_BIN NODE_BIN TSX ROOT OUT
      export STORY="$story" PORT="$port"
      if [ "$ISOLATE_TMP" = 1 ]; then
        unshare -m --propagation private bash -c '
          mkdir -p /out
          mount --bind "$OUT" /out
          mount -t tmpfs tmpfs /tmp
          chmod 1777 /tmp
          exec timeout "'"$TIMEOUT_MIN"'m" "$NODE_BIN" "$TSX" "$ROOT/study-harness/server/src/unscripted-run.ts" \
            --story "$STORY" --out /out --ports "$PORT"
        '
      else
        timeout "${TIMEOUT_MIN}m" "$NODE_BIN" "$TSX" "$ROOT/study-harness/server/src/unscripted-run.ts" \
          --story "$story" --out "$OUT" --ports "$port"
      fi
    ) >"$log" 2>&1 &
    echo "started $story run $run on port $port (log $log)"
  done
done
wait
echo "done: $(find "$OUT" -maxdepth 1 -type d -name 'US*-unscripted-*' | wc -l) runs in $OUT"
