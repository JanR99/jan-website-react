package de.jan.security;

import de.jan.config.CloudRun;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.jspecify.annotations.NonNull;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Adds standard HTTP security headers to backend responses.
 * Local Swagger UI (/swagger-ui) skips the strict CSP because its UI uses inline scripts and styles;
 * Swagger UI is disabled on Cloud Run.
 */
public class SecurityHeadersFilter extends OncePerRequestFilter {

    static final String CSP = "default-src 'none'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
    static final String HSTS = "max-age=31536000; includeSubDomains";

    private final CloudRun cloudRun;

    public SecurityHeadersFilter(CloudRun cloudRun) {
        this.cloudRun = cloudRun;
    }

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("X-Frame-Options", "DENY");
        response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

        if (cloudRun.isActive() || request.isSecure()) {
            response.setHeader("Strict-Transport-Security", HSTS);
        }

        String uri = request.getRequestURI();
        if (cloudRun.isActive() || uri == null || !uri.startsWith("/swagger-ui")) {
            response.setHeader("Content-Security-Policy", CSP);
        }

        filterChain.doFilter(request, response);
    }
}
