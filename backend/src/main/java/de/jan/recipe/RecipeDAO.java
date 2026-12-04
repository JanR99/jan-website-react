package de.jan.recipe;

import de.jan.objectify.BaseDAO;
import de.jan.objectify.Filter;

import java.util.List;

public class RecipeDAO extends BaseDAO<Recipe, Long> {

    public RecipeDAO() {
        super(Recipe.class);
    }

    public List<Recipe> getByCookedBy(Long userId) {
        return find(Filter.eq("cookedBy", userId));
    }
}
