#!/usr/bin/env bash
# CVE-2026-44578 verification helper.
# Usage:
#   ./security-lab/verify.sh --mode vuln    # expect leak from 127.0.0.1:13000 (next@16.2.4)
#   ./security-lab/verify.sh --mode fixed   # expect blocked from 127.0.0.1:13001 (next@16.5.2)
#   ./security-lab/verify.sh --mode nginx   # expect blocked through Nginx at 127.0.0.1:80
#   ./security-lab/verify.sh --mode all
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
POC="${SCRIPT_DIR}/poc.py"
VULN_TARGET="${VULN_TARGET:-127.0.0.1:13000}"
FIXED_TARGET="${FIXED_TARGET:-127.0.0.1:13001}"
NGINX_TARGET="${NGINX_TARGET:-127.0.0.1:80}"
EVIDENCE_DIR="${EVIDENCE_DIR:-${SCRIPT_DIR}/evidence}"
MODE=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --mode)
      if [[ $# -lt 2 ]]; then
        echo "Missing argument for --mode" >&2
        exit 1
      fi
      MODE="$2"
      shift 2
      ;;
    --mode=*)
      MODE="${1#*=}"
      shift
      ;;
    -h|--help)
      sed -n '2,9p' "$0"
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      exit 1
      ;;
  esac
done

if [[ -z "$MODE" ]]; then
  echo "Usage: $0 --mode vuln|fixed|nginx|all" >&2
  exit 1
fi

mkdir -p "$EVIDENCE_DIR"

if command -v python3 >/dev/null 2>&1 && python3 -c "import sys" >/dev/null 2>&1; then
  PYTHON_BIN="python3"
elif command -v python >/dev/null 2>&1 && python -c "import sys" >/dev/null 2>&1; then
  PYTHON_BIN="python"
else
  echo "Error: python3 or python is required to run poc.py" >&2
  exit 1
fi

fail=0

check_http_baseline() {
  local name="$1" url="$2"
  local code
  code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "$url" || true)"
  if [[ "$code" == "200" ]]; then
    echo "[PASS] ${name} baseline GET ${url} -> HTTP ${code}"
    return 0
  fi
  echo "[ERROR] ${name} baseline GET ${url} -> HTTP ${code:-000} (expected 200; service unavailable?)"
  return 1
}

run_vuln() {
  echo "=== CVE-2026-44578 VULNERABLE target (${VULN_TARGET}) ==="
  if ! check_http_baseline "vuln" "http://${VULN_TARGET}/"; then
    fail=1
    return
  fi
  local out rc
  out="$("$PYTHON_BIN" "$POC" --target "$VULN_TARGET" 2>&1)"
  rc=$?
  echo "$out" | tee "${EVIDENCE_DIR}/vuln-$(date +%Y%m%d-%H%M%S).log"
  if [[ $rc -eq 0 ]] && echo "$out" | grep -q "VULNERABLE"; then
    echo "[PASS] vulnerable target leaked fake metadata as expected"
  elif [[ $rc -eq 3 || $rc -eq 1 ]]; then
    echo "[ERROR] PoC execution/network error against ${VULN_TARGET} (rc=${rc})"
    fail=1
  else
    echo "[FAIL] vulnerable target did NOT leak (rc=${rc}); is web-vuln (next@16.2.4) running on ${VULN_TARGET}?"
    fail=1
  fi
}

run_fixed() {
  echo "=== CVE-2026-44578 FIXED target (${FIXED_TARGET}) ==="
  if ! check_http_baseline "fixed" "http://${FIXED_TARGET}/"; then
    fail=1
    return
  fi
  local out rc
  out="$("$PYTHON_BIN" "$POC" --target "$FIXED_TARGET" 2>&1)"
  rc=$?
  echo "$out" | tee "${EVIDENCE_DIR}/fixed-$(date +%Y%m%d-%H%M%S).log"
  if [[ $rc -eq 2 ]] && echo "$out" | grep -q "\[SAFE\]" && ! echo "$out" | grep -q "LAB-FAKE-"; then
    echo "[PASS] fixed target blocked the SSRF payload"
  elif [[ $rc -eq 3 || $rc -eq 1 ]]; then
    echo "[ERROR] PoC execution/network error against ${FIXED_TARGET} (rc=${rc})"
    fail=1
  else
    echo "[FAIL] fixed target is still vulnerable or returned unexpected status (rc=${rc})!"
    fail=1
  fi
}

run_nginx() {
  echo "=== CVE-2026-44578 via Nginx edge (${NGINX_TARGET}) ==="
  if ! check_http_baseline "nginx" "http://${NGINX_TARGET}/"; then
    fail=1
    return
  fi
  local out rc
  out="$("$PYTHON_BIN" "$POC" --target "$NGINX_TARGET" 2>&1)"
  rc=$?
  echo "$out" | tee "${EVIDENCE_DIR}/nginx-$(date +%Y%m%d-%H%M%S).log"
  if [[ $rc -eq 2 ]] && echo "$out" | grep -q "HTTP/1.1 400 Bad Request" && ! echo "$out" | grep -q "LAB-FAKE-"; then
    echo "[PASS] edge Nginx rejected/blocked the SSRF payload with HTTP 400"
  elif [[ $rc -eq 3 || $rc -eq 1 ]]; then
    echo "[ERROR] PoC execution/network error against ${NGINX_TARGET} (rc=${rc})"
    fail=1
  else
    echo "[FAIL] Nginx edge did not return HTTP 400 or allowed payload (rc=${rc})!"
    fail=1
  fi
}

case "$MODE" in
  vuln) run_vuln ;;
  fixed) run_fixed ;;
  nginx) run_nginx ;;
  all)
    run_vuln
    run_fixed
    run_nginx
    ;;
  *)
    echo "Unknown mode: $MODE" >&2
    exit 1
    ;;
esac

if [[ $fail -ne 0 ]]; then
  echo "RESULT: FAIL"
  exit 1
fi
echo "RESULT: PASS"
