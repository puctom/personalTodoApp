package app.todo.auth;

import static app.todo.db.Tables.SESSIONS;
import static app.todo.db.Tables.USERS;

import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.Optional;
import org.jooq.DSLContext;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/** Server-side sessions in Postgres (ADR-0005): opaque random id, no JWTs. */
@Service
public class SessionService {

  private static final SecureRandom RNG = new SecureRandom();

  private final DSLContext dsl;
  private final int ttlDays;

  public SessionService(DSLContext dsl, @Value("${app.session.ttl-days}") int ttlDays) {
    this.dsl = dsl;
    this.ttlDays = ttlDays;
  }

  /** Create a session row and return its 256-bit base64url id. */
  public String create(long userId) {
    byte[] buf = new byte[32];
    RNG.nextBytes(buf);
    String id = Base64.getUrlEncoder().withoutPadding().encodeToString(buf);
    dsl.insertInto(SESSIONS)
        .set(SESSIONS.ID, id)
        .set(SESSIONS.USER_ID, userId)
        .set(SESSIONS.EXPIRES_AT, OffsetDateTime.now().plusDays(ttlDays))
        .execute();
    return id;
  }

  /** Resolve a non-expired session id to its user. */
  public Optional<AuthUser> lookup(String sessionId) {
    return Optional.ofNullable(
        dsl.select(USERS.ID, USERS.USERNAME)
            .from(SESSIONS)
            .join(USERS)
            .on(USERS.ID.eq(SESSIONS.USER_ID))
            .where(SESSIONS.ID.eq(sessionId))
            .and(SESSIONS.EXPIRES_AT.gt(OffsetDateTime.now()))
            .fetchOne(r -> new AuthUser(r.value1(), r.value2())));
  }

  public void delete(String sessionId) {
    dsl.deleteFrom(SESSIONS).where(SESSIONS.ID.eq(sessionId)).execute();
  }

  public int ttlDays() {
    return ttlDays;
  }
}
