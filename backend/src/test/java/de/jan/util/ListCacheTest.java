package de.jan.util;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ListCacheTest {

    @Test
    void cachesUntilTtlExpires_usingMonotonicClock() {
        AtomicLong now = new AtomicLong(1_000L);
        ListCache<String> cache = new ListCache<>(Duration.ofSeconds(60), now::get);
        AtomicInteger loads = new AtomicInteger();

        assertEquals(List.of("v1"), cache.get(() -> List.of("v" + loads.incrementAndGet())));
        now.addAndGet(Duration.ofSeconds(59).toNanos());
        assertEquals(List.of("v1"), cache.get(() -> List.of("v" + loads.incrementAndGet())));
        assertEquals(1, loads.get());

        now.addAndGet(Duration.ofSeconds(1).toNanos());
        assertEquals(List.of("v2"), cache.get(() -> List.of("v" + loads.incrementAndGet())));
        assertEquals(2, loads.get());
    }

    @Test
    void concurrentMisses_loadOnlyOnce() throws Exception {
        AtomicLong now = new AtomicLong(1_000L);
        ListCache<String> cache = new ListCache<>(Duration.ofSeconds(60), now::get);
        AtomicInteger loads = new AtomicInteger();
        CountDownLatch insideLoader = new CountDownLatch(1);
        CountDownLatch releaseLoader = new CountDownLatch(1);

        try (ExecutorService pool = Executors.newFixedThreadPool(4)) {
            Future<List<String>> first = pool.submit(() -> cache.get(() -> {
                loads.incrementAndGet();
                insideLoader.countDown();
                try {
                    releaseLoader.await();
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
                return List.of("shared");
            }));
            insideLoader.await();

            List<Future<List<String>>> others = List.of(
                    pool.submit(() -> cache.get(() -> List.of("duplicate-" + loads.incrementAndGet()))),
                    pool.submit(() -> cache.get(() -> List.of("duplicate-" + loads.incrementAndGet()))),
                    pool.submit(() -> cache.get(() -> List.of("duplicate-" + loads.incrementAndGet())))
            );
            releaseLoader.countDown();

            assertEquals(List.of("shared"), first.get());
            for (Future<List<String>> other : others) {
                assertEquals(List.of("shared"), other.get());
            }
            assertEquals(1, loads.get());
        }
    }

    @Test
    void invalidationDuringLoad_preventsCachingStaleResult() {
        AtomicLong now = new AtomicLong(1_000L);
        ListCache<String> cache = new ListCache<>(Duration.ofSeconds(60), now::get);

        List<String> stale = cache.get(() -> {
            // another request writes and invalidates while this load is still running
            cache.invalidate();
            return List.of("stale");
        });
        assertEquals(List.of("stale"), stale);

        // the stale result must not have been cached, so the next read loads fresh data
        assertEquals(List.of("fresh"), cache.get(() -> List.of("fresh")));
    }
}
