package de.jan.security;

import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RateLimiterTest {

    private static final Duration MINUTE = Duration.ofMinutes(1);

    private final RateLimiter rateLimiter = new RateLimiter();

    @Test
    void allowsTheGivenNumberOfAttempts_thenRefuses() {
        assertTrue(rateLimiter.tryConsume("login:1.2.3.4", 3, MINUTE));
        assertTrue(rateLimiter.tryConsume("login:1.2.3.4", 3, MINUTE));
        assertTrue(rateLimiter.tryConsume("login:1.2.3.4", 3, MINUTE));
        assertFalse(rateLimiter.tryConsume("login:1.2.3.4", 3, MINUTE));
    }

    @Test
    void eachKeyIsCountedOnItsOwn() {
        assertTrue(rateLimiter.tryConsume("login:1.2.3.4", 1, MINUTE));
        assertFalse(rateLimiter.tryConsume("login:1.2.3.4", 1, MINUTE));

        assertTrue(rateLimiter.tryConsume("login:5.6.7.8", 1, MINUTE));
        assertTrue(rateLimiter.tryConsume("register:1.2.3.4", 1, MINUTE));
    }

    @Test
    void afterTheWindow_countsFromZeroAgain() throws InterruptedException {
        Duration window = Duration.ofMillis(50);
        assertTrue(rateLimiter.tryConsume("login:1.2.3.4", 1, window));
        assertFalse(rateLimiter.tryConsume("login:1.2.3.4", 1, window));

        Thread.sleep(100);

        assertTrue(rateLimiter.tryConsume("login:1.2.3.4", 1, window));
        assertFalse(rateLimiter.tryConsume("login:1.2.3.4", 1, window));
    }

    @Test
    void evictExpired_removesExpiredWindowsAndKeepsActiveOnes() throws InterruptedException {
        assertTrue(rateLimiter.tryConsume("login:1.2.3.4", 1, Duration.ofMillis(50)));
        assertTrue(rateLimiter.tryConsume("login:5.6.7.8", 1, MINUTE));

        Thread.sleep(100);
        rateLimiter.evictExpired();

        assertEquals(1, rateLimiter.size());
        assertFalse(rateLimiter.tryConsume("login:5.6.7.8", 1, MINUTE));
    }

    @Test
    void capsStoredKeysAtMaximumSize() {
        RateLimiter bounded = new RateLimiter(5);

        for (int i = 0; i < 100; i++) {
            assertTrue(bounded.tryConsume("visit:10.0.0." + i, 1, MINUTE));
        }

        assertTrue(bounded.size() <= 5);
    }

    @Test
    void clear_dropsAllTrackedWindows() {
        assertTrue(rateLimiter.tryConsume("login:1.2.3.4", 1, MINUTE));
        assertFalse(rateLimiter.tryConsume("login:1.2.3.4", 1, MINUTE));

        rateLimiter.clear();

        assertEquals(0, rateLimiter.size());
        assertTrue(rateLimiter.tryConsume("login:1.2.3.4", 1, MINUTE));
    }
}
