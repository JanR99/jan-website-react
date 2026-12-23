package de.jan.role;

import com.googlecode.objectify.Key;
import de.jan.objectify.BaseDAO;
import de.jan.objectify.Filter;
import de.jan.util.ListCache;

import java.time.Duration;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class RoleDAO extends BaseDAO<Role, Long> {

    private static final ListCache<Role> CACHE = new ListCache<>(Duration.ofSeconds(60));

    public RoleDAO() {
        super(Role.class);
    }

    public List<Role> getByName(String name) {
        return find(Filter.eq("name", name));
    }

    /** Cached role list shared across requests so permission checks don't hit Datastore every time. */
    public List<Role> getAllCached() {
        return CACHE.get(super::getAll);
    }

    /** Matching roles from the cached list; skips the cache completely when no ids are requested. */
    public List<Role> getByIdsCached(Collection<Long> ids) {
        if (ids == null || ids.isEmpty()) {
            return List.of();
        }
        Set<Long> wanted = ids instanceof Set<Long> set ? set : new HashSet<>(ids);
        return getAllCached().stream().filter(role -> wanted.contains(role.getId())).toList();
    }

    public static void invalidateCache() {
        CACHE.invalidate();
    }

    @Override
    public Role save(Role entity) {
        Role saved = super.save(entity);
        invalidateCache();
        return saved;
    }

    @Override
    public void saveAll(List<Role> entities) {
        super.saveAll(entities);
        invalidateCache();
    }

    @Override
    public void delete(Long id) {
        super.delete(id);
        invalidateCache();
    }

    @Override
    public void delete(Role entity) {
        super.delete(entity);
        invalidateCache();
    }

    @Override
    public void deleteAll(List<Role> entities) {
        super.deleteAll(entities);
        invalidateCache();
    }

    @Override
    public void deleteKeys(List<Key<Role>> keys) {
        super.deleteKeys(keys);
        invalidateCache();
    }
}
