package de.jan.objectify;

import com.google.cloud.datastore.DatastoreException;
import com.googlecode.objectify.Key;
import com.googlecode.objectify.ObjectifyService;
import com.googlecode.objectify.cmd.Query;
import de.jan.exceptions.EntityNotFoundException;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.Consumer;
import java.util.function.Predicate;
import java.util.function.Supplier;

import static com.googlecode.objectify.ObjectifyService.ofy;

/**
 * The only place that talks to Objectify; DAOs use these methods and Filter instead of ofy().
 *
 * @param <T>  entity type
 * @param <ID> type of its @Id field, Long or String
 */
public class BaseDAO<T extends DatastoreEntity, ID> {

    /** tries of a transaction that Firestore aborted because another one changed the same entity at the same time */
    static final int MAX_TRIES = 5;

    private final Class<T> clazz;

    public BaseDAO(Class<T> clazz) {
        this.clazz = clazz;
    }

    private Key<T> key(ID id) {
        if (id instanceof Long longId) {
            return ObjectifyService.key(clazz, longId);
        }
        if (id instanceof String stringId) {
            return ObjectifyService.key(clazz, stringId);
        }
        throw new IllegalArgumentException("Unsupported id type: " + (id == null ? "null" : id.getClass()));
    }

    public T save(T entity) {
        ofy().save().entity(entity).now();
        return entity;
    }

    public void saveAll(List<T> entities) {
        ofy().save().entities(entities).now();
    }

    /** The entity with this id, null if there is none. */
    public T get(ID id) {
        return id == null ? null : ofy().load().key(key(id)).now();
    }

    /**
     * The entity with this id.
     *
     * @throws EntityNotFoundException if there is none (also for id null), answered with 404, e.g. "Recipe 5 not found"
     */
    public T getOrThrow(ID id) {
        T entity = get(id);
        if (entity == null) {
            throw new EntityNotFoundException(clazz.getSimpleName() + " " + id + " not found");
        }
        return entity;
    }

    public boolean exists(ID id) {
        if (id == null) {
            return false;
        }
        return ofy().load().type(clazz).filterKey(key(id)).keys().first().now() != null;
    }

    public List<T> getByIds(Collection<ID> ids) {
        if (ids == null || ids.isEmpty()) {
            return List.of();
        }
        return new ArrayList<>(ofy().load().type(clazz).ids(ids).values());
    }

    public List<T> getAll() {
        return ofy().load().type(clazz).list();
    }

    public void delete(ID id) {
        ofy().delete().key(key(id)).now();
    }

    public void delete(T entity) {
        ofy().delete().entity(entity).now();
    }

    public void deleteAll(List<T> entities) {
        ofy().delete().entities(entities).now();
    }

    public void deleteKeys(List<Key<T>> keys) {
        ofy().delete().keys(keys).now();
    }

    /**
     * Changes an entity in a transaction, so that changes other requests make at the same time aren't lost;
     * creates it first if there is none yet. When Firestore aborts the transaction because another one changed
     * the same entity at the same moment, it is tried again after a short pause.
     */
    public T update(ID id, Supplier<T> create, Consumer<T> change) {
        return transact(() -> {
            T entity = get(id);
            if (entity == null) {
                entity = create.get();
            }
            change.accept(entity);
            ofy().save().entity(entity).now();
            return entity;
        });
    }

    /**
     * Changes an existing entity in a transaction, so concurrent updates aren't lost; does nothing and returns null
     * if there is none. The change returns whether it modified the entity, skipping the write when nothing changed.
     */
    public T updateIfPresent(ID id, Predicate<T> change) {
        if (id == null) {
            return null;
        }
        return transact(() -> {
            T entity = get(id);
            if (entity == null) {
                return null;
            }
            if (change.test(entity)) {
                ofy().save().entity(entity).now();
            }
            return entity;
        });
    }

    /**
     * Runs work in a Datastore transaction, trying again when Firestore aborts it because another
     * transaction changed one of the same entities at the same time.
     */
    public static <R> R transact(Supplier<R> work) {
        return retryWhenAborted(() -> ofy().transact(work::get), BaseDAO::pause);
    }

    /** Objectify doesn't try a transaction again that Firestore aborted, so this does, up to MAX_TRIES times. */
    static <R> R retryWhenAborted(Supplier<R> work, Runnable pause) {
        for (int tries = 1; ; tries++) {
            try {
                return work.get();
            } catch (DatastoreException e) {
                if (!"ABORTED".equals(e.getReason()) || tries >= MAX_TRIES) {
                    throw e;
                }
                pause.run();
            }
        }
    }

    /** A random pause, so two transactions that collided don't collide again right away. */
    private static void pause() {
        try {
            Thread.sleep(ThreadLocalRandom.current().nextLong(50, 250));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    public List<T> find(Filter... filters) {
        return query(filters).list();
    }

    public List<Key<T>> findKeys(Filter... filters) {
        return query(filters).keys().list();
    }

    /**
     * Forgets the entities loaded so far. Objectify keeps every loaded entity until the end of the
     * request, which is too much memory when many images are read one after the other.
     */
    public static void clearSession() {
        ofy().clear();
    }

    private Query<T> query(Filter... filters) {
        Query<T> query = ofy().load().type(clazz);
        for (Filter filter : filters) {
            query = query.filter(filter.condition(), filter.value());
        }
        return query;
    }
}
