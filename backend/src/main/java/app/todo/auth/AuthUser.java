package app.todo.auth;

/** The authenticated principal stored in the security context. */
public record AuthUser(long id, String username) {}
