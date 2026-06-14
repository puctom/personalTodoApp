package app.todo.support;

import app.todo.auth.AuthUser;
import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

/** Authentication for the seeded dev user (id 1) used by business-logic ITs. */
public final class TestAuth {

  private TestAuth() {}

  public static Authentication dev() {
    return new UsernamePasswordAuthenticationToken(new AuthUser(1L, "dev"), null, List.of());
  }
}
