# Personal TODO App

## Running:

### Backend: Postgres + app

- postgres

`docker compose -f deploy/compose.dev.yaml up -d`
Docker compose composes the containerized services, for now the one there is the Postgres container. It runs in a container on port 5432, which is forwarded to port 5433 on the host machine.

- backend

` ./gradlew bootRun` - gradle wrapper runs the spring boot app.
Few steps in the build:

- generateJooq generates the jOOQ classs
- openApiGenerate - generates the API classes and interfaces
- Then Java compilation, launch of Tomcat on :8080, Flyway migrates the database
- somehow UserSeeder.java is invoked to insert a default user from the environment variables

### Frontend

`npm run dev`, maybe with `npm run install` before.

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
