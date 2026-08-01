package app.todo.task;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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

/** Many-to-many category rework against real Postgres (ADR-0011). */
@Testcontainers
@SpringBootTest
@AutoConfigureMockMvc
class CategoryReworkIntegrationTest {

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

  private long createCategory(String name) throws Exception {
    MvcResult res =
        mvc.perform(
                post("/api/categories")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"name\":\"" + name + "\"}"))
            .andExpect(status().isCreated())
            .andReturn();
    return om.readTree(res.getResponse().getContentAsString()).get("id").asLong();
  }

  private long createProject(String name) throws Exception {
    MvcResult res =
        mvc.perform(
                post("/api/projects")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"name\":\"" + name + "\"}"))
            .andExpect(status().isCreated())
            .andReturn();
    return om.readTree(res.getResponse().getContentAsString()).get("id").asLong();
  }

  private long createTask(String title, List<Long> categoryIds) throws Exception {
    String ids = categoryIds.toString(); // e.g. [1, 2]
    MvcResult res =
        mvc.perform(
                post("/api/tasks")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        "{\"title\":\""
                            + title
                            + "\",\"status\":\"TODO\",\"priority\":1,\"categoryIds\":"
                            + ids
                            + "}"))
            .andExpect(status().isCreated())
            .andReturn();
    return om.readTree(res.getResponse().getContentAsString()).get("id").asLong();
  }

  private List<String> queryTitles(String filterJson) throws Exception {
    MvcResult res =
        mvc.perform(
                post("/api/tasks/query")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"filter\":" + filterJson.replace('\'', '"') + "}"))
            .andExpect(status().isOk())
            .andReturn();
    List<String> titles = new java.util.ArrayList<>();
    for (JsonNode n : om.readTree(res.getResponse().getContentAsString())) {
      titles.add(n.get("title").asText());
    }
    return titles;
  }

  @Test
  void taskWithMultipleCategoriesRoundTrips() throws Exception {
    long work = createCategory("rw-work");
    long home = createCategory("rw-home");
    long id = createTask("Two cats", List.of(work, home));

    mvc.perform(post("/api/tasks/query").contentType(MediaType.APPLICATION_JSON).content("{}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[?(@.id == " + id + ")].categoryIds[*]", hasSize(2)))
        .andExpect(
            jsonPath(
                "$[?(@.id == " + id + ")].categoryIds[*]",
                containsInAnyOrder((int) work, (int) home)));
  }

  @Test
  void setFiltersHaveAnyAndAll() throws Exception {
    long a = createCategory("rw-a");
    long b = createCategory("rw-b");
    createTask("Has both A and B", List.of(a, b));
    createTask("Has only A", List.of(a));

    List<String> all = queryTitles("{'field':'category','cmp':'has_all','value':[" + a + "," + b + "]}");
    assertThat(all).contains("Has both A and B");
    assertThat(all).doesNotContain("Has only A");

    List<String> any = queryTitles("{'field':'category','cmp':'has_any','value':[" + b + "]}");
    assertThat(any).contains("Has both A and B");
    assertThat(any).doesNotContain("Has only A");
  }

  @Test
  void deletingCategoryDeassignsButKeepsTask() throws Exception {
    long temp = createCategory("rw-temp");
    long keep = createCategory("rw-keep");
    long id = createTask("Survives category delete", List.of(temp, keep));

    mvc.perform(delete("/api/categories/" + temp)).andExpect(status().isNoContent());

    mvc.perform(post("/api/tasks/query").contentType(MediaType.APPLICATION_JSON).content("{}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[?(@.id == " + id + ")].categoryIds[*]", hasSize(1)))
        .andExpect(jsonPath("$[?(@.id == " + id + ")].categoryIds[*]", containsInAnyOrder((int) keep)));
  }

  @Test
  void deletingProjectDeassignsFromTask() throws Exception {
    long proj = createProject("rw-proj");
    mvc.perform(
            post("/api/tasks")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    "{\"title\":\"Has project\",\"status\":\"TODO\",\"priority\":1,\"projectId\":"
                        + proj
                        + "}"))
        .andExpect(status().isCreated());

    mvc.perform(delete("/api/projects/" + proj)).andExpect(status().isNoContent());

    // Task survives the project delete and is now unassigned (project_id is null).
    List<String> unassigned = queryTitles("{'field':'project_id','cmp':'is_null'}");
    assertThat(unassigned).contains("Has project");
  }

  @Test
  void projectImplicationAddAndRemove() throws Exception {
    long proj = createProject("rw-impl");
    long cat = createCategory("rw-impl-cat");

    mvc.perform(
            post("/api/projects/" + proj + "/categories")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"categoryId\":" + cat + "}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.categoryIds[*]", containsInAnyOrder((int) cat)));

    mvc.perform(delete("/api/projects/" + proj + "/categories/" + cat))
        .andExpect(status().isNoContent());
    mvc.perform(delete("/api/projects/" + proj + "/categories/" + cat))
        .andExpect(status().isNotFound());
  }

  @Test
  void unknownCategoryIdRejected() throws Exception {
    mvc.perform(
            post("/api/tasks")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    "{\"title\":\"Bad cat\",\"status\":\"TODO\",\"priority\":1,\"categoryIds\":[99999999]}"))
        .andExpect(status().isBadRequest());
  }
}
