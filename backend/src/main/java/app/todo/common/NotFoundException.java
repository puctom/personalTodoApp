package app.todo.common;

/** Thrown when a user-scoped resource does not exist; mapped to 404. */
public class NotFoundException extends RuntimeException {
  public NotFoundException(String message) {
    super(message);
  }
}
