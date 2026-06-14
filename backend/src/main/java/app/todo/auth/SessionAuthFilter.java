package app.todo.auth;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Authenticates each request from the session cookie (ADR-0005). Not a Spring
 * bean: constructed in SecurityConfig and added to the chain, so it isn't also
 * auto-registered in the main servlet filter chain (which would double-run it).
 */
public class SessionAuthFilter extends OncePerRequestFilter {

  public static final String COOKIE = "SESSION";

  private final SessionService sessions;

  public SessionAuthFilter(SessionService sessions) {
    this.sessions = sessions;
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    if (SecurityContextHolder.getContext().getAuthentication() == null) {
      String sessionId = readCookie(request, COOKIE);
      if (sessionId != null) {
        sessions
            .lookup(sessionId)
            .ifPresent(
                user ->
                    SecurityContextHolder.getContext()
                        .setAuthentication(
                            new UsernamePasswordAuthenticationToken(user, null, List.of())));
      }
    }
    chain.doFilter(request, response);
  }

  static String readCookie(HttpServletRequest request, String name) {
    if (request.getCookies() == null) return null;
    for (Cookie c : request.getCookies()) {
      if (name.equals(c.getName())) return c.getValue();
    }
    return null;
  }
}
