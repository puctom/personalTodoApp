# Personal TODO App

Self-hosted, single-user task manager: a filterable table of tasks with
saved named views ("this week", "uncompleted University", …). Built as a
learning project with documented decisions — see `docs/adr/`.

**Stack:** Java 21 / Spring Boot 3 / jOOQ / Flyway / PostgreSQL ·
contract-first OpenAPI · React + TypeScript / TanStack Table & Query /
Mantine · Docker Compose · nginx · GitHub Actions → Hetzner VPS.

**Layout:** `backend/` Spring Boot + `openapi.yaml` + migrations ·
`frontend/` React app · `deploy/` Compose/nginx/server config ·
`docs/adr/` decisions.

**Status:** Phase 0 (design) done. Phase 1: skeleton — Compose + Flyway +
jOOQ codegen + first endpoint end-to-end.
