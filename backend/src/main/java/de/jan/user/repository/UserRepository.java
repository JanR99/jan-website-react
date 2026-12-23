package de.jan.user.repository;

import de.jan.controller.requests.LoginRequest;
import de.jan.controller.requests.RegisterRequest;
import de.jan.exceptions.EntityNotFoundException;
import de.jan.exceptions.EntityStateException;
import de.jan.exceptions.UnauthorizedException;
import de.jan.objectify.BaseDAO;
import de.jan.role.Permission;
import de.jan.role.Role;
import de.jan.role.repository.RoleRepository;
import de.jan.user.*;
import de.jan.util.TextRules;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.Predicate;
import java.util.regex.Pattern;

@Component
public class UserRepository {

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+$");
    private static final int PASSWORD_MIN_LENGTH = 8;
    private static final int PASSWORD_MAX_BYTES = 72;
    private static final int NAME_MAX_LENGTH = 100;
    private static final int EMAIL_MAX_LENGTH = 254;
    public static final String NOT_CONFIRMED = "Email address not confirmed";

    private final UserDAO userDAO;
    private final UserEmailDAO userEmailDAO;
    private final PasswordResetTokenDAO passwordResetTokenDAO;
    private final EmailConfirmationTokenDAO confirmationTokenDAO;
    private final PasswordEncoder passwordEncoder;
    private final RoleRepository roleRepository;
    /** whatever else keeps data of a user, deleted with the account */
    private final List<UserDataOwner> userDataOwners;

    public UserRepository(PasswordEncoder passwordEncoder, RoleRepository roleRepository,
                          List<UserDataOwner> userDataOwners) {
        this.userDAO = new UserDAO();
        this.userEmailDAO = new UserEmailDAO();
        this.passwordResetTokenDAO = new PasswordResetTokenDAO();
        this.confirmationTokenDAO = new EmailConfirmationTokenDAO();
        this.passwordEncoder = passwordEncoder;
        this.roleRepository = roleRepository;
        this.userDataOwners = userDataOwners;
    }

    private static String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    public User register(RegisterRequest req) {
        if (req.email() == null || !EMAIL_PATTERN.matcher(req.email()).matches()) {
            throw new EntityStateException("Invalid email address format");
        }
        TextRules.requireMaxLength(req.email(), "Email", EMAIL_MAX_LENGTH);

        String firstname = validateName(req.firstname());
        String lastname = validateName(req.lastname());

        validatePassword(req.password());

        String email = normalizeEmail(req.email());

        User existing = getByEmail(email);
        if (existing != null && existing.isEmailConfirmed()) {
            throw new EntityStateException("User with this email already exists");
        }
        String hashedPassword = passwordEncoder.encode(req.password());
        Long existingId = existing != null ? existing.getId() : null;
        return BaseDAO.transact(() -> {
            UserEmail reservation = userEmailDAO.get(email);
            User target = null;
            if (reservation != null) {
                target = userDAO.get(reservation.getUserId());
            } else if (existingId != null) {
                target = userDAO.get(existingId);
            }
            if (target != null && target.isEmailConfirmed()) {
                throw new EntityStateException("User with this email already exists");
            }
            // an account that was never confirmed doesn't keep the address: registering again starts it anew
            User user = target != null ? target : new User(email, hashedPassword, firstname, lastname);
            user.setFirstname(firstname);
            user.setLastname(lastname);
            user.setHashedPassword(hashedPassword);
            user.setUnconfirmedSince(new Date());
            User saved = userDAO.save(user);
            if (reservation == null || !saved.getId().equals(reservation.getUserId())) {
                userEmailDAO.save(new UserEmail(email, saved.getId()));
            }
            return saved;
        });
    }

    public User checkCredentials(LoginRequest request) {
        if (request.email() == null || request.password() == null) {
            throw new EntityStateException("Email or password is null");
        }
        User user = getByEmail(request.email());
        if (user == null || !passwordEncoder.matches(request.password(), user.getHashedPassword())) {
            throw new EntityStateException("Invalid credentials");
        }
        return user;
    }

    public User login(LoginRequest request) {
        User user = checkCredentials(request);
        if (!user.isEmailConfirmed()) {
            throw new UnauthorizedException(NOT_CONFIRMED);
        }
        return user;
    }

    public User confirmEmail(User user) {
        return updateExistingUser(user.getId(), existing -> {
            if (existing.isEmailConfirmed()) {
                return false;
            }
            existing.setUnconfirmedSince(null);
            return true;
        });
    }

    public List<User> getUnconfirmedSince(Date before) {
        return userDAO.getUnconfirmedSince(before).stream().filter(user -> !user.isEmailConfirmed()).toList();
    }

    public void deleteUnconfirmed(User user) {
        User current = getById(user.getId());
        if (current != null && !current.isEmailConfirmed()) {
            delete(current);
        }
    }

    public User changePassword(User user, String newPassword) {
        validatePassword(newPassword);
        String hashedPassword = passwordEncoder.encode(newPassword);
        return updateExistingUser(user.getId(), existing -> {
            existing.setHashedPassword(hashedPassword);
            // logs the account out everywhere, see User.tokenVersion
            existing.setTokenVersion(existing.getTokenVersion() + 1);
            return true;
        });
    }

    /**
     * Changes the password of a logged-in user after re-checking the current one.
     * Reset links that are still open stop working, as they do after a reset.
     */
    public User changeOwnPassword(User user, String currentPassword, String newPassword) {
        if (currentPassword == null || !passwordEncoder.matches(currentPassword, user.getHashedPassword())) {
            throw new EntityStateException("Invalid password");
        }
        User updated = changePassword(user, newPassword);
        passwordResetTokenDAO.deleteByUserId(user.getId());
        return updated;
    }

    public User updateName(User user, String firstname, String lastname) {
        String validFirstname = validateName(firstname);
        String validLastname = validateName(lastname);
        return updateExistingUser(user.getId(), existing -> {
            existing.setFirstname(validFirstname);
            existing.setLastname(validLastname);
            return true;
        });
    }

    /**
     * Deletes the account after re-checking the password. Admin accounts can't be deleted,
     * the bootstrap admin would otherwise just be recreated on the next start.
     */
    public void deleteAccount(User user, String password) {
        if (password == null || !passwordEncoder.matches(password, user.getHashedPassword())) {
            throw new EntityStateException("Invalid password");
        }
        if (roleRepository.hasAdminRole(user)) {
            throw new EntityStateException("Admin accounts cannot be deleted");
        }

        delete(user);
    }

    /**
     * Deletes another user's account, from the user management. Admin accounts are protected like with
     * deleteAccount, and the own account can only be deleted in the profile, with the password.
     */
    public void deleteUser(User caller, Long targetId) {
        User target = getById(targetId);
        if (target == null) {
            throw new EntityNotFoundException("User with id " + targetId + " not found");
        }
        if (target.getId().equals(caller.getId())) {
            throw new EntityStateException("You can only delete your own account in your profile");
        }
        if (roleRepository.hasAdminRole(target)) {
            throw new EntityStateException("Admin accounts cannot be deleted");
        }

        delete(target);
    }

    private void delete(User user) {
        passwordResetTokenDAO.deleteByUserId(user.getId());
        confirmationTokenDAO.deleteByUserId(user.getId());
        userDataOwners.forEach(owner -> owner.deleteDataOf(user));
        String email = user.getEmail() == null ? null : normalizeEmail(user.getEmail());
        BaseDAO.transact(() -> {
            if (email != null) {
                UserEmail reservation = userEmailDAO.get(email);
                if (reservation != null && user.getId().equals(reservation.getUserId())) {
                    userEmailDAO.delete(reservation);
                }
            }
            userDAO.delete(user);
            return null;
        });
    }

    private User updateExistingUser(Long id, Predicate<User> change) {
        User updated = userDAO.updateIfPresent(id, change);
        if (updated == null) {
            throw new EntityNotFoundException("User with id " + id + " not found");
        }
        return updated;
    }

    private static String validateName(String name) {
        String trimmed = name == null ? "" : name.trim();
        TextRules.require(trimmed, "First- and Surname", NAME_MAX_LENGTH);
        return trimmed;
    }

    private static void validatePassword(String password) {
        if (password == null || password.length() < PASSWORD_MIN_LENGTH) {
            throw new EntityStateException("Invalid password: passwords need to be at least " + PASSWORD_MIN_LENGTH + " characters long");
        }
        // Bcrypt rejects passwords longer than 72 UTF-8 bytes
        if (password.getBytes(StandardCharsets.UTF_8).length > PASSWORD_MAX_BYTES) {
            throw new EntityStateException("Invalid password: passwords can be at most " + PASSWORD_MAX_BYTES + " bytes long");
        }
    }

    public List<User> getAll() {
        return userDAO.getAll().stream()
                .sorted(Comparator.comparing(User::getEmail))
                .toList();
    }

    /**
     * Replaces the roles of a user. Only admins may change roles of admin accounts or assign the system admin role,
     * and nobody can take away their own MANAGE_USERS permission, so there is always someone left who can manage users.
     */
    public User setRoles(User caller, String targetEmail, Set<Long> roleIds) {
        if (targetEmail == null || targetEmail.isBlank()) {
            throw new EntityStateException("Email must not be empty");
        }
        User target = getByEmail(targetEmail);
        if (target == null) {
            throw new EntityNotFoundException("User with email " + targetEmail + " not found");
        }
        Set<Long> validated = roleRepository.validateRoleIds(roleIds);
        boolean callerIsAdmin = roleRepository.hasAdminRole(caller);
        if (!callerIsAdmin && roleRepository.hasAdminRole(target)) {
            throw new UnauthorizedException("Only admins can change roles of admin accounts");
        }
        if (!callerIsAdmin && roleRepository.containsSystemRole(validated)) {
            throw new UnauthorizedException("Only admins can assign the system admin role");
        }
        if (target.getId().equals(caller.getId())
                && !roleRepository.permissionsOf(validated).contains(Permission.MANAGE_USERS)) {
            throw new EntityStateException("You cannot take away your own permission to manage users");
        }
        return updateExistingUser(target.getId(), existing -> {
            existing.setRoleIds(validated);
            return true;
        });
    }

    public void grantAdminRole(User user) {
        Role admin = roleRepository.ensureAdminRole();
        if (user.getRoleIds().contains(admin.getId())) {
            return;
        }
        updateExistingUser(user.getId(), existing -> existing.getRoleIds().add(admin.getId()));
    }

    public User save(User user) {
        if (user.getEmail() == null || user.getHashedPassword() == null) {
            throw new EntityStateException("Email or password is null");
        }
        return userDAO.save(user);
    }

    public User getById(Long id) {
        return id == null ? null : userDAO.get(id);
    }

    public User getByEmail(String email) {
        List<User> users = userDAO.getByEmail(normalizeEmail(email));
        return users.isEmpty() ? null : users.getFirst();
    }
}