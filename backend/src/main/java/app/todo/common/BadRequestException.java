package app.todo.common;

/** Thrown when a request is well-formed but semantically invalid; mapped to 400. */
public class BadRequestException extends RuntimeException {
  public BadRequestException(String message) {
    super(message);
  }
}
