# ADR-0002: Java 21 + Spring Boot 3 + Gradle; jOOQ, not JPA

Accepted · 2026-06

Java 21 / Spring Boot 3 (owner stays in the Java ecosystem; densest docs and
community). Gradle Kotlin DSL for the jOOQ/openapi-generator plugins. Spring
magic kept minimal: constructor injection, explicit config.

**Data access: jOOQ** with codegen from the live schema (via Testcontainers
during build). The core feature — compiling a filter AST to SQL — maps to
composable jOOQ `Condition`s: parameterized by construction, unit-testable,
~100 lines of clean recursion.

**Rejected:**
- **JPA/Hibernate**: dynamic queries force the Criteria API (verbose, hostile
  to the AST compiler); entity lifecycle machinery (dirty checking, lazy
  proxies, N+1) buys nothing for single-row CRUD and hides executed SQL.
  Owner already knows Hibernate — lower learning delta too. **Hard ban.**
- JdbcTemplate: transparent but loses type safety/composability.
- Quarkus: fine, smaller knowledge base, native-image irrelevant here.

**Consequence:** workflow is migration → codegen → compile; schema drift is a
compile error. Slightly more code for mundane CRUD — accepted.
