package de.jan.security;

import com.google.common.cache.Cache;
import com.google.common.cache.CacheBuilder;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class RateLimiter {

    static final long MAX_ENTRIES = 10_000;
    private static final Duration MAX_IDLE = Duration.ofHours(1);

    private static class Window {
        final AtomicInteger count = new AtomicInteger(0);
        final Instant expiresAt;

        Window(Instant expiresAt) {
            this.expiresAt = expiresAt;
        }
    }

    private final Cache<String, Window> windows;

    public RateLimiter() {
        this(MAX_ENTRIES);
    }

    RateLimiter(long maxEntries) {
        this.windows = CacheBuilder.newBuilder()
                .maximumSize(maxEntries)
                .expireAfterAccess(MAX_IDLE)
                .build();
    }

    /**
     * Records an attempt for the given key (e.g. name of the limit plus client IP) and returns
     * whether it is still within the allowed number of attempts for the current window.
     */
    public boolean tryConsume(String key, int maxAttempts, Duration windowLength) {
        Instant now = Instant.now();
        boolean[] allowed = new boolean[1];
        windows.asMap().compute(key, (k, existing) -> {
            Window window = (existing == null || now.isAfter(existing.expiresAt))
                    ? new Window(now.plus(windowLength))
                    : existing;
            allowed[0] = window.count.incrementAndGet() <= maxAttempts;
            return window;
        });
        return allowed[0];
    }

    /** Removes expired windows periodically so short-lived keys do not wait for MAX_IDLE. */
    @Scheduled(fixedDelay = 300_000)
    public void evictExpired() {
        Instant now = Instant.now();
        windows.asMap().entrySet().removeIf(entry -> now.isAfter(entry.getValue().expiresAt));
        windows.cleanUp();
    }

    /** Drops all tracked windows; used between tests so each test starts clean. */
    public void clear() {
        windows.invalidateAll();
    }

    long size() {
        windows.cleanUp();
        return windows.size();
    }
}