package app.todo.auth;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.authentication.www.BasicAuthenticationFilter;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

  /** Argon2id (ADR-0005); Spring Security defaults, backed by BouncyCastle. */
  @Bean
  PasswordEncoder passwordEncoder() {
    return Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8();
  }

  @Bean
  SecurityFilterChain filterChain(HttpSecurity http, SessionService sessionService)
      throws Exception {
    SessionAuthFilter sessionAuthFilter = new SessionAuthFilter(sessionService);
    http.csrf(
            csrf ->
                csrf.csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
                    .csrfTokenRequestHandler(new SpaCsrfTokenRequestHandler())
                    // CSRF guards state-changing requests only. Login/logout
                    // establish the session (SameSite=Lax + rate-limit cover them),
                    // and /api/tasks/query is a read (POST only to carry a JSON
                    // body). Genuine mutations keep CSRF protection.
                    .ignoringRequestMatchers(
                        "/api/auth/login", "/api/auth/logout", "/api/tasks/query"))
        .addFilterAfter(new CsrfCookieFilter(), BasicAuthenticationFilter.class)
        // Our own session cookie is the source of truth; no servlet HttpSession.
        .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .addFilterBefore(sessionAuthFilter, UsernamePasswordAuthenticationFilter.class)
        .authorizeHttpRequests(
            auth ->
                auth.requestMatchers("/healthz")
                    .permitAll()
                    .requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/auth/logout")
                    .permitAll()
                    .anyRequest()
                    .authenticated())
        // Unauthenticated API access returns 401, never a login redirect.
        .exceptionHandling(
            eh -> eh.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)));
    return http.build();
  }
}
