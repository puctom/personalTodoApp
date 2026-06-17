package app.todo.task;

import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.todo.api.model.CategoryInput;
import app.todo.api.model.ProjectInput;
import app.todo.api.model.TaskInput;
import app.todo.api.model.TaskStatus;
import app.todo.api.model.TaskTemplateInput;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import app.todo.support.TestAuth;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/**
 * Phase 2 write paths against a real Postgres (ADR-0002). Assertions are
 * order-independent (check specific ids / fields, not totals) since all methods
 * share one container/DB.
 */
@Testcontainers
@SpringBootTest
@AutoConfigureMockMvc
class TaskCrudIntegrationTest {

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

  private long createTask(TaskInput in) throws Exception {
    MvcResult res =
        mvc.perform(
                post("/api/tasks")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(om.writeValueAsString(in)))
            .andExpect(status().isCreated())
            .andReturn();
    return om.readTree(res.getResponse().getContentAsString()).get("id").asLong();
  }

  @Test
  void createTaskThenAppearsInList() throws Exception {
    long id =
        createTask(new TaskInput().title("Write tests").status(TaskStatus.TODO).priority(2));

    mvc.perform(get("/api/tasks"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[?(@.id == " + id + ")].title").value("Write tests"));
  }

  @Test
  void scheduledAtRoundTripsIndependentlyOfDueTime() throws Exception {
    MvcResult res =
        mvc.perform(
                post("/api/tasks")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        om.writeValueAsString(
                            new TaskInput()
                                .title("Plan vs deadline")
                                .status(TaskStatus.TODO)
                                .priority(1)
                                .dueTime(java.time.OffsetDateTime.parse("2026-07-01T00:00:00Z"))
                                .scheduledAt(
                                    java.time.OffsetDateTime.parse("2026-06-20T09:00:00Z")))))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.scheduledAt").value(notNullValue()))
            .andReturn();
    long id = om.readTree(res.getResponse().getContentAsString()).get("id").asLong();

    // Filterable: scheduled within the window but the deadline is later.
    mvc.perform(
            post("/api/tasks/query")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    "{\"filter\":{\"field\":\"scheduled_at\",\"cmp\":\"before\","
                        + "\"value\":\"2026-06-21T00:00:00Z\"}}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[?(@.id == " + id + ")]").exists());
  }

  @Test
  void createTaskBlankTitleReturns400() throws Exception {
    mvc.perform(
            post("/api/tasks")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    om.writeValueAsString(
                        new TaskInput().title("").status(TaskStatus.TODO).priority(1))))
        .andExpect(status().isBadRequest());
  }

  @Test
  void markingDoneSetsCompletedAt() throws Exception {
    long id = createTask(new TaskInput().title("Finish me").status(TaskStatus.TODO).priority(1));

    mvc.perform(
            patch("/api/tasks/" + id)
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    om.writeValueAsString(
                        new TaskInput().title("Finish me").status(TaskStatus.DONE).priority(1))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("DONE"))
        .andExpect(jsonPath("$.completedAt").value(notNullValue()));
  }

  @Test
  void softDeleteHidesTask() throws Exception {
    long id = createTask(new TaskInput().title("Delete me").status(TaskStatus.INBOX).priority(0));

    mvc.perform(delete("/api/tasks/" + id)).andExpect(status().isNoContent());

    mvc.perform(get("/api/tasks"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[?(@.id == " + id + ")]").isEmpty());
  }

  @Test
  void deleteMissingTaskReturns404() throws Exception {
    mvc.perform(delete("/api/tasks/999999")).andExpect(status().isNotFound());
  }

  @Test
  void createCategoryThenDuplicateConflicts() throws Exception {
    mvc.perform(
            post("/api/categories")
                .contentType(MediaType.APPLICATION_JSON)
                .content(om.writeValueAsString(new CategoryInput().name("Work"))))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.id").value(notNullValue()))
        .andExpect(jsonPath("$.name").value("Work"));

    mvc.perform(
            post("/api/categories")
                .contentType(MediaType.APPLICATION_JSON)
                .content(om.writeValueAsString(new CategoryInput().name("Work"))))
        .andExpect(status().isConflict());
  }

  @Test
  void createProjectReturnsUnarchived() throws Exception {
    mvc.perform(
            post("/api/projects")
                .contentType(MediaType.APPLICATION_JSON)
                .content(om.writeValueAsString(new ProjectInput().name("Side project"))))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.name").value("Side project"))
        .andExpect(jsonPath("$.archived").value(false));
  }

  @Test
  void listsSeededTemplates() throws Exception {
    mvc.perform(get("/api/task-templates"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(greaterThanOrEqualTo(3)));
  }

  @Test
  void templateCrudRoundTrip() throws Exception {
    MvcResult created =
        mvc.perform(
                post("/api/task-templates")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        om.writeValueAsString(
                            new TaskTemplateInput()
                                .label("Someday")
                                .dueOffsetDays(30)
                                .defaultPriority(0)
                                .position(9))))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.label").value("Someday"))
            .andExpect(jsonPath("$.dueOffsetDays").value(30))
            .andReturn();
    long id = om.readTree(created.getResponse().getContentAsString()).get("id").asLong();

    mvc.perform(
            patch("/api/task-templates/" + id)
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    om.writeValueAsString(
                        new TaskTemplateInput().label("Someday maybe").dueOffsetDays(60).position(9))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.label").value("Someday maybe"))
        .andExpect(jsonPath("$.dueOffsetDays").value(60));

    mvc.perform(delete("/api/task-templates/" + id)).andExpect(status().isNoContent());
    mvc.perform(delete("/api/task-templates/" + id)).andExpect(status().isNotFound());
  }

  @Test
  void duplicateTemplateLabelConflicts() throws Exception {
    // "These days" is seeded by V2; recreating the same label must 409.
    mvc.perform(
            post("/api/task-templates")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    om.writeValueAsString(new TaskTemplateInput().label("These days").position(0))))
        .andExpect(status().isConflict());
  }
}
