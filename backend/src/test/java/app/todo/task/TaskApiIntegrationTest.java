package app.todo.task;

import static org.assertj.core.api.Assertions.assertThat;

import app.todo.api.model.Task;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/**
 * Real Postgres via Testcontainers (ADR-0002, no DB mocks). Flyway applies V1 +
 * V2 on startup, so the seeded sample tasks must come back through the full
 * contract -> controller -> jOOQ path.
 */
@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class TaskApiIntegrationTest {

  @Container @ServiceConnection
  static PostgreSQLContainer<?> postgres =
      new PostgreSQLContainer<>(DockerImageName.parse("postgres:16"));

  @Autowired private TestRestTemplate rest;

  @Test
  void listTasksReturnsSeededTasks() {
    ResponseEntity<Task[]> response = rest.getForEntity("/api/tasks", Task[].class);

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(response.getBody()).isNotNull();
    // V2__seed_dev.sql inserts three sample tasks for the dev user.
    assertThat(response.getBody()).hasSize(3);
    assertThat(response.getBody()).extracting(Task::getTitle).contains("Buy groceries");
  }
}
