package app.todo.common;

import app.todo.filter.FilterValidationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Maps domain errors to RFC 7807 ProblemDetail. Bean-validation failures
 * (MethodArgumentNotValidException) are handled by Spring with
 * spring.mvc.problemdetails.enabled=true.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

  @ExceptionHandler(NotFoundException.class)
  ProblemDetail handleNotFound(NotFoundException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
  }

  @ExceptionHandler(DataIntegrityViolationException.class)
  ProblemDetail handleConflict(DataIntegrityViolationException e) {
    // e.g. UNIQUE(user_id, name) on categories/projects.
    return ProblemDetail.forStatusAndDetail(
        HttpStatus.CONFLICT, "Resource already exists or violates a constraint");
  }

  @ExceptionHandler(FilterValidationException.class)
  ProblemDetail handleFilter(FilterValidationException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.getMessage());
  }

  @ExceptionHandler(BadRequestException.class)
  ProblemDetail handleBadRequest(BadRequestException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.getMessage());
  }
}
