#!/usr/bin/env bash
# 10-minute proof: a fresh clone must install, test and build in under 600 seconds.
# Usage: scripts/clean-clone.sh [repo-path-or-url]   (default: the repository containing this script)
set -euo pipefail

REPO="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
LIMIT=600
TMP="$(mktemp -d -t pec-clean-clone-XXXXXX)"
trap 'rm -rf "$TMP"' EXIT

start=$(date +%s.%N)
git clone -q "$REPO" "$TMP/repo"
cd "$TMP/repo"
npm ci --no-audit --no-fund
npm test
npm run build
end=$(date +%s.%N)

seconds=$(awk -v s="$start" -v e="$end" 'BEGIN { printf "%.1f", e - s }')
echo "clean_clone_seconds=$seconds"
if awk -v t="$seconds" -v l="$LIMIT" 'BEGIN { exit !(t >= l) }'; then
  echo "FAIL: clean clone took $seconds s (limit $LIMIT s)" >&2
  exit 1
fi
echo "PASS: clean clone under $LIMIT s"
