package de.jan.user;

import de.jan.objectify.BaseDAO;

public class UserEmailDAO extends BaseDAO<UserEmail, String> {

    public UserEmailDAO() {
        super(UserEmail.class);
    }
}
