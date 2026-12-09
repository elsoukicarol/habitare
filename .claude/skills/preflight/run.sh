#!/usr/bin/env bash
# Every check that gates a PR, in the order that fails cheapest first.
# Never mutates the working tree — note the deliberate absence of --fix.
set -uo pipefail
cd "$(dirname "$0")/../../.."

pass=0; fail=0; skip=0; results=()

run() {
  local label="$1"; shift
  local out; out=$("$@" 2>&1); local code=$?
  if [ $code -eq 0 ]; then
    results+=("  ok    $label"); pass=$((pass+1))
  else
    results+=("  FAIL  $label"); fail=$((fail+1))
    printf '\n=== %s ===\n%s\n' "$label" "$(echo "$out" | tail -25)"
  fi
}

# apps/api carries ~586 pre-existing prettier errors, which is why its own lint
# script runs --fix. A repo-wide read-only lint would be noise, so gate only the
# API files this branch actually touches.
lint_api_changed() {
  local base files rel
  base=$(git merge-base HEAD main 2>/dev/null) || base=""
  [ -n "$base" ] || { results+=("  skip  api    lint (no merge-base with main)"); skip=$((skip+1)); return; }
  files=$(git diff --name-only --diff-filter=d "$base"...HEAD -- 'apps/api/src/**/*.ts' 'apps/api/src/*.ts')
  [ -n "$files" ] || { results+=("  skip  api    lint (no API files changed)"); skip=$((skip+1)); return; }
  # There is no root node_modules, so eslint only resolves from inside apps/api.
  # Space-separated: newlines would split the bash -c string into commands.
  rel=$(echo "$files" | sed 's|^apps/api/||' | tr '\n' ' ')
  run "api    lint ($(echo "$files" | wc -l | tr -d ' ') changed)" \
    bash -c "cd apps/api && npx --no-install eslint $rel"
}

run "api    typecheck"  npm --prefix apps/api    run typecheck
lint_api_changed
run "api    tests"      npm --prefix apps/api    test
run "mobile typecheck"  npm --prefix apps/mobile run typecheck
run "mobile lint"       npm --prefix apps/mobile run lint
run "mobile tests"      npm --prefix apps/mobile test
run "enum   parity"     node .claude/skills/enum-parity/check.mjs

printf '\n%s\n' "----------------------------------------"
printf '%s\n' "${results[@]}"
printf '%s\n' "----------------------------------------"
printf '%d passed, %d failed, %d skipped\n\n' "$pass" "$fail" "$skip"
[ $fail -eq 0 ] || exit 1
