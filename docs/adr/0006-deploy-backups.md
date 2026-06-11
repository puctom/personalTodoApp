# ADR-0006: Deploy & backups — Hetzner, nginx, GitHub Actions, restic

Accepted · 2026-06 · executed in Phase 4

**Hosting:** Hetzner Cloud VPS (EU; best price/perf; plain VM = the Linux/
Docker/nginx learning target). Hardening: SSH keys only, no root login, ufw
(22/80/443), unattended-upgrades, fail2ban. *Rejected:* EC2 (several-fold
cost + egress/EBS billing; AWS's value is its managed ecosystem, unused
here), PaaS, k3s.

**Edge:** nginx (owner's choice over Caddy) — TLS termination via certbot/
Let's Encrypt, static frontend, reverse proxy `/api`.

**CI/CD:** GitHub Actions. PR: lint, typecheck, tests, codegen freshness.
main: build images → GHCR → SSH `docker compose pull && up -d`, gated on
`/healthz`. Explicit deploy step; no auto-pull magic (Watchtower rejected).
Secrets: GH Actions secrets + server-side `.env`, never in git.

**Backups:** nightly `pg_dump -Fc` → restic → Backblaze B2 or Hetzner Storage
Box; retention 7d/4w/6m. **Scripted restore test** (restore into fresh
container, assert sentinel query) run monthly — untested backups don't count.
Failures ping healthchecks.io. *Rejected:* volume snapshots only; WAL/PITR
(1-day RPO is fine).

**Observability:** JSON logs, `/healthz`, external uptime ping. No
Prometheus/Grafana for one user.
