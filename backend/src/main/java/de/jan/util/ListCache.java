package de.jan.util;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.LongSupplier;
import java.util.function.Supplier;

/**
 * Keeps a list that is read on every page load for a short time, to save Datastore reads.
 * Writes on this instance clear it right away; other Cloud Run instances catch up after the TTL.
 * Only one thread loads on a miss (single-flight), and an invalidation while loading prevents
 * the stale result from being cached.
 */
public final class ListCache<T> {

    private record Entry<T>(List<T> value, long loadedAtNanos) {
    }

    private final long ttlNanos;
    private final LongSupplier clock;
    private final Object loadLock = new Object();
    private final AtomicLong generation = new AtomicLong();
    private volatile Entry<T> entry;

    public ListCache(Duration ttl) {
        this(ttl, System::nanoTime);
    }

    ListCache(Duration ttl, LongSupplier clock) {
        this.ttlNanos = ttl.toNanos();
        this.clock = clock;
    }

    /** The cached list, or a freshly loaded one if there is none or it is older than the TTL. */
    public List<T> get(Supplier<List<T>> loader) {
        Entry<T> current = entry;
        long now = clock.getAsLong();
        if (current != null && now - current.loadedAtNanos < ttlNanos) {
            return current.value;
        }
        synchronized (loadLock) {
            current = entry;
            now = clock.getAsLong();
            if (current != null && now - current.loadedAtNanos < ttlNanos) {
                return current.value;
            }
            long startGen = generation.get();
            List<T> loaded = loader.get();
            if (generation.get() == startGen) {
                entry = new Entry<>(loaded, clock.getAsLong());
            }
            return loaded;
        }
    }

    public void invalidate() {
        generation.incrementAndGet();
        entry = null;
    }
}
