SHELL := /bin/bash
COMPOSE := docker compose
VULN_COMPOSE := docker compose -f docker-compose.vuln.yml --profile vuln

.PHONY: help install dev dev-local up down logs ps test build typecheck db-migrate db-seed worker certs vuln-build vuln-up vuln-down vuln-logs verify-vuln verify-fixed verify-nginx verify-all smoke clean

help:
	@echo "EchoLab - common commands"
	@echo "  make install        Install dependencies locally (pnpm)"
	@echo "  make dev            Start db, redis and Next.js hot-reload container (dev override)"
	@echo "  make up             Build and start production-like stack (Nginx HTTP/HTTPS + web + worker)"
	@echo "  make down           Stop production stack"
	@echo "  make logs           Follow logs of production stack"
	@echo "  make test           Run unit tests and TypeScript check"
	@echo "  make build          Local Next.js production build"
	@echo "  make certs          Generate self-signed TLS cert (pass LAN IPs via CERTS_ARGS='192.168.1.10')"
	@echo "  make seed           Migrate + seed local database (requires local Postgres/Redis via dev compose)"
	@echo "  make vuln-build     Build vulnerable (next@16.2.4) and fixed images"
	@echo "  make vuln-up        Start isolated CVE-2026-44578 lab (ports 13000/13001 on 127.0.0.1)"
	@echo "  make vuln-down      Stop and remove the vuln lab (keeps volumes)"
	@echo "  make verify-vuln    Assert vulnerability reproduces on 127.0.0.1:13000"
	@echo "  make verify-fixed   Assert fixed target blocks payload on 127.0.0.1:13001"
	@echo "  make verify-nginx   Assert Nginx edge blocks payload on 127.0.0.1:80"
	@echo "  make verify-all     Run verify-vuln + verify-fixed + verify-nginx"
	@echo "  make smoke          Run API smoke test against BASE_URL (default http://localhost)"

install:
	pnpm install --frozen-lockfile

dev:
	$(COMPOSE) -f docker-compose.yml -f docker-compose.dev.yml up -d db redis web-dev
	@echo "Dev app: http://localhost:3000 (logs: docker compose -f docker-compose.yml -f docker-compose.dev.yml logs -f web-dev)"

dev-local:
	$(COMPOSE) -f docker-compose.yml -f docker-compose.dev.yml up -d db redis
	pnpm db:migrate && pnpm db:seed && pnpm dev

certs:
	bash deploy/certs/gen-certs.sh $(CERTS_ARGS)

up:
	$(COMPOSE) up -d --build
	@echo "App: http://localhost (HTTP) / https://localhost (HTTPS, self-signed cert)"

down:
	$(COMPOSE) down

logs:
	$(COMPOSE) logs -f --tail=100

ps:
	$(COMPOSE) ps

test:
	pnpm test
	pnpm typecheck

build:
	pnpm build

typecheck:
	pnpm typecheck

db-migrate:
	pnpm db:migrate

db-seed:
	pnpm db:seed

seed: db-migrate db-seed

worker:
	node scripts/worker.mjs

vuln-build:
	$(VULN_COMPOSE) build

vuln-up:
	$(VULN_COMPOSE) up -d --build
	@echo "Vulnerable target: http://127.0.0.1:13000  Fixed target: http://127.0.0.1:13001"

vuln-down:
	$(VULN_COMPOSE) down

vuln-logs:
	$(VULN_COMPOSE) logs -f --tail=100

verify-vuln:
	bash security-lab/verify.sh --mode vuln

verify-fixed:
	bash security-lab/verify.sh --mode fixed

verify-nginx:
	bash security-lab/verify.sh --mode nginx

verify-all:
	bash security-lab/verify.sh --mode all

smoke:
	node scripts/smoke.mjs

clean:
	$(COMPOSE) down -v
	$(VULN_COMPOSE) down -v
