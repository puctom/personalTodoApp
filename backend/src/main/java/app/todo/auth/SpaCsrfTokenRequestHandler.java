package app.todo.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.function.Supplier;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.security.web.csrf.CsrfTokenRequestHandler;
import org.springframework.security.web.csrf.XorCsrfTokenRequestAttributeHandler;

/**
 * Spring Security's recommended SPA handler: the token is written to the cookie
 * XOR-encoded (BREACH protection), but a SPA sends back the raw token from the
 * cookie via a header, so resolve the header value with the plain handler.
 */
public final class SpaCsrfTokenRequestHandler implements CsrfTokenRequestHandler {

  private final CsrfTokenRequestHandler plain = new CsrfTokenRequestAttributeHandler();
  private final CsrfTokenRequestHandler xor = new XorCsrfTokenRequestAttributeHandler();

  @Override
  public void handle(
      HttpServletRequest request, HttpServletResponse response, Supplier<CsrfToken> csrfToken) {
    xor.handle(request, response, csrfToken);
  }

  @Override
  public String resolveCsrfTokenValue(HttpServletRequest request, CsrfToken csrfToken) {
    // Header (SPA) → raw token; form/_csrf param → XOR-decoded.
    return request.getHeader(csrfToken.getHeaderName()) != null
        ? plain.resolveCsrfTokenValue(request, csrfToken)
        : xor.resolveCsrfTokenValue(request, csrfToken);
  }
}
