package app.todo.savedview;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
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

@Testcontainers
@SpringBootTest
@AutoConfigureMockMvc
class SavedViewIntegrationTest {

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

  /** Posts a create request; JSON uses single quotes for readability. */
  private MvcResult create(String json) throws Exception {
    return mvc.perform(
            post("/api/saved-views")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.replace('\'', '"')))
        .andReturn();
  }

  @Test
  void crudRoundTrip() throws Exception {
    MvcResult created =
        create(
            "{'name':'Active','onHomepage':true,'position':1,"
                + "'filter':{'field':'status','cmp':'not_in','value':['DONE','CANCELLED']}}");
    assertThat(created.getResponse().getStatus()).isEqualTo(201);
    long id = om.readTree(created.getResponse().getContentAsString()).get("id").asLong();

    mvc.perform(get("/api/saved-views"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[?(@.id == " + id + ")].name").value("Active"))
        .andExpect(jsonPath("$[?(@.id == " + id + ")].onHomepage").value(true));

    mvc.perform(
            patch("/api/saved-views/" + id)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Active renamed\",\"onHomepage\":false,\"position\":2}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.name").value("Active renamed"))
        .andExpect(jsonPath("$.onHomepage").value(false));

    mvc.perform(delete("/api/saved-views/" + id)).andExpect(status().isNoContent());
    mvc.perform(delete("/api/saved-views/" + id)).andExpect(status().isNotFound());
  }

  @Test
  void storesFilterRoundTrip() throws Exception {
    MvcResult res =
        create("{'name':'Inbox','filter':{'field':'status','cmp':'eq','value':'INBOX'}}");
    assertThat(res.getResponse().getStatus()).isEqualTo(201);
    JsonNode filter = om.readTree(res.getResponse().getContentAsString()).get("filter");
    assertThat(filter.get("field").asText()).isEqualTo("status");
    assertThat(filter.get("value").asText()).isEqualTo("INBOX");
  }

  @Test
  void allowsNullFilter() throws Exception {
    MvcResult res = create("{'name':'All'}");
    assertThat(res.getResponse().getStatus()).isEqualTo(201);
    JsonNode filter = om.readTree(res.getResponse().getContentAsString()).get("filter");
    assertThat(filter == null || filter.isNull()).isTrue();
  }

  @Test
  void rejectsInvalidFilter() throws Exception {
    assertThat(
            create("{'name':'Bad','filter':{'field':'nope','cmp':'eq','value':1}}")
                .getResponse()
                .getStatus())
        .isEqualTo(400);
  }

  @Test
  void duplicateNameConflicts() throws Exception {
    create("{'name':'Dupe'}");
    assertThat(create("{'name':'Dupe'}").getResponse().getStatus()).isEqualTo(409);
  }
}
