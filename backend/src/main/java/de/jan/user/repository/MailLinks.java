package de.jan.user.repository;

import de.jan.exceptions.EntityStateException;
import de.jan.user.MailLinkToken;
import de.jan.user.MailLinkTokenDAO;
import de.jan.user.User;

import java.time.Duration;
import java.util.Date;
import java.util.List;
import java.util.Optional;

class MailLinks<T extends MailLinkToken> {

    interface TokenFactory<T> {
        T create(String tokenHash, Long userId, Date expiresAt);
    }

    static final Duration RESEND_AFTER = Duration.ofMinutes(5);

    private final MailLinkTokenDAO<T> tokenDAO;
    private final TokenFactory<T> factory;
    private final Duration validity;
    private final String invalidLink;
    private final UserRepository userRepository;

    MailLinks(MailLinkTokenDAO<T> tokenDAO, TokenFactory<T> factory, Duration validity, String invalidLink,
              UserRepository userRepository) {
        this.tokenDAO = tokenDAO;
        this.factory = factory;
        this.validity = validity;
        this.invalidLink = invalidLink;
        this.userRepository = userRepository;
    }

    /**
     * Issues a new link for the user. Empty if the last one is younger than RESEND_AFTER: then it stays valid
     * and no new mail is sent.
     */
    Optional<String> issue(User user) {
        long issuedAfter = System.currentTimeMillis() - RESEND_AFTER.toMillis();
        boolean recent = tokenDAO.getByUserId(user.getId()).stream()
                .anyMatch(open -> open.getExpiresAt().getTime() - validity.toMillis() > issuedAfter);
        if (recent) {
            return Optional.empty();
        }
        tokenDAO.deleteByUserId(user.getId());
        OneTimeToken token = new OneTimeToken();
        Date expiresAt = new Date(System.currentTimeMillis() + validity.toMillis());
        tokenDAO.save(factory.create(token.hash(), user.getId(), expiresAt));
        return Optional.of(token.token());
    }

    /**
     * The user of a valid link.
     * The link stays valid until deleteOf, so a failed action doesn't use it up.
     */
    User redeem(String token) {
        if (token == null || token.isBlank()) {
            throw new EntityStateException(invalidLink);
        }
        List<T> matches = tokenDAO.getByTokenHash(new OneTimeToken(token).hash());
        if (matches.isEmpty()) {
            throw new EntityStateException(invalidLink);
        }
        T found = matches.getFirst();
        User user = userRepository.getById(found.getUserId());
        if (found.isExpired() || user == null) {
            tokenDAO.delete(found);
            throw new EntityStateException(invalidLink);
        }
        return user;
    }

    void deleteOf(User user) {
        tokenDAO.deleteByUserId(user.getId());
    }
}
