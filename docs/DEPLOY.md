# Deploy (skeleton)

The production-shaped stack (ADR-0001): three containers — **Postgres**, the
**Spring Boot** backend, and **nginx** serving the built SPA and reverse-proxying
`/api` to the backend. This doc is a skeleton: the artifacts build and run
locally; everything tied to a *real* server is a TODO below (we'll do it once a
machine exists, after the UI work).

```
Browser ──> nginx :80  ──/ (static SPA)
                       └─/api ──> backend :8080 ──JDBC──> postgres :5432
```

## Files
- `backend/Dockerfile` — runtime image; copies the prebuilt boot jar onto a JRE.
- `frontend/Dockerfile` — builds the SPA (context = repo root, so orval can read
  `backend/openapi.yaml`) and serves it via `nginx:alpine`.
- `deploy/nginx/nginx.conf` — static + `/api` proxy + SPA fallback.
- `deploy/compose.prod.yaml` — wires the three together (HTTP on `:8088`).

## Run the full stack locally
The backend jar is built outside Docker because jOOQ codegen needs a Docker
daemon (Testcontainers) at build time:

```bash
cd backend && ./gradlew bootJar && cd ..
SEED_USERNAME=dev SEED_PASSWORD=devpass \
  docker compose -f deploy/compose.prod.yaml up --build
# open http://localhost:8088  → log in with dev / devpass
```

Data lives in the `pgdata` named volume (separate from the dev one). `down`
keeps it; `down -v` wipes it.

## TODO — real deployment (do later, with a physical machine)
Nothing here is decided yet; no provider/domain/secrets are baked in.

- [ ] **Provider + VM**: rent a VPS (e.g. Hetzner per ADR-0006) or use a home box.
- [ ] **Server hardening**: SSH keys only, no root login, `ufw` (22/80/443),
      unattended-upgrades, fail2ban; install Docker; run the backend as non-root.
- [ ] **Domain + TLS**: point a DNS A-record at the server; add certbot/Let's
      Encrypt to nginx (443) and redirect 80→443. Set `COOKIE_SECURE=true`.
- [ ] **Secrets**: strong `DB_PASSWORD`, real `SEED_USERNAME`/`SEED_PASSWORD`,
      via a server-side `.env` (never in git).
- [ ] **Registry + CD**: build & push the two images to GHCR in CI; add an
      SSH deploy step (`docker compose pull && up -d`) gated on `/healthz`.
- [ ] **Per-user template seed**: seed the real user's default quick-add
      templates in `UserSeeder` (the `V2` presets belong to the dev user).
- [ ] **Backups**: nightly `pg_dump -Fc` → restic (off-site) + a scripted
      restore test (ADR-0006).
