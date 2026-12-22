package de.jan.user;

import com.googlecode.objectify.annotation.Entity;
import com.googlecode.objectify.annotation.Id;
import de.jan.objectify.DatastoreEntity;

/**
 * Reserves one normalized email address for a user account so two registrations
 * for the same address cannot create duplicate users at the same time.
 */
@Entity
public class UserEmail implements DatastoreEntity {

    @Id
    private String email;

    private Long userId;

    @SuppressWarnings("unused")
    public UserEmail() {
    }

    public UserEmail(String email, Long userId) {
        this.email = email;
        this.userId = userId;
    }

    public String getEmail() {
        return email;
    }

    public Long getUserId() {
        return userId;
    }

    public void setUserId(Long userId) {
        this.userId = userId;
    }
}
