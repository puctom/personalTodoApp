# ADR-0003: Contract-first OpenAPI

Accepted · 2026-06

Hand-written `backend/openapi.yaml` is the API source of truth. Generated:
Java server interfaces/DTOs (openapi-generator, `spring`, interface-only;
controllers implement them) and a TS client (`typescript-fetch` or orval →
TanStack Query hooks). CI fails if generated output is stale.

**Why:** API design becomes a reviewed artifact; frontend types for free.

**Rejected:** code-first springdoc (contract as byproduct); GraphQL (one
client, no need); tRPC (needs TS backend).
