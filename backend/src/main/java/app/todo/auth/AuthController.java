package app.todo.auth;

import static app.todo.db.Tables.USERS;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.constraints.NotBlank;
import java.time.Duration;
import org.jooq.DSLContext;
import org.jooq.Record2;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * Session auth endpoints (ADR-0005). Hand-written (not in the OpenAPI contract)
 * because they deal in cookies — like /healthz.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

  public record LoginRequest(@NotBlank String username, @NotBlank String password) {}

  public record MeResponse(long id, String username) {}

  private final DSLContext dsl;
  private final PasswordEncoder encoder;
  private final SessionService sessions;
  private final LoginRateLimiter rateLimiter;
  private final boolean cookieSecure;

  public AuthController(
      DSLContext dsl,
      PasswordEncoder encoder,
      SessionService sessions,
      LoginRateLimiter rateLimiter,
      @Value("${app.cookie.secure}") boolean cookieSecure) {
    this.dsl = dsl;
    this.encoder = encoder;
    this.sessions = sessions;
    this.rateLimiter = rateLimiter;
    this.cookieSecure = cookieSecure;
  }

  @PostMapping("/login")
  ResponseEntity<MeResponse> login(@RequestBody LoginRequest body, HttpServletRequest request) {
    rateLimiter.check(request.getRemoteAddr());

    Record2<Long, String> user =
        dsl.select(USERS.ID, USERS.PASSWORD_HASH)
            .from(USERS)
            .where(USERS.USERNAME.eq(body.username()))
            .fetchOne();

    // Verify even when the user is missing (constant-ish work; uniform 401).
    boolean ok = user != null && encoder.matches(body.password(), user.value2());
    if (!ok) {
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
    }

    String sessionId = sessions.create(user.value1());
    return ResponseEntity.ok()
        .header(HttpHeaders.SET_COOKIE, sessionCookie(sessionId, sessions.ttlDays()).toString())
        .body(new MeResponse(user.value1(), body.username()));
  }

  @GetMapping("/me")
  MeResponse me(@AuthenticationPrincipal AuthUser user) {
    return new MeResponse(user.id(), user.username());
  }

  @PostMapping("/logout")
  ResponseEntity<Void> logout(HttpServletRequest request) {
    String sessionId = SessionAuthFilter.readCookie(request, SessionAuthFilter.COOKIE);
    if (sessionId != null) {
      sessions.delete(sessionId);
    }
    return ResponseEntity.noContent()
        .header(HttpHeaders.SET_COOKIE, sessionCookie("", 0).toString())
        .build();
  }

  private ResponseCookie sessionCookie(String value, long ttlDays) {
    return ResponseCookie.from(SessionAuthFilter.COOKIE, value)
        .httpOnly(true)
        .secure(cookieSecure)
        .sameSite("Lax")
        .path("/")
        .maxAge(Duration.ofDays(ttlDays))
        .build();
  }
}
