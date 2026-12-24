"""Fake internal metadata / admin service used ONLY in the isolated CVE lab.

It shares the network namespace with the vulnerable/fixed Next.js container and listens on
port 80, emulating a co-located cloud metadata endpoint or internal admin API.
All credentials below are obviously fake lab markers.
"""

import json
import os
import sys
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BIND_HOST = os.environ.get("BIND_HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "80"))

FAKE_CREDENTIALS = {
    "Code": "Success",
    "Type": "AWS-HMAC",
    "AccessKeyId": "LAB-FAKE-ACCESS-KEY-ECHOLAB-0001",
    "SecretAccessKey": "LAB-FAKE-SECRET-KEY-ECHOLAB-DO-NOT-USE",
    "Token": "LAB-FAKE-SESSION-TOKEN-ECHOLAB",
    "Expiration": "2099-12-31T23:59:59Z",
}

FAKE_INTERNAL_CONFIG = {
    "service": "echolab-internal-admin",
    "db_password": "LAB-FAKE-DB-PASSWORD",
    "api_key": "LAB-FAKE-API-KEY",
    "jwt_secret": "LAB-FAKE-JWT-SECRET",
}


def log(event, **extra):
    payload = {"ts": datetime.now(timezone.utc).isoformat(), "service": "internal-secret", "event": event}
    payload.update(extra)
    print(json.dumps(payload), flush=True)


class Handler(BaseHTTPRequestHandler):
    server_version = "InternalSecretLab/1.0"

    def _send(self, status, body, content_type):
        data = body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        log("request", client=self.client_address[0], method="GET", path=path)

        if path == "/latest/meta-data/":
            self._send(200, "iam/\ninstance-id\nhostname\n", "text/plain; charset=utf-8")
        elif path == "/latest/meta-data/instance-id":
            self._send(200, "i-echolab-fake-0001", "text/plain; charset=utf-8")
        elif path == "/latest/meta-data/iam/security-credentials/":
            self._send(200, "echolab-role", "text/plain; charset=utf-8")
        elif path == "/latest/meta-data/iam/security-credentials/echolab-role":
            self._send(200, json.dumps(FAKE_CREDENTIALS), "application/json")
        elif path == "/internal/config":
            self._send(200, json.dumps(FAKE_INTERNAL_CONFIG), "application/json")
        else:
            self._send(404, json.dumps({"error": "not found", "path": path}), "application/json")

    def log_message(self, fmt, *args):
        # Silence default access logging; we emit structured JSON ourselves.
        return


def main():
    log("started", host=BIND_HOST, port=PORT, pid=os.getpid())
    server = ThreadingHTTPServer((BIND_HOST, PORT), Handler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        log("stopped")


if __name__ == "__main__":
    sys.exit(main())
