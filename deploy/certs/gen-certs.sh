#!/usr/bin/env bash
# Generate a self-signed TLS certificate for local development / LAN demo.
# Usage: ./deploy/certs/gen-certs.sh [extra-SAN-or-IP ...]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUT_DIR="$SCRIPT_DIR"
DAYS="${CERT_DAYS:-825}"

SAN="DNS:localhost,IP:127.0.0.1,IP:::1"
for arg in "$@"; do
  if [[ "$arg" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ || "$arg" == *:* ]]; then
    SAN="${SAN},IP:${arg}"
  else
    SAN="${SAN},DNS:${arg}"
  fi
done

if [[ -n "${EXTRA_SAN:-}" ]]; then
  SAN="${SAN},${EXTRA_SAN}"
fi

openssl req -x509 -nodes -newkey rsa:2048 -sha256 -days "$DAYS" \
  -keyout "${OUT_DIR}/server.key" \
  -out "${OUT_DIR}/server.crt" \
  -subj "/C=CN/ST=Lab/L=Lab/O=EchoLab/CN=localhost" \
  -addext "subjectAltName=${SAN}" \
  -addext "basicConstraints=critical,CA:FALSE" \
  -addext "keyUsage=critical,digitalSignature,keyEncipherment" \
  -addext "extendedKeyUsage=serverAuth" >/dev/null 2>&1

chmod 600 "${OUT_DIR}/server.key"
chmod 644 "${OUT_DIR}/server.crt"

echo "Generated self-signed certificate:"
echo "  certificate: ${OUT_DIR}/server.crt"
echo "  private key: ${OUT_DIR}/server.key"
echo "  SAN: ${SAN}"
