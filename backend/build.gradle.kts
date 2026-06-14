import org.flywaydb.core.Flyway
import org.jooq.codegen.GenerationTool
import org.jooq.meta.jaxb.Configuration
import org.jooq.meta.jaxb.Database
import org.jooq.meta.jaxb.Generate
import org.jooq.meta.jaxb.Generator
import org.jooq.meta.jaxb.Jdbc
import org.jooq.meta.jaxb.Target
import org.testcontainers.containers.PostgreSQLContainer
import org.testcontainers.utility.DockerImageName

// Tooling for the generateJooq task below (runs at configuration/execution time
// in the build's own classloader, separate from the app's dependencies).
buildscript {
    repositories { mavenCentral() }
    dependencies {
        classpath("org.testcontainers:postgresql:1.20.4")
        classpath("org.postgresql:postgresql:42.7.4")
        classpath("org.flywaydb:flyway-core:10.20.1")
        classpath("org.flywaydb:flyway-database-postgresql:10.20.1")
        classpath("org.jooq:jooq-codegen:3.19.15")
    }
}

plugins {
    java
    id("org.springframework.boot") version "3.4.1"
    id("io.spring.dependency-management") version "1.1.7"
    id("org.openapi.generator") version "7.10.0"
}

// Keep the runtime jOOQ in lockstep with the codegen version on the buildscript
// classpath, so generated sources always match the jOOQ on the classpath.
extra["jooq.version"] = "3.19.15"

group = "app.todo"
version = "0.0.1-SNAPSHOT"

java {
    toolchain {
        // Project targets Java 21; Gradle provisions it if the JDK on PATH is older.
        languageVersion = JavaLanguageVersion.of(21)
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-web")
    // jakarta.validation API: generated DTOs carry @NotNull on required fields.
    implementation("org.springframework.boot:spring-boot-starter-validation")

    // Auth (ADR-0005): Spring Security filter chain + sessions; Argon2id password
    // hashing in Spring Security requires BouncyCastle at runtime.
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("org.bouncycastle:bcprov-jdk18on:1.78.1")

    // jOOQ starter brings jOOQ + a JDBC DataSource (HikariCP); Flyway runs the
    // migrations at startup. jOOQ codegen itself is on the buildscript classpath.
    implementation("org.springframework.boot:spring-boot-starter-jooq")
    implementation("org.flywaydb:flyway-core")
    implementation("org.flywaydb:flyway-database-postgresql")
    runtimeOnly("org.postgresql:postgresql")

    testImplementation("org.springframework.boot:spring-boot-starter-test")
    testImplementation("org.springframework.security:spring-security-test")
    // Integration tests against a real Postgres (ADR-0002, no DB mocks).
    testImplementation("org.springframework.boot:spring-boot-testcontainers")
    testImplementation("org.testcontainers:junit-jupiter")
    testImplementation("org.testcontainers:postgresql")
}

// Ship only the executable boot jar; disabling the plain jar lets the Docker
// image COPY build/libs/*.jar unambiguously.
tasks.named("jar") { enabled = false }

tasks.withType<Test> {
    useJUnitPlatform()
    // Let Mockito/ByteBuddy attach its agent in-process instead of spawning an
    // external attach process (which local antivirus can block → MockMaker init
    // failure). Harmless on CI.
    jvmArgs("-XX:+EnableDynamicAgentLoading", "-Djdk.attach.allowAttachSelf=true")
}

// --- Contract-first API codegen (ADR-0003) -------------------------------------
// Generate Spring server interfaces + DTOs from openapi.yaml (interface-only;
// controllers implement them). Output is gitignored under build/ and added to
// the main sources, so the contract and the code can never drift.
val openApiOutputDir = layout.buildDirectory.dir("generated-src/openapi")

openApiGenerate {
    generatorName.set("spring")
    inputSpec.set("$projectDir/openapi.yaml")
    outputDir.set(openApiOutputDir.get().asFile.absolutePath)
    apiPackage.set("app.todo.api")
    modelPackage.set("app.todo.api.model")
    generateApiTests.set(false)
    generateModelTests.set(false)
    generateApiDocumentation.set(false)
    generateModelDocumentation.set(false)
    configOptions.set(
        mapOf(
            "useSpringBoot3" to "true",
            "interfaceOnly" to "true",
            "useTags" to "true",
            "openApiNullable" to "false",
            "useBeanValidation" to "true",
            "documentationProvider" to "none",
        ),
    )
}

// --- jOOQ code generation from the live Flyway schema (ADR-0002) ---------------
// Spin up one ephemeral Postgres via Testcontainers, apply all migrations with
// Flyway, then point the jOOQ generator at it. Output lands under build/ (so it
// is gitignored and regenerated every build) and is added to the main sources;
// schema drift therefore surfaces as a compile error.
val jooqOutputDir = layout.buildDirectory.dir("generated-src/jooq")

sourceSets.named("main") {
    java.srcDir(jooqOutputDir)
    java.srcDir(openApiOutputDir.map { it.dir("src/main/java") })
}

tasks.register("generateJooq") {
    description = "Generates jOOQ sources from the Flyway schema on an ephemeral Postgres."
    group = "build"

    val migrations = layout.projectDirectory.dir("src/main/resources/db/migration")
    inputs.dir(migrations).withPropertyName("migrations")
    outputs.dir(jooqOutputDir).withPropertyName("jooqOutput")

    doLast {
        val outDir = jooqOutputDir.get().asFile
        outDir.deleteRecursively()

        PostgreSQLContainer<Nothing>(DockerImageName.parse("postgres:16")).use { db ->
            db.start()

            Flyway.configure()
                .dataSource(db.jdbcUrl, db.username, db.password)
                .locations("filesystem:" + migrations.asFile.absolutePath)
                .load()
                .migrate()

            val config = Configuration()
                .withJdbc(
                    Jdbc()
                        .withDriver("org.postgresql.Driver")
                        .withUrl(db.jdbcUrl)
                        .withUser(db.username)
                        .withPassword(db.password),
                )
                .withGenerator(
                    Generator()
                        .withName("org.jooq.codegen.JavaGenerator")
                        .withDatabase(
                            Database()
                                .withName("org.jooq.meta.postgres.PostgresDatabase")
                                .withInputSchema("public")
                                .withExcludes("flyway_schema_history"),
                        )
                        .withGenerate(
                            Generate()
                                .withDeprecated(false)
                                .withRecords(true)
                                .withPojos(false),
                        )
                        .withTarget(
                            Target()
                                .withPackageName("app.todo.db")
                                .withDirectory(outDir.absolutePath),
                        ),
                )

            GenerationTool.generate(config)
        }
    }
}

tasks.named("compileJava") {
    dependsOn("generateJooq", "openApiGenerate")
}
