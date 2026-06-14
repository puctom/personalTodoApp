package app.todo.task;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.todo.api.model.TaskInput;
import app.todo.api.model.TaskLinkInput;
import app.todo.api.model.TaskStatus;
import app.todo.support.TestAuth;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/** Symmetric task links against a real Postgres (ADR-0002, ADR-0007). */
@Testcontainers
@SpringBootTest
@AutoConfigureMockMvc
class TaskLinkIntegrationTest {

  @Container @ServiceConnection
  static PostgreSQLContainer<?> postgres =
      new PostgreSQLContainer<>(DockerImageName.parse("postgres:16"));

  @Autowired private WebApplicationContext ctx;
  @Autowired private ObjectMapper om;
  private MockMvc mvc;

  @BeforeEach
  void setUpMvc() {
    mvc =
        MockMvcBuilders.webAppContextSetup(ctx)
            .apply(springSecurity())
            .defaultRequest(post("/").with(authentication(TestAuth.dev())).with(csrf()))
            .build();
  }

  private long createTask(String title) throws Exception {
    MvcResult res =
        mvc.perform(
                post("/api/tasks")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        om.writeValueAsString(
                            new TaskInput().title(title).status(TaskStatus.TODO).priority(1))))
            .andExpect(status().isCreated())
            .andReturn();
    return om.readTree(res.getResponse().getContentAsString()).get("id").asLong();
  }

  private void link(long a, long b) throws Exception {
    mvc.perform(
            post("/api/tasks/" + a + "/links")
                .contentType(MediaType.APPLICATION_JSON)
                .content(om.writeValueAsString(new TaskLinkInput().otherTaskId(b))))
        .andExpect(status().isCreated());
  }

  @Test
  void linkIsSymmetricAndVisibleFromBothEnds() throws Exception {
    long a = createTask("Link A");
    long b = createTask("Link B");

    // Link from the higher id to the lower to prove ordering is normalized.
    long hi = Math.max(a, b);
    long lo = Math.min(a, b);
    mvc.perform(
            post("/api/tasks/" + hi + "/links")
                .contentType(MediaType.APPLICATION_JSON)
                .content(om.writeValueAsString(new TaskLinkInput().otherTaskId(lo))))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.id").value(lo));

    mvc.perform(get("/api/tasks/" + a + "/links"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[?(@.id == " + b + ")]").exists());
    mvc.perform(get("/api/tasks/" + b + "/links"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[?(@.id == " + a + ")]").exists());
  }

  @Test
  void duplicateLinkConflictsRegardlessOfOrder() throws Exception {
    long a = createTask("Dup A");
    long b = createTask("Dup B");
    link(a, b);

    mvc.perform(
            post("/api/tasks/" + b + "/links")
                .contentType(MediaType.APPLICATION_JSON)
                .content(om.writeValueAsString(new TaskLinkInput().otherTaskId(a))))
        .andExpect(status().isConflict());
  }

  @Test
  void linkingToSelfIsRejected() throws Exception {
    long a = createTask("Self");
    mvc.perform(
            post("/api/tasks/" + a + "/links")
                .contentType(MediaType.APPLICATION_JSON)
                .content(om.writeValueAsString(new TaskLinkInput().otherTaskId(a))))
        .andExpect(status().isBadRequest());
  }

  @Test
  void linkingToMissingTaskReturns404() throws Exception {
    long a = createTask("Lonely");
    mvc.perform(
            post("/api/tasks/" + a + "/links")
                .contentType(MediaType.APPLICATION_JSON)
                .content(om.writeValueAsString(new TaskLinkInput().otherTaskId(99999999L))))
        .andExpect(status().isNotFound());
  }

  @Test
  void unlinkRemovesFromBothEnds() throws Exception {
    long a = createTask("Unlink A");
    long b = createTask("Unlink B");
    link(a, b);

    mvc.perform(delete("/api/tasks/" + a + "/links/" + b)).andExpect(status().isNoContent());

    mvc.perform(get("/api/tasks/" + a + "/links"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[?(@.id == " + b + ")]").isEmpty());
    // Idempotency guard: removing again is a 404.
    mvc.perform(delete("/api/tasks/" + b + "/links/" + a)).andExpect(status().isNotFound());
  }

  @Test
  void softDeletedTaskCannotBeLinked() throws Exception {
    long a = createTask("Alive");
    long b = createTask("Doomed");
    mvc.perform(delete("/api/tasks/" + b)).andExpect(status().isNoContent());

    mvc.perform(
            post("/api/tasks/" + a + "/links")
                .contentType(MediaType.APPLICATION_JSON)
                .content(om.writeValueAsString(new TaskLinkInput().otherTaskId(b))))
        .andExpect(status().isNotFound());
  }
}
