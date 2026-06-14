package app.todo.filter;

/** Invalid filter AST; mapped to HTTP 400. */
public class FilterValidationException extends RuntimeException {
  public FilterValidationException(String message) {
    super(message);
  }
}
