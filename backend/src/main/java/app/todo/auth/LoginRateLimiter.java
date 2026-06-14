package app.todo.auth;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/** Simple per-IP sliding-window limiter for login (ADR-0005). Single instance. */
@Component
public class LoginRateLimiter {

  private static final int MAX_ATTEMPTS = 10;
  private static final long WINDOW_MS = 60_000;

  private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();

  public void check(String key) {
    long now = System.currentTimeMillis();
    Deque<Long> dq = hits.computeIfAbsent(key, k -> new ArrayDeque<>());
    synchronized (dq) {
      while (!dq.isEmpty() && now - dq.peekFirst() > WINDOW_MS) {
        dq.pollFirst();
      }
      if (dq.size() >= MAX_ATTEMPTS) {
        throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many login attempts");
      }
      dq.addLast(now);
    }
  }
}
