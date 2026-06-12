package app.todo.health;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Liveness endpoint used by Docker/Compose healthchecks and the deploy gate
 * (ADR-0006). Deliberately dependency-free so it answers even if downstream
 * services (DB) are unavailable.
 */
@RestController
public class HealthController {

  public record Health(String status) {}

  @GetMapping("/healthz")
  public Health healthz() {
    return new Health("ok");
  }
}
