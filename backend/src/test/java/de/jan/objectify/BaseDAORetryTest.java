package de.jan.objectify;

import com.google.cloud.datastore.DatastoreException;
import org.junit.jupiter.api.Test;

import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Trying an aborted transaction again; the emulator doesn't abort, so this runs without it. */
class BaseDAORetryTest {

    private static DatastoreException aborted() {
        return new DatastoreException(10, "ABORTED: Aborted due to cross-transaction contention", "ABORTED");
    }

    @Test
    void abortedTransaction_isTriedAgain() {
        AtomicInteger tries = new AtomicInteger();
        AtomicInteger pauses = new AtomicInteger();

        String result = BaseDAO.retryWhenAborted(() -> {
            if (tries.incrementAndGet() < 3) {
                throw aborted();
            }
            return "saved";
        }, pauses::incrementAndGet);

        assertEquals("saved", result);
        assertEquals(3, tries.get());
        assertEquals(2, pauses.get());
    }

    @Test
    void stillAborted_afterMaxTries_throws() {
        AtomicInteger tries = new AtomicInteger();

        assertThrows(DatastoreException.class, () -> BaseDAO.retryWhenAborted(() -> {
            tries.incrementAndGet();
            throw aborted();
        }, () -> { }));
        assertEquals(BaseDAO.MAX_TRIES, tries.get());
    }

    @Test
    void otherErrors_areNotTriedAgain() {
        AtomicInteger tries = new AtomicInteger();
        DatastoreException other = new DatastoreException(3, "INVALID_ARGUMENT: bad key", "INVALID_ARGUMENT");

        DatastoreException thrown = assertThrows(DatastoreException.class, () -> BaseDAO.retryWhenAborted(() -> {
            tries.incrementAndGet();
            throw other;
        }, () -> { }));
        assertSame(other, thrown);
        assertEquals(1, tries.get());
    }
}
