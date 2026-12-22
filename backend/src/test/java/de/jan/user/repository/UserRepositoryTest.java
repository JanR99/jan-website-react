package de.jan.user.repository;

import de.jan.controller.requests.RegisterRequest;
import de.jan.exceptions.EntityStateException;
import de.jan.testsupport.ControllerTest;
import de.jan.user.User;
import de.jan.user.UserDAO;
import de.jan.user.UserEmail;
import de.jan.user.UserEmailDAO;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class UserRepositoryTest extends ControllerTest {

    @Test
    void register_withoutName_isRejected() {
        RegisterRequest request = new RegisterRequest("anna@example.com", "password-123", " ", "Berg");

        EntityStateException e = assertThrows(EntityStateException.class, () -> inDatastore(() -> userRepository.register(request)));
        assertEquals("First- and Surname must not be empty", e.getMessage());
    }

    @Test
    void save_withoutEmailOrPassword_isRejected() {
        EntityStateException withoutEmail = assertThrows(EntityStateException.class,
                () -> inDatastore(() -> userRepository.save(new User(null, "hash", "Anna", "Berg"))));
        EntityStateException withoutPassword = assertThrows(EntityStateException.class,
                () -> inDatastore(() -> userRepository.save(new User("anna@example.com", null, "Anna", "Berg"))));

        assertEquals("Email or password is null", withoutEmail.getMessage());
        assertEquals("Email or password is null", withoutPassword.getMessage());
    }

    @Test
    void register_reservesEmail_andDeleteFreesItAgain() {
        RegisterRequest request = new RegisterRequest("Lena@Example.com", "password-123", "Lena", "Berg");

        User created = inDatastore(() -> userRepository.register(request));
        UserEmail reservation = inDatastore(() -> new UserEmailDAO().get("lena@example.com"));
        assertNotNull(reservation);
        assertEquals(created.getId(), reservation.getUserId());

        // Re-registering while unconfirmed reuses the same user without creating duplicates
        User reregistered = inDatastore(() -> userRepository.register(
                new RegisterRequest("lena@example.com", "password-456", "Lena", "Neu")));
        assertEquals(created.getId(), reregistered.getId());
        assertEquals(1, inDatastore(() -> new UserDAO().getByEmail("lena@example.com")).size());

        // Confirming blocks further registrations; deleting removes the reservation so it can be used again
        inDatastore(() -> userRepository.confirmEmail(reregistered));
        assertThrows(EntityStateException.class, () -> inDatastore(() -> userRepository.register(request)));

        inDatastore(() -> {
            userRepository.deleteAccount(userRepository.getById(created.getId()), "password-456");
            return null;
        });
        assertNull(inDatastore(() -> new UserEmailDAO().get("lena@example.com")));

        User recreated = inDatastore(() -> userRepository.register(request));
        assertNotNull(recreated.getId());
        assertEquals(1, inDatastore(() -> new UserDAO().getByEmail("lena@example.com")).size());
    }

    @Test
    void register_forLegacyUserWithoutReservation_stillPreventsDuplicates() {
        RegisterRequest request = new RegisterRequest("legacy@example.com", "password-123", "Legacy", "User");
        User unconfirmed = inDatastore(() -> userRepository.register(request));

        // Simulate an account created before UserEmail reservations existed
        inDatastore(() -> {
            new UserEmailDAO().delete("legacy@example.com");
            return null;
        });

        // Unconfirmed legacy user is reused and gets its reservation backfilled
        User reused = inDatastore(() -> userRepository.register(request));
        assertEquals(unconfirmed.getId(), reused.getId());
        assertNotNull(inDatastore(() -> new UserEmailDAO().get("legacy@example.com")));

        // Confirmed legacy user without reservation is still rejected
        inDatastore(() -> {
            userRepository.confirmEmail(reused);
            new UserEmailDAO().delete("legacy@example.com");
            return null;
        });
        assertThrows(EntityStateException.class, () -> inDatastore(() -> userRepository.register(request)));
    }

    @Test
    void concurrentRegistrations_forSameEmail_neverCreateDuplicateUsers() throws Exception {
        int threads = 4;
        RegisterRequest request = new RegisterRequest("race@example.com", "password-123", "Race", "User");
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);

        try (ExecutorService pool = Executors.newFixedThreadPool(threads)) {
            List<Future<User>> futures = new ArrayList<>();
            for (int i = 0; i < threads; i++) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    start.await();
                    return inDatastore(() -> userRepository.register(request));
                }));
            }
            ready.await();
            start.countDown();
            for (Future<User> future : futures) {
                assertNotNull(future.get().getId());
            }
        }

        List<User> users = inDatastore(() -> new UserDAO().getByEmail("race@example.com"));
        assertEquals(1, users.size());
    }
}
