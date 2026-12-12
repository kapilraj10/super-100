#!/usr/bin/env bash
# Run from the repository root. The fixture only allows isolated loopback API URLs.
set -euo pipefail
: "${QUIZ_FIXTURE:?Set QUIZ_FIXTURE to the synthetic session file}"
: "${OUTPUT_DIR:?Set OUTPUT_DIR to a private directory outside the repository}"
umask 077
mkdir -p "$OUTPUT_DIR"
read -r -a stages <<< "${QUIZ_STAGES:-50 100 200 300 400}"
for vus in "${stages[@]}"; do
  echo "Starting $vus students"
  if VUS="$vus" "${K6_BIN:-k6}" run --quiet \
    --summary-export="$OUTPUT_DIR/$vus.json" backend/load/quiz-journey.js >"$OUTPUT_DIR/$vus.txt" 2>&1; then
    echo "$vus students passed"
  else
    cat "$OUTPUT_DIR/$vus.txt"
    exit 1
  fi
done
