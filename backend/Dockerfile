# Runtime-only image. The jar is built beforehand with `./gradlew bootJar`:
# the build runs jOOQ codegen against a throwaway Postgres via Testcontainers,
# which needs a Docker daemon, so we don't run Gradle inside this image.
FROM eclipse-temurin:21-jre

WORKDIR /app
COPY build/libs/*.jar app.jar

EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
