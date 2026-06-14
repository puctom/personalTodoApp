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
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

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
    http
        // CSRF defense is the SameSite=Lax session cookie (ADR-0005, revised):
        // cross-site requests never carry the cookie, so they can't be
        // authenticated — no state change is possible without it. Token-based
        // CSRF added fragility (login/query/category 401s) without real benefit
        // for this single-user, first-party SPA.
        .csrf(csrf -> csrf.disable())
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
