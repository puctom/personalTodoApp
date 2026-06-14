package app.todo.auth;

import static app.todo.db.Tables.USERS;

import org.jooq.DSLContext;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Upserts the single user from SEED_USERNAME/SEED_PASSWORD at startup when both
 * are set (ADR-0005: no registration endpoint). No-op otherwise, so prod without
 * the env never gets a default password.
 */
@Component
public class UserSeeder implements ApplicationRunner {

  private final DSLContext dsl;
  private final PasswordEncoder encoder;
  private final String username;
  private final String password;

  public UserSeeder(
      DSLContext dsl,
      PasswordEncoder encoder,
      @Value("${app.seed.username}") String username,
      @Value("${app.seed.password}") String password) {
    this.dsl = dsl;
    this.encoder = encoder;
    this.username = username;
    this.password = password;
  }

  @Override
  public void run(ApplicationArguments args) {
    if (username.isBlank() || password.isBlank()) {
      return;
    }
    String hash = encoder.encode(password);
    dsl.insertInto(USERS)
        .set(USERS.USERNAME, username)
        .set(USERS.PASSWORD_HASH, hash)
        .onConflict(USERS.USERNAME)
        .doUpdate()
        .set(USERS.PASSWORD_HASH, hash)
        .execute();
  }
}
