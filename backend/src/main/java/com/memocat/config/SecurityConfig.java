package com.memocat.config;

import com.memocat.security.JwtAuthenticationFilter;
import com.memocat.security.PepperedPasswordEncoder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.security.web.header.writers.StaticHeadersWriter;
import org.springframework.security.web.util.matcher.AnyRequestMatcher;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.time.Duration;
import java.util.List;

@Configuration
public class SecurityConfig {

    /**
     * What the browser may load: only this app's own files, plus Google Fonts
     * and the YouTube (no-cookie) player for Shorts.
     * Blocks any injected script from running or sending data elsewhere.
     */
    static final String CONTENT_SECURITY_POLICY = String.join("; ",
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "font-src 'self' https://fonts.gstatic.com data:",
            // GIF search previews come straight from GIPHY (a GIF picked is then kept on our side).
            "img-src 'self' blob: data: https://*.giphy.com",
            "media-src 'self' blob:",
            // Our apps' updates (apps.DOMAIN, deploy/Caddyfile): the sign-in page links to MemoChat's newest APK.
            "connect-src 'self' https://apps.memocat.fr",
            "worker-src 'self'",
            // Shorts in "Actus" play in YouTube's privacy-enhanced player, and only there.
            "frame-src https://www.youtube-nocookie.com",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'");

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final CorsProperties corsProperties;

    public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter, CorsProperties corsProperties) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.corsProperties = corsProperties;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(AbstractHttpConfigurer::disable)
                .headers(headers -> headers
                        .contentSecurityPolicy(csp -> csp.policyDirectives(CONTENT_SECURITY_POLICY))
                        // Behind the host's HTTPS proxy the request looks like plain HTTP, so
                        // send it always (browsers ignore it on http://localhost).
                        .httpStrictTransportSecurity(hsts -> hsts
                                .requestMatcher(AnyRequestMatcher.INSTANCE)
                                .maxAgeInSeconds(Duration.ofDays(365).toSeconds()))
                        .referrerPolicy(ref -> ref.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.SAME_ORIGIN))
                        .addHeaderWriter(new StaticHeadersWriter("Permissions-Policy",
                                "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()")))
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/auth/login").permitAll()
                        // A new device waiting for a yes (its secret is the key), and the trap's answers.
                        .requestMatchers("/api/auth/device-requests/wait", "/api/auth/challenge").permitAll()
                        // A trusted device renewing its connection (its token may have run out; its secret is the key).
                        .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/auth/renew").permitAll()
                        // WebSocket handshake; auth is enforced at the STOMP CONNECT frame.
                        .requestMatchers("/ws/**").permitAll()
                        // The export ZIP: a plain browser download, the single-use token is the key.
                        .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/export/download").permitAll()
                        // Media picked in MemoChat's gallery, as a ZIP: same, a token valid a few minutes.
                        .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/messages/media/download").permitAll()
                        // One file of the conversation, opened in the Android apps: same, a token valid a few minutes.
                        .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/messages/media/file").permitAll()
                        // Asked first with HEAD by some phones' download managers (its name, its size).
                        .requestMatchers(org.springframework.http.HttpMethod.HEAD, "/api/messages/media/file").permitAll()
                        // A photo saved (« Enregistrer ») in the Android apps: same, a token valid a few minutes.
                        .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/assets/download").permitAll()
                        .requestMatchers(org.springframework.http.HttpMethod.HEAD, "/api/assets/download").permitAll()
                        // All other API endpoints require a valid JWT.
                        .requestMatchers("/api/**").authenticated()
                        // Everything else is the static SPA shell (HTML/JS/CSS) — public,
                        // like any web app; the API above stays protected.
                        .anyRequest().permitAll())
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    /** Peppered with the server's secret, then bcrypt (see PepperedPasswordEncoder). */
    @Bean
    public PasswordEncoder passwordEncoder(JwtProperties jwt) {
        return new PepperedPasswordEncoder(jwt.getSecret());
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        // Patterns (not exact origins) so a wildcard stays valid alongside allowCredentials.
        config.setAllowedOriginPatterns(corsProperties.getAllowedOrigins());
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        // X-Memocat-Device: a trusted device's key, sent when logging in (see auth/Thorns).
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Memocat-Device"));
        config.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
