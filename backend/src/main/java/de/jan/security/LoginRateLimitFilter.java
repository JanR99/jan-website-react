package de.jan.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.jspecify.annotations.NonNull;
import org.springframework.http.server.PathContainer;
import org.springframework.http.server.RequestPath;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.util.Enumeration;
import java.util.Map;

public class LoginRateLimitFilter extends OncePerRequestFilter {

    /** Every limit is counted on its own, per client IP. */
    private record Limit(String name, int maxAttempts, Duration window, String message) {
    }

    // against guessing passwords and tokens; login, password reset, password change, account deletion and the email confirmation share these attempts
    private static final Limit LOGIN = new Limit("login", 5, Duration.ofMinutes(1),
            "Too many attempts, please try again in a minute.");

    // every registration creates an account and sends a mail; failed attempts are counted too so existing emails cannot be enumerated
    private static final Limit REGISTRATION = new Limit("registration", 3, Duration.ofHours(1),
            "Too many registrations, please try again later.");

    // public visit counter: allows normal browsing while capping single-IP floods
    private static final Limit VISIT = new Limit("visit", 60, Duration.ofMinutes(1),
            "Too many requests, please try again in a minute.");

    // public deals proxy: protects upstream API from rapid scraping by a single IP
    private static final Limit DEALS = new Limit("deals", 20, Duration.ofMinutes(1),
            "Too many requests, please try again in a minute.");

    private static final Map<String, Limit> LIMITS = Map.of(
            "/api/users/login", LOGIN,
            "/api/users/requestPasswordReset", LOGIN,
            "/api/users/resetPassword", LOGIN,
            "/api/users/changePassword", LOGIN,
            "/api/users/deleteAccount", LOGIN,
            "/api/users/confirmEmail", LOGIN,
            "/api/users/resendConfirmation", LOGIN,
            "/api/users/register", REGISTRATION,
            "/api/stats/visit", VISIT,
            "/api/deals/monster", DEALS
    );

    private final RateLimiter rateLimiter;

    public LoginRateLimitFilter(RateLimiter rateLimiter) {
        this.rateLimiter = rateLimiter;
    }

    /** The paths this filter has to be registered for. */
    public static String[] limitedPaths() {
        return LIMITS.keySet().toArray(new String[0]);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !LIMITS.containsKey(pathOf(request));
    }

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull FilterChain filterChain
    ) throws ServletException, IOException {

        Limit limit = LIMITS.get(pathOf(request));
        String key = limit.name() + ":" + extractClientIp(request);

        if (!rateLimiter.tryConsume(key, limit.maxAttempts(), limit.window())) {
            response.setStatus(429);
            response.setContentType("application/json");
            response.getWriter().write("{\"message\":\"" + limit.message() + "\"}");
            return;
        }

        filterChain.doFilter(request, response);
    }

    /**
     * The path the way Spring matches it to a controller: decoded and without path parameters.
     * Compared as it was sent, "/api/users/login;x=1" or "/api/users/%6cogin" would reach the login uncounted.
     */
    private static String pathOf(HttpServletRequest request) {
        PathContainer path = RequestPath.parse(request.getRequestURI(), request.getContextPath())
                .pathWithinApplication();
        StringBuilder matched = new StringBuilder();
        for (PathContainer.Element element : path.elements()) {
            matched.append(element instanceof PathContainer.PathSegment segment
                    ? segment.valueToMatch()
                    : element.value());
        }
        return matched.toString();
    }

    private String extractClientIp(HttpServletRequest request) {
        String lastEntry = null;
        Enumeration<String> headers = request.getHeaders("X-Forwarded-For");
        while (headers != null && headers.hasMoreElements()) {
            for (String entry : headers.nextElement().split(",")) {
                if (!entry.isBlank()) {
                    lastEntry = entry.trim();
                }
            }
        }
        return lastEntry != null ? lastEntry : request.getRemoteAddr();
    }
}