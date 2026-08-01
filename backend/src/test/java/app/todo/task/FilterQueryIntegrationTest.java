package app.todo.task;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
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

/** Executes filter ASTs end-to-end against real Postgres (ADR-0008). */
@Testcontainers
@SpringBootTest
@AutoConfigureMockMvc
class FilterQueryIntegrationTest {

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

  private List<String> queryTitles(String filterJson) throws Exception {
    String body =
        filterJson == null ? "{}" : "{\"filter\":" + filterJson.replace('\'', '"') + "}";
    MvcResult res =
        mvc.perform(post("/api/tasks/query").contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isOk())
            .andReturn();
    List<String> titles = new ArrayList<>();
    for (JsonNode n : om.readTree(res.getResponse().getContentAsString())) {
      titles.add(n.get("title").asText());
    }
    return titles;
  }

  private void createTask(String title) throws Exception {
    mvc.perform(
            post("/api/tasks")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"" + title + "\",\"status\":\"TODO\",\"priority\":1}"))
        .andExpect(status().isCreated());
  }

  @Test
  void nullFilterReturnsAllActive() throws Exception {
    assertThat(queryTitles(null)).contains("Buy groceries", "Finish Phase 1 skeleton");
  }

  @Test
  void filtersByStatus() throws Exception {
    List<String> titles = queryTitles("{'field':'status','cmp':'eq','value':'IN_PROGRESS'}");
    assertThat(titles).contains("Finish Phase 1 skeleton"); // seeded IN_PROGRESS
    assertThat(titles).doesNotContain("Buy groceries"); // TODO, not IN_PROGRESS
  }

  @Test
  void overdueExcludesFutureAndNullDue() throws Exception {
    List<String> titles = queryTitles("{'field':'due_time','cmp':'overdue'}");
    assertThat(titles).contains("Buy groceries"); // seeded due = now-1d
    assertThat(titles).doesNotContain("Finish Phase 1 skeleton"); // now+1d
    assertThat(titles).doesNotContain("Read Designing Data-Intensive Applications"); // no due
  }

  @Test
  void containsEscapesSqlWildcards() throws Exception {
    createTask("100% done");
    createTask("100 done");
    // The % must be treated literally, not as a LIKE wildcard.
    List<String> titles = queryTitles("{'field':'title','cmp':'contains','value':'100%'}");
    assertThat(titles).contains("100% done");
    assertThat(titles).doesNotContain("100 done");
  }

  @Test
  void fullTextSearchIsStemmed() throws Exception {
    createTask("Refactor the payment gateway");
    createTask("Take the dog for a walk");
    // 'payments' stems to 'payment' — FTS matches, unlike a literal ILIKE contains.
    List<String> titles = queryTitles("{'field':'search','cmp':'matches','value':'payments'}");
    assertThat(titles).contains("Refactor the payment gateway");
    assertThat(titles).doesNotContain("Take the dog for a walk");
  }

  @Test
  void invalidFilterReturns400() throws Exception {
    mvc.perform(
            post("/api/tasks/query")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"filter\":{\"field\":\"nope\",\"cmp\":\"eq\",\"value\":1}}"))
        .andExpect(status().isBadRequest());
  }
}
