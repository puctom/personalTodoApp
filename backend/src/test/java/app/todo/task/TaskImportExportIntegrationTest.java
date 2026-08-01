package app.todo.task;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.todo.api.model.CategoryInput;
import app.todo.api.model.ExportCategory;
import app.todo.api.model.ExportProject;
import app.todo.api.model.ExportTask;
import app.todo.api.model.ProjectInput;
import app.todo.api.model.TaskExport;
import app.todo.api.model.TaskInput;
import app.todo.api.model.TaskLinkInput;
import app.todo.api.model.TaskStatus;
import app.todo.support.TestAuth;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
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

/** Export/import round-tripping against a real Postgres (ADR-0002). */
@Testcontainers
@SpringBootTest
@AutoConfigureMockMvc
class TaskImportExportIntegrationTest {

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

  @Test
  void roundTripReusesCategoriesAndProjectsAndAppendsTasks() throws Exception {
    long cat = createCategory("RT Category");
    long proj = createProject("RT Project");
    long a = createTask("RT One", cat, proj);
    long b = createTask("RT Two", cat, proj);
    link(a, b);

    String bundle = export();
    JsonNode before = om.readTree(bundle);
    int tasks0 = before.get("tasks").size();
    int cats0 = before.get("categories").size();
    int projs0 = before.get("projects").size();
    int links0 = before.get("links").size();

    // Re-importing the export reuses every category/project by name (none created),
    // appends a fresh copy of every task, and recreates the links among the copies.
    mvc.perform(post("/api/tasks/import").contentType(MediaType.APPLICATION_JSON).content(bundle))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.importedTasks").value(tasks0))
        .andExpect(jsonPath("$.createdCategories").value(0))
        .andExpect(jsonPath("$.createdProjects").value(0))
        .andExpect(jsonPath("$.importedLinks").value(links0));

    JsonNode after = om.readTree(export());
    assertThat(after.get("tasks").size()).isEqualTo(tasks0 * 2);
    assertThat(after.get("categories").size()).isEqualTo(cats0);
    assertThat(after.get("projects").size()).isEqualTo(projs0);
  }

  @Test
  void importCreatesMissingCategoriesAndProjects() throws Exception {
    TaskExport bundle =
        new TaskExport()
            .version(1)
            .categories(List.of(new ExportCategory().name("Imp Cat Unique")))
            .projects(
                List.of(
                    new ExportProject()
                        .name("Imp Proj Unique")
                        .archived(false)
                        .categoryNames(List.of("Imp Cat Unique"))))
            .tasks(
                List.of(
                    new ExportTask()
                        .title("Imported Task X")
                        .status(TaskStatus.TODO)
                        .priority(2)
                        .categoryNames(List.of("Imp Cat Unique"))
                        .projectName("Imp Proj Unique")))
            .links(List.of());

    mvc.perform(
            post("/api/tasks/import")
                .contentType(MediaType.APPLICATION_JSON)
                .content(om.writeValueAsString(bundle)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.importedTasks").value(1))
        .andExpect(jsonPath("$.createdCategories").value(1))
        .andExpect(jsonPath("$.createdProjects").value(1));

    assertThat(export()).contains("Imported Task X");
  }

  @Test
  void unsupportedVersionIsRejected() throws Exception {
    TaskExport bundle =
        new TaskExport()
            .version(999)
            .categories(List.of())
            .projects(List.of())
            .tasks(List.of())
            .links(List.of());

    mvc.perform(
            post("/api/tasks/import")
                .contentType(MediaType.APPLICATION_JSON)
                .content(om.writeValueAsString(bundle)))
        .andExpect(status().isBadRequest());
  }

  private String export() throws Exception {
    return mvc.perform(get("/api/tasks/export"))
        .andExpect(status().isOk())
        .andReturn()
        .getResponse()
        .getContentAsString();
  }

  private long createTask(String title, long categoryId, long projectId) throws Exception {
    MvcResult res =
        mvc.perform(
                post("/api/tasks")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        om.writeValueAsString(
                            new TaskInput()
                                .title(title)
                                .status(TaskStatus.TODO)
                                .priority(1)
                                .categoryIds(List.of(categoryId))
                                .projectId(projectId))))
            .andExpect(status().isCreated())
            .andReturn();
    return om.readTree(res.getResponse().getContentAsString()).get("id").asLong();
  }

  private long createCategory(String name) throws Exception {
    MvcResult res =
        mvc.perform(
                post("/api/categories")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(om.writeValueAsString(new CategoryInput().name(name))))
            .andExpect(status().isCreated())
            .andReturn();
    return om.readTree(res.getResponse().getContentAsString()).get("id").asLong();
  }

  private long createProject(String name) throws Exception {
    MvcResult res =
        mvc.perform(
                post("/api/projects")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(om.writeValueAsString(new ProjectInput().name(name))))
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
}
