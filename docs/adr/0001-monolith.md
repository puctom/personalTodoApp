# ADR-0001: Monolith, monorepo, three containers

Accepted · 2026-06

Single repo (`backend/`, `frontend/`, `deploy/`, `docs/`); one Compose stack:
Postgres, Spring Boot, nginx (static frontend + `/api` reverse proxy).

**Why:** one user, no independent scaling or async needs; smallest honest
architecture.

**Rejected:** microservices, queues, Redis, GraphQL, Kubernetes, local-first/
CRDT sync — speculative complexity. PaaS — hides the ops skills this project
is meant to teach.
