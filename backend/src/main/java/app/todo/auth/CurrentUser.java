package app.todo.auth;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/** Resolves the authenticated user id for the request (replaces the old DEV_USER_ID). */
@Component
public class CurrentUser {

  public long id() {
    Authentication a = SecurityContextHolder.getContext().getAuthentication();
    if (a != null && a.getPrincipal() instanceof AuthUser u) {
      return u.id();
    }
    throw new IllegalStateException("No authenticated user in security context");
  }
}
