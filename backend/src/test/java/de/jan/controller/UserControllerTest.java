package de.jan.controller;

import de.jan.controller.requests.RegisterRequest;
import de.jan.role.Permission;
import de.jan.role.Role;
import de.jan.testsupport.ControllerTest;
import de.jan.user.repository.EmailConfirmationRepository;
import de.jan.user.EmailConfirmationToken;
import de.jan.user.EmailConfirmationTokenDAO;
import de.jan.user.PasswordResetToken;
import de.jan.user.PasswordResetTokenDAO;
import de.jan.user.User;
import io.jsonwebtoken.Jwts;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

import javax.crypto.SecretKey;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class UserControllerTest extends ControllerTest {

    @Autowired
    private EmailConfirmationRepository emailConfirmationRepository;

    private static final String EMAIL = "anna@example.com";
    private static final String PASSWORD = "correct-password";

    private static final String MISSING_PERMISSION = "Missing permission MANAGE_USERS";
    private static final String INVALID_CREDENTIALS = "Invalid credentials";
    private static final String INVALID_LINK = "This reset link is invalid or has expired";
    private static final String INVALID_CONFIRMATION_LINK = "This confirmation link is invalid or has expired";
    private static final String NOT_CONFIRMED = "Email address not confirmed";
    // the same message for first and last name
    private static final String NAME_EMPTY = "First- and Surname must not be empty";
    private static final String NAME_TOO_LONG = "First- and Surname must be at most 100 characters long";
    private static final String PASSWORD_TOO_SHORT = "Invalid password: passwords need to be at least 8 characters long";
    private static final String PASSWORD_TOO_LONG = "Invalid password: passwords can be at most 72 bytes long";
    private static final String LOCKOUT = "You cannot take away your own permission to manage users";

    private static final long TWO_HOURS = 2 * 60 * 60;
    private static final long THIRTY_DAYS = 30 * 24 * 60 * 60;

    @Nested
    class Register {

        @Test
        void returnsTheNewUserWithoutPasswordAndRoles() throws Exception {
            mockMvc.perform(post("/api/users/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(registerBody("Anna@Example.com", PASSWORD)))
                    .andExpect(status().isOk())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$.id").isNumber())
                    // the email is stored in lower case
                    .andExpect(jsonPath("$.email").value(EMAIL))
                    .andExpect(jsonPath("$.firstname").value("Anna"))
                    .andExpect(jsonPath("$.lastname").value("Test"))
                    .andExpect(jsonPath("$.password").doesNotExist())
                    .andExpect(jsonPath("$.hashedPassword").doesNotExist())
                    .andExpect(jsonPath("$.roleIds").doesNotExist());
        }

        @Test
        void storesTheAccountUnconfirmedWithALinkToConfirmIt() throws Exception {
            register(EMAIL, PASSWORD).andExpect(status().isOk());

            User user = inDatastore(() -> userRepository.getByEmail(EMAIL));
            assertFalse(user.isEmailConfirmed());
            assertEquals(1, confirmationTokensOf(user).size());
        }

        @Test
        void withEmailOfAnAccountThatIsNotConfirmed_startsItAnew() throws Exception {
            User before = unconfirmed(EMAIL);
            String firstHash = confirmationTokensOf(before).getFirst().getTokenHash();

            mockMvc.perform(post("/api/users/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("email", EMAIL, "password", "another-password",
                                    "firstname", "Anne", "lastname", "Neu"))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(before.getId()))
                    .andExpect(jsonPath("$.firstname").value("Anne"));

            // a few minutes after the first mail no new one is sent, the first link stays valid;
            // the new password counts once the account is confirmed
            List<EmailConfirmationToken> tokens = confirmationTokensOf(before);
            assertEquals(1, tokens.size());
            assertEquals(firstHash, tokens.getFirst().getTokenHash());
            inDatastore(() -> userRepository.confirmEmail(userRepository.getByEmail(EMAIL)));
            login(EMAIL, "another-password").andExpect(status().isOk());
        }

        @Test
        void withInvalidEmail_returns400() throws Exception {
            mockMvc.perform(post("/api/users/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(registerBody("not-an-email", PASSWORD)))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("Invalid email address format"));
        }

        @Test
        void withoutEmail_returns400() throws Exception {
            mockMvc.perform(post("/api/users/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("password", PASSWORD))))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("Invalid email address format"));
        }

        @Test
        void withTooLongEmail_returns400() throws Exception {
            mockMvc.perform(post("/api/users/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(registerBody(emailOfLength(255), PASSWORD)))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("Email must be at most 254 characters long"));
        }

        @Test
        void withEmailOf254Characters_returnsTheNewUser() throws Exception {
            register(emailOfLength(254), PASSWORD)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.email").value(emailOfLength(254)));
        }

        @Test
        void withoutFirstName_returns400() throws Exception {
            mockMvc.perform(post("/api/users/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("email", EMAIL, "password", PASSWORD, "lastname", "Test"))))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(NAME_EMPTY));
        }

        @Test
        void withBlankLastName_returns400() throws Exception {
            mockMvc.perform(post("/api/users/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(registerBody(EMAIL, "Anna", "   ")))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(NAME_EMPTY));
        }

        @Test
        void withTooLongFirstName_returns400() throws Exception {
            mockMvc.perform(post("/api/users/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(registerBody(EMAIL, "A".repeat(101), "Test")))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(NAME_TOO_LONG));
        }

        @Test
        void storesTheNamesWithoutSurroundingSpaces() throws Exception {
            mockMvc.perform(post("/api/users/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(registerBody(EMAIL, "  Anna ", " Test  ")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.firstname").value("Anna"))
                    .andExpect(jsonPath("$.lastname").value("Test"));
        }

        @Test
        void withTooShortPassword_returns400() throws Exception {
            mockMvc.perform(post("/api/users/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(registerBody(EMAIL, "short")))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(PASSWORD_TOO_SHORT));
        }

        @Test
        void withTooLongPassword_returns400() throws Exception {
            register(EMAIL, "a".repeat(73))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(PASSWORD_TOO_LONG));

            // 37 umlauts are 74 UTF-8 bytes
            register(EMAIL, "ä".repeat(37))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(PASSWORD_TOO_LONG));
        }

        @Test
        void withPasswordOf72Bytes_returnsTheNewUser() throws Exception {
            register("ascii@example.com", "a".repeat(72)).andExpect(status().isOk());
            // 36 umlauts are exactly 72 UTF-8 bytes
            register("umlaut@example.com", "ä".repeat(36)).andExpect(status().isOk());
        }

        @Test
        void withEmailThatIsTaken_returns400() throws Exception {
            registered(EMAIL);

            mockMvc.perform(post("/api/users/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(registerBody("ANNA@example.com", "another-password")))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("User with this email already exists"));
        }

        @Test
        void afterThreeRegistrationsInAnHour_returns429() throws Exception {
            for (int number = 1; number <= 3; number++) {
                register("user" + number + "@example.com", PASSWORD).andExpect(status().isOk());
            }

            register("user4@example.com", PASSWORD)
                    .andExpect(status().isTooManyRequests())
                    .andExpect(jsonPath("$.message").value("Too many registrations, please try again later."));

            // logging in is counted separately: refused only because the account isn't confirmed yet
            login("user1@example.com", PASSWORD).andExpect(status().isForbidden());
        }

        @Test
        void rejectedAttempts_alsoCountTowardsTheLimit() throws Exception {
            registered(EMAIL);

            for (int attempt = 1; attempt <= 3; attempt++) {
                register(EMAIL, PASSWORD).andExpect(status().isBadRequest());
            }

            register("user4@example.com", PASSWORD)
                    .andExpect(status().isTooManyRequests())
                    .andExpect(jsonPath("$.message").value("Too many registrations, please try again later."));
        }
    }

    @Nested
    class Login {

        @Test
        void returnsATokenAndTheUser() throws Exception {
            User user = registered(EMAIL);

            MvcResult result = login("Anna@Example.com", PASSWORD)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.token").isString())
                    .andExpect(jsonPath("$.user.id").value(user.getId()))
                    .andExpect(jsonPath("$.user.email").value(EMAIL))
                    .andExpect(jsonPath("$.user.firstname").value("Anna"))
                    .andExpect(jsonPath("$.user.lastname").value("Test"))
                    .andExpect(jsonPath("$.user.hashedPassword").doesNotExist())
                    .andReturn();

            // the token logs the user in
            String token = objectMapper.readTree(result.getResponse().getContentAsString()).get("token").asString();
            mockMvc.perform(get("/api/users/permissions").header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                    .andExpect(status().isOk());
        }

        @Test
        void withWrongPassword_returns400() throws Exception {
            registered(EMAIL);

            login(EMAIL, "wrong-password")
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(INVALID_CREDENTIALS));
        }

        @Test
        void withAccountThatIsNotConfirmed_returns403() throws Exception {
            unconfirmed(EMAIL);

            login(EMAIL, PASSWORD)
                    .andExpect(status().isForbidden())
                    .andExpect(content().string(NOT_CONFIRMED));
        }

        @Test
        void withAccountThatIsNotConfirmedAndWrongPassword_doesNotTellThatItExists() throws Exception {
            unconfirmed(EMAIL);

            login(EMAIL, "wrong-password")
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(INVALID_CREDENTIALS));
        }

        @Test
        void withUnknownEmail_returns400WithTheSameMessage() throws Exception {
            login("nobody@example.com", PASSWORD)
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(INVALID_CREDENTIALS));
        }

        @Test
        void withoutPassword_returns400() throws Exception {
            mockMvc.perform(post("/api/users/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("email", EMAIL))))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("Email or password is null"));
        }

        @Test
        void afterFiveAttemptsInAMinute_returns429() throws Exception {
            registered(EMAIL);
            for (int attempt = 1; attempt <= 5; attempt++) {
                login(EMAIL, "wrong-password").andExpect(status().isBadRequest());
            }

            // even the right password is rejected now
            login(EMAIL, PASSWORD)
                    .andExpect(status().isTooManyRequests())
                    .andExpect(jsonPath("$.message").value("Too many attempts, please try again in a minute."));
        }

        @Test
        void withMadeUpForwardedForEntries_theLimitStillApplies() throws Exception {
            registered(EMAIL);
            for (int attempt = 1; attempt <= 5; attempt++) {
                // only the last entry is added by Cloud Run, a client can put anything in front of it
                loginFrom("10.0.0." + attempt + ", 203.0.113.7", "wrong-password")
                        .andExpect(status().isBadRequest());
            }

            loginFrom("10.0.0.6, 203.0.113.7", PASSWORD).andExpect(status().isTooManyRequests());
        }

        @Test
        void attemptsAreCountedPerClientAddress() throws Exception {
            registered(EMAIL);
            for (int attempt = 1; attempt <= 5; attempt++) {
                loginFrom("203.0.113.7", "wrong-password").andExpect(status().isBadRequest());
            }

            loginFrom("203.0.113.8", PASSWORD).andExpect(status().isOk());
        }

        @Test
        void withAPathParameterInTheAddress_theLimitStillApplies() throws Exception {
            registered(EMAIL);
            for (int attempt = 1; attempt <= 5; attempt++) {
                // reaches the login like the plain address does
                loginAt("/api/users/login;x=" + attempt, "wrong-password").andExpect(status().isBadRequest());
            }

            loginAt("/api/users/login;x=6", PASSWORD).andExpect(status().isTooManyRequests());
        }

        @Test
        void withAnEncodedAddress_theLimitStillApplies() throws Exception {
            registered(EMAIL);
            for (int attempt = 1; attempt <= 5; attempt++) {
                // %6c is an encoded "l"
                loginAt("/api/users/%6cogin", "wrong-password").andExpect(status().isBadRequest());
            }

            loginAt("/api/users/%6cogin", PASSWORD).andExpect(status().isTooManyRequests());
        }

        @Test
        void withoutRememberMe_theTokenIsValidForTwoHours() throws Exception {
            registered(EMAIL);

            MvcResult result = login(EMAIL, PASSWORD).andExpect(status().isOk()).andReturn();

            assertEquals(TWO_HOURS, lifetimeInSeconds(tokenOf(result)));
        }

        @Test
        void withRememberMe_theTokenIsValidFor30Days() throws Exception {
            registered(EMAIL);

            MvcResult result = mockMvc.perform(post("/api/users/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("email", EMAIL, "password", PASSWORD, "rememberMe", true))))
                    .andExpect(status().isOk())
                    .andReturn();

            assertEquals(THIRTY_DAYS, lifetimeInSeconds(tokenOf(result)));
        }
    }

    @Nested
    class RenewToken {

        @Test
        void withALoginThatStaysLoggedIn_returnsANewTokenAndTheUser() throws Exception {
            User user = registered(EMAIL);

            MvcResult result = renewToken(staysLoggedIn(user))
                    .andExpect(status().isOk())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$.token").isString())
                    .andExpect(jsonPath("$.user.id").value(user.getId()))
                    .andExpect(jsonPath("$.user.email").value(EMAIL))
                    .andExpect(jsonPath("$.user.firstname").value("Anna"))
                    .andExpect(jsonPath("$.user.lastname").value("Test"))
                    .andExpect(jsonPath("$.user.hashedPassword").doesNotExist())
                    .andReturn();

            // the new token lasts 30 days again and can be renewed itself
            String token = tokenOf(result);
            assertEquals(THIRTY_DAYS, lifetimeInSeconds(token));
            renewToken("Bearer " + token).andExpect(status().isOk());
        }

        @Test
        void withALoginThatEndsAfterTwoHours_returnsANewTokenThatEndsAfterTwoHours() throws Exception {
            User user = registered(EMAIL);

            MvcResult result = renewToken(bearer(user))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.token").isString())
                    .andExpect(jsonPath("$.user.id").value(user.getId()))
                    .andExpect(jsonPath("$.user.email").value(EMAIL))
                    .andReturn();

            // renewing doesn't turn it into a login that stays logged in; the new token can be renewed itself
            String token = tokenOf(result);
            assertEquals(TWO_HOURS, lifetimeInSeconds(token));
            renewToken("Bearer " + token).andExpect(status().isOk());
        }

        @Test
        void notLoggedIn_returns401() throws Exception {
            mockMvc.perform(post("/api/users/renewToken"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
        }

        @Test
        void withAnExpiredLogin_returns401() throws Exception {
            User user = registered(EMAIL);

            renewToken(expired(user))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
        }
    }

    @Nested
    class ConfirmEmail {

        @Test
        void withValidToken_returns204AndTheAccountCanLogIn() throws Exception {
            User user = unconfirmed(EMAIL);
            storeConfirmationToken(user, "valid-token", daysFromNow(7));

            confirmEmail("valid-token")
                    .andExpect(status().isNoContent())
                    .andExpect(content().string(""));

            assertTrue(inDatastore(() -> userRepository.getById(user.getId())).isEmailConfirmed());
            assertTrue(confirmationTokensOf(user).isEmpty());
            login(EMAIL, PASSWORD).andExpect(status().isOk());
        }

        @Test
        void usingTheTokenASecondTime_returns400() throws Exception {
            User user = unconfirmed(EMAIL);
            storeConfirmationToken(user, "valid-token", daysFromNow(7));
            confirmEmail("valid-token").andExpect(status().isNoContent());

            confirmEmail("valid-token")
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(INVALID_CONFIRMATION_LINK));
        }

        @Test
        void withUnknownToken_returns400() throws Exception {
            confirmEmail("unknown-token")
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(INVALID_CONFIRMATION_LINK));
        }

        @Test
        void withExpiredToken_returns400AndLeavesTheAccountUnconfirmed() throws Exception {
            User user = unconfirmed(EMAIL);
            storeConfirmationToken(user, "old-token", daysFromNow(-1));

            confirmEmail("old-token")
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(INVALID_CONFIRMATION_LINK));

            assertFalse(inDatastore(() -> userRepository.getById(user.getId())).isEmailConfirmed());
        }

        @Test
        void withoutToken_returns400() throws Exception {
            mockMvc.perform(post("/api/users/confirmEmail")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(INVALID_CONFIRMATION_LINK));
        }

        @Test
        void afterFiveAttemptsInAMinute_returns429() throws Exception {
            for (int attempt = 1; attempt <= 5; attempt++) {
                confirmEmail("guess-" + attempt).andExpect(status().isBadRequest());
            }

            confirmEmail("guess-6").andExpect(status().isTooManyRequests());
        }
    }

    @Nested
    class ResendConfirmation {

        @Test
        void withTheRightPassword_returns204AndSendsANewLink() throws Exception {
            User user = unconfirmed(EMAIL);
            linkSentSixMinutesAgo(user);
            String firstHash = confirmationTokensOf(user).getFirst().getTokenHash();

            resendConfirmation(EMAIL, PASSWORD)
                    .andExpect(status().isNoContent())
                    .andExpect(content().string(""));

            List<EmailConfirmationToken> tokens = confirmationTokensOf(user);
            assertEquals(1, tokens.size());
            assertNotEquals(firstHash, tokens.getFirst().getTokenHash());
        }

        @Test
        void shortlyAfterTheLastLink_sendsNoNewOne() throws Exception {
            User user = unconfirmed(EMAIL);
            String firstHash = confirmationTokensOf(user).getFirst().getTokenHash();

            resendConfirmation(EMAIL, PASSWORD).andExpect(status().isNoContent());

            List<EmailConfirmationToken> tokens = confirmationTokensOf(user);
            assertEquals(1, tokens.size());
            assertEquals(firstHash, tokens.getFirst().getTokenHash());
        }

        @Test
        void withWrongPassword_returns400AndKeepsTheLink() throws Exception {
            User user = unconfirmed(EMAIL);
            String firstHash = confirmationTokensOf(user).getFirst().getTokenHash();

            resendConfirmation(EMAIL, "wrong-password")
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(INVALID_CREDENTIALS));

            assertEquals(firstHash, confirmationTokensOf(user).getFirst().getTokenHash());
        }

        @Test
        void forAConfirmedAccount_returns204AndSendsNothing() throws Exception {
            User user = registered(EMAIL);

            resendConfirmation(EMAIL, PASSWORD).andExpect(status().isNoContent());

            assertTrue(confirmationTokensOf(user).isEmpty());
        }
    }

    @Nested
    class RequestPasswordReset {

        @Test
        void withKnownEmail_returns204AndStoresAToken() throws Exception {
            User user = registered(EMAIL);

            requestPasswordReset("Anna@Example.com")
                    .andExpect(status().isNoContent())
                    .andExpect(content().string(""));

            assertEquals(1, resetTokensOf(user).size());
        }

        @Test
        void requestedAgainShortlyAfter_keepsTheFirstLinkAndSendsNoMail() throws Exception {
            User user = registered(EMAIL);

            requestPasswordReset(EMAIL).andExpect(status().isNoContent());
            String firstHash = resetTokensOf(user).getFirst().getTokenHash();
            requestPasswordReset(EMAIL).andExpect(status().isNoContent());

            List<PasswordResetToken> tokens = resetTokensOf(user);
            assertEquals(1, tokens.size());
            assertEquals(firstHash, tokens.getFirst().getTokenHash());
        }

        @Test
        void requestedAgainAfterFiveMinutes_keepsOnlyTheNewestToken() throws Exception {
            User user = registered(EMAIL);
            // a link of 30 minutes that was sent 6 minutes ago
            storeResetToken(user, "older-link", minutesFromNow(24));
            String olderHash = resetTokensOf(user).getFirst().getTokenHash();

            requestPasswordReset(EMAIL).andExpect(status().isNoContent());

            List<PasswordResetToken> tokens = resetTokensOf(user);
            assertEquals(1, tokens.size());
            assertNotEquals(olderHash, tokens.getFirst().getTokenHash());
        }

        @Test
        void withUnknownEmail_returns204LikeForAKnownOne() throws Exception {
            requestPasswordReset("nobody@example.com")
                    .andExpect(status().isNoContent())
                    .andExpect(content().string(""));
        }

        @Test
        void withoutEmail_returns204() throws Exception {
            mockMvc.perform(post("/api/users/requestPasswordReset")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{}"))
                    .andExpect(status().isNoContent());
        }
    }

    @Nested
    class ResetPassword {

        @Test
        void withValidToken_returns204AndChangesThePassword() throws Exception {
            User user = registered(EMAIL);
            storeResetToken(user, "valid-token", minutesFromNow(30));

            resetPassword("valid-token", "new-password")
                    .andExpect(status().isNoContent())
                    .andExpect(content().string(""));

            login(EMAIL, "new-password").andExpect(status().isOk());
            login(EMAIL, PASSWORD).andExpect(status().isBadRequest());
        }

        @Test
        void logsTheAccountOutEverywhere() throws Exception {
            User user = registered(EMAIL);
            String loginFromBefore = bearer(user);
            String loginFromBeforeThatStaysLoggedIn = staysLoggedIn(user);
            storeResetToken(user, "valid-token", minutesFromNow(30));

            resetPassword("valid-token", "new-password").andExpect(status().isNoContent());

            mockMvc.perform(get("/api/users/permissions").header(HttpHeaders.AUTHORIZATION, loginFromBefore))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
            renewToken(loginFromBeforeThatStaysLoggedIn)
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));

            // logging in again works
            MvcResult result = login(EMAIL, "new-password").andExpect(status().isOk()).andReturn();
            mockMvc.perform(get("/api/users/permissions").header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenOf(result)))
                    .andExpect(status().isOk());
        }

        @Test
        void usingTheTokenASecondTime_returns400() throws Exception {
            User user = registered(EMAIL);
            storeResetToken(user, "valid-token", minutesFromNow(30));
            resetPassword("valid-token", "new-password").andExpect(status().isNoContent());

            resetPassword("valid-token", "another-password")
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(INVALID_LINK));
        }

        @Test
        void withUnknownToken_returns400() throws Exception {
            resetPassword("unknown-token", "new-password")
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(INVALID_LINK));
        }

        @Test
        void withExpiredToken_returns400AndKeepsThePassword() throws Exception {
            User user = registered(EMAIL);
            storeResetToken(user, "expired-token", minutesFromNow(-1));

            resetPassword("expired-token", "new-password")
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(INVALID_LINK));

            login(EMAIL, PASSWORD).andExpect(status().isOk());
        }

        @Test
        void withTooShortPassword_returns400AndKeepsTheTokenValid() throws Exception {
            User user = registered(EMAIL);
            storeResetToken(user, "valid-token", minutesFromNow(30));

            resetPassword("valid-token", "short")
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(PASSWORD_TOO_SHORT));

            resetPassword("valid-token", "new-password").andExpect(status().isNoContent());
        }

        @Test
        void withTooLongPassword_returns400AndKeepsTheTokenValid() throws Exception {
            User user = registered(EMAIL);
            storeResetToken(user, "valid-token", minutesFromNow(30));

            resetPassword("valid-token", "a".repeat(73))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(PASSWORD_TOO_LONG));

            resetPassword("valid-token", "new-password").andExpect(status().isNoContent());
        }

        @Test
        void withoutToken_returns400() throws Exception {
            mockMvc.perform(post("/api/users/resetPassword")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("password", "new-password"))))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(INVALID_LINK));
        }
    }

    @Nested
    class UpdateProfile {

        @Test
        void withoutLogin_returns401() throws Exception {
            mockMvc.perform(post("/api/users/updateProfile")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(nameBody("Anna", "New")))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
        }

        @Test
        void returnsTheUserWithTheNewName() throws Exception {
            User user = registered(EMAIL);

            mockMvc.perform(post("/api/users/updateProfile")
                            .header(HttpHeaders.AUTHORIZATION, bearer(user))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(nameBody("  Annabell ", " New ")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(user.getId()))
                    .andExpect(jsonPath("$.email").value(EMAIL))
                    // surrounding spaces are removed
                    .andExpect(jsonPath("$.firstname").value("Annabell"))
                    .andExpect(jsonPath("$.lastname").value("New"));

            login(EMAIL, PASSWORD).andExpect(jsonPath("$.user.firstname").value("Annabell"));
        }

        @Test
        void withEmptyFirstname_returns400() throws Exception {
            mockMvc.perform(post("/api/users/updateProfile")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(nameBody(" ", "New")))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(NAME_EMPTY));
        }

        @Test
        void withoutLastname_returns400() throws Exception {
            mockMvc.perform(post("/api/users/updateProfile")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("firstname", "Anna"))))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(NAME_EMPTY));
        }

        @Test
        void withTooLongName_returns400() throws Exception {
            mockMvc.perform(post("/api/users/updateProfile")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(nameBody("x".repeat(101), "New")))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(NAME_TOO_LONG));
        }
    }

    @Nested
    class ChangePassword {

        @Test
        void withoutLogin_returns401() throws Exception {
            mockMvc.perform(post("/api/users/changePassword")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(passwordsBody(PASSWORD, "new-password")))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
        }

        @Test
        void withTheRightPassword_returnsANewTokenAndChangesThePassword() throws Exception {
            User user = registered(EMAIL);

            MvcResult result = changePassword(bearer(user), PASSWORD, "new-password")
                    .andExpect(status().isOk())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$.token").isString())
                    .andExpect(jsonPath("$.user.id").value(user.getId()))
                    .andExpect(jsonPath("$.user.email").value(EMAIL))
                    .andExpect(jsonPath("$.user.firstname").value("Anna"))
                    .andExpect(jsonPath("$.user.lastname").value("Test"))
                    .andExpect(jsonPath("$.user.hashedPassword").doesNotExist())
                    .andReturn();

            // the new token keeps this device logged in
            mockMvc.perform(get("/api/users/permissions").header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenOf(result)))
                    .andExpect(status().isOk());
            login(EMAIL, "new-password").andExpect(status().isOk());
            login(EMAIL, PASSWORD).andExpect(status().isBadRequest());
        }

        @Test
        void logsTheAccountOutEverywhereElse() throws Exception {
            User user = registered(EMAIL);
            String otherDevice = staysLoggedIn(user);

            changePassword(bearer(user), PASSWORD, "new-password").andExpect(status().isOk());

            mockMvc.perform(get("/api/users/permissions").header(HttpHeaders.AUTHORIZATION, otherDevice))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
            renewToken(otherDevice)
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
        }

        @Test
        void theNewTokenLastsAsLongAsTheOneBefore() throws Exception {
            User user = registered(EMAIL);

            MvcResult shortLogin = changePassword(bearer(user), PASSWORD, "new-password")
                    .andExpect(status().isOk())
                    .andReturn();
            assertEquals(TWO_HOURS, lifetimeInSeconds(tokenOf(shortLogin)));

            User changed = inDatastore(() -> userRepository.getByEmail(EMAIL));
            MvcResult longLogin = changePassword(staysLoggedIn(changed), "new-password", "newer-password")
                    .andExpect(status().isOk())
                    .andReturn();
            assertEquals(THIRTY_DAYS, lifetimeInSeconds(tokenOf(longLogin)));
        }

        @Test
        void withWrongCurrentPassword_returns400AndKeepsThePassword() throws Exception {
            User user = registered(EMAIL);
            String bearer = bearer(user);

            changePassword(bearer, "wrong-password", "new-password")
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("Invalid password"));

            // nothing has changed: the token and the old password still work
            mockMvc.perform(get("/api/users/permissions").header(HttpHeaders.AUTHORIZATION, bearer))
                    .andExpect(status().isOk());
            login(EMAIL, PASSWORD).andExpect(status().isOk());
        }

        @Test
        void withoutCurrentPassword_returns400() throws Exception {
            User user = registered(EMAIL);

            mockMvc.perform(post("/api/users/changePassword")
                            .header(HttpHeaders.AUTHORIZATION, bearer(user))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("newPassword", "new-password"))))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("Invalid password"));
        }

        @Test
        void withTooShortNewPassword_returns400AndKeepsThePassword() throws Exception {
            User user = registered(EMAIL);

            changePassword(bearer(user), PASSWORD, "short")
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(PASSWORD_TOO_SHORT));

            login(EMAIL, PASSWORD).andExpect(status().isOk());
        }

        @Test
        void withTooLongNewPassword_returns400AndKeepsThePassword() throws Exception {
            User user = registered(EMAIL);

            changePassword(bearer(user), PASSWORD, "a".repeat(73))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(PASSWORD_TOO_LONG));

            login(EMAIL, PASSWORD).andExpect(status().isOk());
        }

        @Test
        void removesResetLinksThatAreStillOpen() throws Exception {
            User user = registered(EMAIL);
            storeResetToken(user, "open-link", minutesFromNow(30));

            changePassword(bearer(user), PASSWORD, "new-password").andExpect(status().isOk());

            assertEquals(0, resetTokensOf(user).size());
            resetPassword("open-link", "another-password")
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(INVALID_LINK));
        }

        @Test
        void afterFiveAttemptsInAMinute_returns429() throws Exception {
            User user = registered(EMAIL);
            String bearer = bearer(user);
            for (int attempt = 1; attempt <= 5; attempt++) {
                changePassword(bearer, "wrong-password", "new-password").andExpect(status().isBadRequest());
            }

            // even the right password is rejected now
            changePassword(bearer, PASSWORD, "new-password")
                    .andExpect(status().isTooManyRequests())
                    .andExpect(jsonPath("$.message").value("Too many attempts, please try again in a minute."));
        }
    }

    @Nested
    class DeleteAccount {

        @Test
        void withoutLogin_returns401() throws Exception {
            mockMvc.perform(post("/api/users/deleteAccount")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("password", PASSWORD))))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
        }

        @Test
        void withTheRightPassword_returns204AndRemovesTheAccount() throws Exception {
            User user = registered(EMAIL);
            String bearer = bearer(user);

            mockMvc.perform(post("/api/users/deleteAccount")
                            .header(HttpHeaders.AUTHORIZATION, bearer)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("password", PASSWORD))))
                    .andExpect(status().isNoContent())
                    .andExpect(content().string(""));

            // the old token is worthless and logging in is no longer possible
            mockMvc.perform(get("/api/users/permissions").header(HttpHeaders.AUTHORIZATION, bearer))
                    .andExpect(status().isUnauthorized());
            login(EMAIL, PASSWORD)
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(INVALID_CREDENTIALS));
        }

        @Test
        void withWrongPassword_returns400AndKeepsTheAccount() throws Exception {
            User user = registered(EMAIL);

            mockMvc.perform(post("/api/users/deleteAccount")
                            .header(HttpHeaders.AUTHORIZATION, bearer(user))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("password", "wrong-password"))))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("Invalid password"));

            login(EMAIL, PASSWORD).andExpect(status().isOk());
        }

        @Test
        void withoutPassword_returns400() throws Exception {
            User user = registered(EMAIL);

            mockMvc.perform(post("/api/users/deleteAccount")
                            .header(HttpHeaders.AUTHORIZATION, bearer(user))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("Invalid password"));
        }

        @Test
        void asAdmin_returns400AndKeepsTheAccount() throws Exception {
            User user = registered(EMAIL);
            inDatastore(() -> {
                userRepository.grantAdminRole(userRepository.getByEmail(EMAIL));
                return null;
            });

            mockMvc.perform(post("/api/users/deleteAccount")
                            .header(HttpHeaders.AUTHORIZATION, bearer(user))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("password", PASSWORD))))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("Admin accounts cannot be deleted"));

            login(EMAIL, PASSWORD).andExpect(status().isOk());
        }

        @Test
        void afterFiveAttemptsInAMinute_returns429AndKeepsTheAccount() throws Exception {
            User user = registered(EMAIL);
            String bearer = bearer(user);
            for (int attempt = 1; attempt <= 5; attempt++) {
                deleteAccount(bearer, "wrong-password").andExpect(status().isBadRequest());
            }

            // even the right password is rejected now
            deleteAccount(bearer, PASSWORD)
                    .andExpect(status().isTooManyRequests())
                    .andExpect(jsonPath("$.message").value("Too many attempts, please try again in a minute."));
            assertNotNull(inDatastore(() -> userRepository.getByEmail(EMAIL)));
        }

        @Test
        void tokenOfTheDeletedAccount_isNotValidForANewAccountWithTheSameEmail() throws Exception {
            String oldBearer = bearer(registered(EMAIL));
            deleteAccount(oldBearer, PASSWORD).andExpect(status().isNoContent());

            registered(EMAIL);

            mockMvc.perform(get("/api/users/permissions").header(HttpHeaders.AUTHORIZATION, oldBearer))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
        }

        private ResultActions deleteAccount(String bearer, String password) throws Exception {
            return mockMvc.perform(post("/api/users/deleteAccount")
                    .header(HttpHeaders.AUTHORIZATION, bearer)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(json(Map.of("password", password))));
        }
    }

    @Nested
    class GetPermissions {

        @Test
        void withoutLogin_returns401() throws Exception {
            mockMvc.perform(get("/api/users/permissions"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
        }

        @Test
        void withoutRoles_returnsAnEmptyList() throws Exception {
            mockMvc.perform(get("/api/users/permissions")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith()))
                    .andExpect(status().isOk())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$", hasSize(0)));
        }

        @Test
        void returnsThePermissionsOfAllRolesOfTheUser() throws Exception {
            User user = userWith(Permission.MANAGE_RECIPES);
            Role managers = storedRole("Managers", Permission.MANAGE_USERS);
            giveRoles(user, user.getRoleIds().iterator().next(), managers.getId());

            mockMvc.perform(get("/api/users/permissions")
                            .header(HttpHeaders.AUTHORIZATION, bearer(user)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$", containsInAnyOrder("MANAGE_RECIPES", "MANAGE_USERS")));
        }

        @Test
        void asAdmin_returnsAllPermissions() throws Exception {
            mockMvc.perform(get("/api/users/permissions")
                            .header(HttpHeaders.AUTHORIZATION, bearer(adminUser())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$", containsInAnyOrder("MANAGE_RECIPES", "MANAGE_TRAVEL", "MANAGE_USERS", "EXPORT_DATA", "MANAGE_FEEDBACK", "VIEW_STATS")));
        }
    }

    @Nested
    class ListUsers {

        @Test
        void withoutLogin_returns401() throws Exception {
            mockMvc.perform(get("/api/users/list"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
        }

        @Test
        void withoutPermission_returns403() throws Exception {
            mockMvc.perform(get("/api/users/list")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_RECIPES)))
                    .andExpect(status().isForbidden())
                    .andExpect(content().string(MISSING_PERMISSION));
        }

        @Test
        void withPermission_returnsAllUsersWithTheirRolesSortedByEmail() throws Exception {
            registered("berta@example.com");
            User anna = registered(EMAIL);
            // registered by the test support as "user<number>@example.com", so sorted last
            User manager = userWith(Permission.MANAGE_USERS);

            mockMvc.perform(get("/api/users/list")
                            .header(HttpHeaders.AUTHORIZATION, bearer(manager)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$", hasSize(3)))
                    .andExpect(jsonPath("$[0].id").value(anna.getId()))
                    .andExpect(jsonPath("$[0].email").value(EMAIL))
                    .andExpect(jsonPath("$[0].firstname").value("Anna"))
                    .andExpect(jsonPath("$[0].lastname").value("Test"))
                    .andExpect(jsonPath("$[0].roleIds", hasSize(0)))
                    .andExpect(jsonPath("$[0].hashedPassword").doesNotExist())
                    .andExpect(jsonPath("$[1].email").value("berta@example.com"))
                    .andExpect(jsonPath("$[2].email").value(manager.getEmail()))
                    .andExpect(jsonPath("$[2].roleIds", hasSize(1)))
                    .andExpect(jsonPath("$[2].roleIds[0]").value(manager.getRoleIds().iterator().next()));
        }
    }

    @Nested
    class SetRoles {

        @Test
        void withoutLogin_returns401() throws Exception {
            mockMvc.perform(post("/api/users/setRoles")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(rolesBody(EMAIL)))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
        }

        @Test
        void withoutPermission_returns403AndChangesNothing() throws Exception {
            registered(EMAIL);
            Role cooks = storedRole("Cooks", Permission.MANAGE_RECIPES);

            mockMvc.perform(post("/api/users/setRoles")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_RECIPES))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(rolesBody(EMAIL, cooks.getId())))
                    .andExpect(status().isForbidden())
                    .andExpect(content().string(MISSING_PERMISSION));

            assertEquals(0, inDatastore(() -> userRepository.getByEmail(EMAIL)).getRoleIds().size());
        }

        @Test
        void withPermission_returnsTheUserWithTheNewRoles() throws Exception {
            User user = registered(EMAIL);
            Role cooks = storedRole("Cooks", Permission.MANAGE_RECIPES);

            mockMvc.perform(post("/api/users/setRoles")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_USERS))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(rolesBody("Anna@Example.com", cooks.getId())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(user.getId()))
                    .andExpect(jsonPath("$.email").value(EMAIL))
                    .andExpect(jsonPath("$.roleIds", hasSize(1)))
                    .andExpect(jsonPath("$.roleIds[0]").value(cooks.getId()));

            // the user has the permissions of the role right away
            mockMvc.perform(get("/api/users/permissions").header(HttpHeaders.AUTHORIZATION, bearer(user)))
                    .andExpect(jsonPath("$", containsInAnyOrder("MANAGE_RECIPES")));
        }

        @Test
        void withoutRoles_takesAllRolesFromTheUser() throws Exception {
            User cook = userWith(Permission.MANAGE_RECIPES);

            mockMvc.perform(post("/api/users/setRoles")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_USERS))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(rolesBody(cook.getEmail())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.roleIds", hasSize(0)));

            mockMvc.perform(get("/api/users/permissions").header(HttpHeaders.AUTHORIZATION, bearer(cook)))
                    .andExpect(jsonPath("$", hasSize(0)));
        }

        @Test
        void withUnknownUser_returns404() throws Exception {
            mockMvc.perform(post("/api/users/setRoles")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_USERS))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(rolesBody("nobody@example.com")))
                    .andExpect(status().isNotFound())
                    .andExpect(content().string("User with email nobody@example.com not found"));
        }

        @Test
        void withUnknownRole_returns400() throws Exception {
            registered(EMAIL);

            mockMvc.perform(post("/api/users/setRoles")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_USERS))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(rolesBody(EMAIL, 999L)))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("Unknown role"));
        }

        @Test
        void takingAwayTheOwnPermissionToManageUsers_returns400() throws Exception {
            User manager = userWith(Permission.MANAGE_USERS);

            mockMvc.perform(post("/api/users/setRoles")
                            .header(HttpHeaders.AUTHORIZATION, bearer(manager))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(rolesBody(manager.getEmail())))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(LOCKOUT));
        }

        @Test
        void withoutEmail_returns400() throws Exception {
            mockMvc.perform(post("/api/users/setRoles")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_USERS))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("roleIds", List.of()))))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("Email must not be empty"));
        }

        @Test
        void nonAdminChangingRolesOfAnAdmin_returns403() throws Exception {
            User admin = adminUser();

            mockMvc.perform(post("/api/users/setRoles")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_USERS))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(rolesBody(admin.getEmail())))
                    .andExpect(status().isForbidden())
                    .andExpect(content().string("Only admins can change roles of admin accounts"));

            assertTrue(inDatastore(() -> roleRepository.hasAdminRole(userRepository.getByEmail(admin.getEmail()))));
        }

        @Test
        void nonAdminAssigningSystemAdminRole_returns403() throws Exception {
            Role adminRole = inDatastore(() -> roleRepository.ensureAdminRole());
            User manager = userWith(Permission.MANAGE_USERS);
            User other = registered(EMAIL);

            // neither to themselves nor to another user
            for (String targetEmail : List.of(manager.getEmail(), other.getEmail())) {
                mockMvc.perform(post("/api/users/setRoles")
                                .header(HttpHeaders.AUTHORIZATION, bearer(manager))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(rolesBody(targetEmail, adminRole.getId())))
                        .andExpect(status().isForbidden())
                        .andExpect(content().string("Only admins can assign the system admin role"));
            }

            assertFalse(inDatastore(() -> roleRepository.hasAdminRole(userRepository.getByEmail(manager.getEmail()))));
            assertFalse(inDatastore(() -> roleRepository.hasAdminRole(userRepository.getByEmail(other.getEmail()))));
        }

        @Test
        void adminCanAssignAndRemoveSystemAdminRoleOnOtherUsers() throws Exception {
            User admin = adminUser();
            Role adminRole = inDatastore(() -> roleRepository.ensureAdminRole());
            User other = registered(EMAIL);

            mockMvc.perform(post("/api/users/setRoles")
                            .header(HttpHeaders.AUTHORIZATION, bearer(admin))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(rolesBody(other.getEmail(), adminRole.getId())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.roleIds[0]").value(adminRole.getId()));

            mockMvc.perform(post("/api/users/setRoles")
                            .header(HttpHeaders.AUTHORIZATION, bearer(admin))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(rolesBody(other.getEmail())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.roleIds", hasSize(0)));
        }
    }

    @Nested
    class DeleteUser {

        @Test
        void withoutLogin_returns401() throws Exception {
            User user = registered(EMAIL);

            mockMvc.perform(post("/api/users/delete").param("id", String.valueOf(user.getId())))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
        }

        @Test
        void withoutPermission_returns403AndKeepsTheUser() throws Exception {
            User user = registered(EMAIL);

            deleteUser(bearerWith(Permission.MANAGE_RECIPES), user.getId())
                    .andExpect(status().isForbidden())
                    .andExpect(content().string(MISSING_PERMISSION));

            login(EMAIL, PASSWORD).andExpect(status().isOk());
        }

        @Test
        void withPermission_returns204AndRemovesTheUser() throws Exception {
            User user = registered(EMAIL);
            String bearer = bearer(user);

            deleteUser(bearerWith(Permission.MANAGE_USERS), user.getId())
                    .andExpect(status().isNoContent())
                    .andExpect(content().string(""));

            // their token is worthless and logging in is no longer possible
            mockMvc.perform(get("/api/users/permissions").header(HttpHeaders.AUTHORIZATION, bearer))
                    .andExpect(status().isUnauthorized());
            login(EMAIL, PASSWORD)
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(INVALID_CREDENTIALS));
        }

        @Test
        void withUnknownId_returns404() throws Exception {
            deleteUser(bearerWith(Permission.MANAGE_USERS), 999_999L)
                    .andExpect(status().isNotFound())
                    .andExpect(content().string("User with id 999999 not found"));
        }

        @Test
        void ownAccount_returns400AndKeepsIt() throws Exception {
            User manager = userWith(Permission.MANAGE_USERS);

            deleteUser(bearer(manager), manager.getId())
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("You can only delete your own account in your profile"));

            assertNotNull(inDatastore(() -> userRepository.getById(manager.getId())));
        }

        @Test
        void adminAccount_returns400AndKeepsIt() throws Exception {
            User admin = adminUser();

            deleteUser(bearerWith(Permission.MANAGE_USERS), admin.getId())
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("Admin accounts cannot be deleted"));

            assertNotNull(inDatastore(() -> userRepository.getById(admin.getId())));
        }

        private ResultActions deleteUser(String bearer, Long id) throws Exception {
            return mockMvc.perform(post("/api/users/delete")
                    .header(HttpHeaders.AUTHORIZATION, bearer)
                    .param("id", String.valueOf(id)));
        }
    }

    private User registered(String email) {
        RegisterRequest request = new RegisterRequest(email, UserControllerTest.PASSWORD, "Anna", "Test");
        return inDatastore(() -> userRepository.confirmEmail(userRepository.register(request)));
    }

    private User unconfirmed(String email) {
        RegisterRequest request = new RegisterRequest(email, UserControllerTest.PASSWORD, "Anna", "Test");
        return inDatastore(() -> emailConfirmationRepository.register(request));
    }

    private void giveRoles(User user, Long... roleIds) {
        inDatastore(() -> {
            User stored = userRepository.getByEmail(user.getEmail());
            stored.getRoleIds().addAll(List.of(roleIds));
            return userRepository.save(stored);
        });
    }

    private String registerBody(String email, String password) throws Exception {
        return registerBody(email, "Anna", "Test", password);
    }

    private String registerBody(String email, String firstname, String lastname) throws Exception {
        return registerBody(email, firstname, lastname, PASSWORD);
    }

    private String registerBody(String email, String firstname, String lastname, String password) throws Exception {
        return json(Map.of("email", email, "password", password, "firstname", firstname, "lastname", lastname));
    }

    /** A valid email address with exactly the given length. */
    private static String emailOfLength(int length) {
        String domain = "@example.com";
        return "a".repeat(length - domain.length()) + domain;
    }

    private ResultActions register(String email, String password) throws Exception {
        return mockMvc.perform(post("/api/users/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(registerBody(email, password)));
    }

    private String nameBody(String firstname, String lastname) throws Exception {
        return json(Map.of("firstname", firstname, "lastname", lastname));
    }

    private String passwordsBody(String currentPassword, String newPassword) throws Exception {
        return json(Map.of("currentPassword", currentPassword, "newPassword", newPassword));
    }

    private ResultActions changePassword(String authorization, String currentPassword, String newPassword) throws Exception {
        return mockMvc.perform(post("/api/users/changePassword")
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .contentType(MediaType.APPLICATION_JSON)
                .content(passwordsBody(currentPassword, newPassword)));
    }

    private String rolesBody(String email, Long... roleIds) throws Exception {
        return json(Map.of("email", email, "roleIds", List.of(roleIds)));
    }

    private ResultActions login(String email, String password) throws Exception {
        return mockMvc.perform(post("/api/users/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(Map.of("email", email, "password", password))));
    }

    /** Logs in the way Cloud Run passes a request on: with the client address in X-Forwarded-For. */
    private ResultActions loginFrom(String forwardedFor, String password) throws Exception {
        return mockMvc.perform(post("/api/users/login")
                .header("X-Forwarded-For", forwardedFor)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(Map.of("email", UserControllerTest.EMAIL, "password", password))));
    }

    /** Logs in under another spelling of the login address. */
    private ResultActions loginAt(String address, String password) throws Exception {
        return mockMvc.perform(post(URI.create(address))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(Map.of("email", UserControllerTest.EMAIL, "password", password))));
    }

    /** Authorization header of a login with "Angemeldet bleiben". */
    private String staysLoggedIn(User user) {
        return "Bearer " + jwtService.generateToken(user, true);
    }

    /**
     * Authorization header of a login with "Angemeldet bleiben" that ended a minute ago. Otherwise like a real
     * token: signed with the backend's key and with the current token version, so only the time makes it invalid.
     */
    private String expired(User user) {
        SecretKey key = (SecretKey) ReflectionTestUtils.getField(jwtService, "key");
        return "Bearer " + Jwts.builder()
                .subject(String.valueOf(user.getId()))
                .claim("ver", user.getTokenVersion())
                .claim("remember", true)
                .issuedAt(minutesFromNow(-31 * 24 * 60))
                .expiration(minutesFromNow(-1))
                .signWith(key)
                .compact();
    }

    private ResultActions renewToken(String authorization) throws Exception {
        return mockMvc.perform(post("/api/users/renewToken").header(HttpHeaders.AUTHORIZATION, authorization));
    }

    private String tokenOf(MvcResult loginResult) throws Exception {
        return objectMapper.readTree(loginResult.getResponse().getContentAsString()).get("token").asString();
    }

    /** Seconds between "issued at" and "expires" in the payload of a token. */
    private long lifetimeInSeconds(String token) {
        JsonNode payload = objectMapper.readTree(Base64.getUrlDecoder().decode(token.split("\\.")[1]));
        return payload.get("exp").asLong() - payload.get("iat").asLong();
    }

    private ResultActions requestPasswordReset(String email) throws Exception {
        return mockMvc.perform(post("/api/users/requestPasswordReset")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(Map.of("email", email))));
    }

    private ResultActions resetPassword(String token, String password) throws Exception {
        return mockMvc.perform(post("/api/users/resetPassword")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(Map.of("token", token, "password", password))));
    }

    private ResultActions confirmEmail(String token) throws Exception {
        return mockMvc.perform(post("/api/users/confirmEmail")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(Map.of("token", token))));
    }

    private ResultActions resendConfirmation(String email, String password) throws Exception {
        return mockMvc.perform(post("/api/users/resendConfirmation")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(Map.of("email", email, "password", password))));
    }

    /** Replaces the user's confirmation link by one sent six minutes ago, longer than MailLinks.RESEND_AFTER. */
    private void linkSentSixMinutesAgo(User user) throws Exception {
        inDatastore(() -> {
            new EmailConfirmationTokenDAO().deleteByUserId(user.getId());
            return null;
        });
        long sixMinutes = 6 * 60_000L;
        storeConfirmationToken(user, "older-link",
                new Date(System.currentTimeMillis() + EmailConfirmationRepository.VALIDITY.toMillis() - sixMinutes));
    }

    private List<EmailConfirmationToken> confirmationTokensOf(User user) {
        return inDatastore(() -> new EmailConfirmationTokenDAO().getByUserId(user.getId()));
    }

    /** Like storeResetToken: the database holds the hash of a token the test knows. */
    private void storeConfirmationToken(User user, String token, Date expiresAt) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
        String hash = HexFormat.of().formatHex(digest);
        inDatastore(() -> new EmailConfirmationTokenDAO().save(new EmailConfirmationToken(hash, user.getId(), expiresAt)));
    }

    private static Date daysFromNow(int days) {
        return new Date(System.currentTimeMillis() + days * 24 * 60 * 60_000L);
    }

    private List<PasswordResetToken> resetTokensOf(User user) {
        return inDatastore(() -> new PasswordResetTokenDAO().getByUserId(user.getId()));
    }

    /**
     * The real token only exists in the reset mail, the database holds its SHA-256 hash.
     * So a test stores the hash of a token it knows.
     */
    private void storeResetToken(User user, String token, Date expiresAt) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
        String hash = HexFormat.of().formatHex(digest);
        inDatastore(() -> new PasswordResetTokenDAO().save(new PasswordResetToken(hash, user.getId(), expiresAt)));
    }

    private static Date minutesFromNow(int minutes) {
        return new Date(System.currentTimeMillis() + minutes * 60_000L);
    }
}
