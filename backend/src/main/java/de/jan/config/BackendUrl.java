package de.jan.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.util.Locale;

/**
 * The public base URL of this backend, e.g. for absolute image links on pages read by external services (Bring!).
 * Uses the configured {@code BACKEND_URL} when set, otherwise falls back to the current request host with an
 * allow-listed {@code X-Forwarded-Proto} scheme ({@code http} or {@code https}).
 */
@Component
public class BackendUrl {

    private final String configured;

    public BackendUrl(@Value("${BACKEND_URL:}") String configured) {
        this.configured = normalize(configured);
    }

    public String resolve(String forwardedProto) {
        if (!configured.isEmpty()) {
            return configured;
        }
        ServletUriComponentsBuilder backend = ServletUriComponentsBuilder.fromCurrentContextPath();
        String scheme = allowedScheme(forwardedProto);
        if (scheme != null) {
            backend.scheme(scheme);
        }
        return backend.toUriString();
    }

    private static String normalize(String url) {
        if (url == null) {
            return "";
        }
        String trimmed = url.trim().replaceAll("/+$", "");
        return trimmed.startsWith("http://") || trimmed.startsWith("https://") ? trimmed : "";
    }

    private static String allowedScheme(String forwardedProto) {
        if (forwardedProto == null) {
            return null;
        }
        String first = forwardedProto.split(",", 2)[0].trim().toLowerCase(Locale.ROOT);
        return "http".equals(first) || "https".equals(first) ? first : null;
    }
}
