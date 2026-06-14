package app.todo.auth;

import static app.todo.db.Tables.USERS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import org.jooq.DSLContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

@Testcontainers
@SpringBootTest
@AutoConfigureMockMvc
class AuthIntegrationTest {

  @Container @ServiceConnection
  static PostgreSQLContainer<?> postgres =
      new PostgreSQLContainer<>(DockerImageName.parse("postgres:16"));

  @Autowired private MockMvc mvc;
  @Autowired private PasswordEncoder encoder;
  @Autowired private DSLContext dsl;

  @BeforeEach
  void setKnownPassword() {
    // The seeded 'dev' user has a placeholder hash; give it a known password.
    dsl.update(USERS)
        .set(USERS.PASSWORD_HASH, encoder.encode("secret"))
        .where(USERS.USERNAME.eq("dev"))
        .execute();
  }

  private ResultActions login(String remoteAddr, String username, String password) throws Exception {
    return mvc.perform(
        post("/api/auth/login")
            .with(csrf())
            .with(
                r -> {
                  r.setRemoteAddr(remoteAddr);
                  return r;
                })
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}"));
  }

  @Test
  void unauthenticatedRequestIs401() throws Exception {
    mvc.perform(get("/api/tasks")).andExpect(status().isUnauthorized());
  }

  @Test
  void wrongPasswordIs401() throws Exception {
    login("10.0.0.1", "dev", "wrong").andExpect(status().isUnauthorized());
  }

  @Test
  void loginSetsCookieAndMeWorks() throws Exception {
    MvcResult res =
        login("10.0.0.2", "dev", "secret")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.username").value("dev"))
            .andReturn();

    String setCookie = res.getResponse().getHeader("Set-Cookie");
    assertThat(setCookie).contains("SESSION=").contains("HttpOnly");
    String sessionId = setCookie.split(";", 2)[0].substring("SESSION=".length());

    mvc.perform(get("/api/auth/me").cookie(new Cookie("SESSION", sessionId)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.username").value("dev"));
  }

  @Test
  void loginIsCsrfExempt() throws Exception {
    // No .with(csrf()) — login is exempt so it works as a bare POST.
    mvc.perform(
            post("/api/auth/login")
                .with(
                    r -> {
                      r.setRemoteAddr("10.0.0.4");
                      return r;
                    })
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"dev\",\"password\":\"secret\"}"))
        .andExpect(status().isOk());
  }

  @Test
  void loginIsRateLimited() throws Exception {
    for (int i = 0; i < 10; i++) {
      login("10.0.0.3", "dev", "wrong").andExpect(status().isUnauthorized());
    }
    login("10.0.0.3", "dev", "wrong").andExpect(status().isTooManyRequests());
  }
}
