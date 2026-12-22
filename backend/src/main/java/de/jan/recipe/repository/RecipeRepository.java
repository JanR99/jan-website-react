package de.jan.recipe.repository;

import de.jan.controller.requests.RecipeRequest;
import de.jan.exceptions.EntityNotFoundException;
import de.jan.exceptions.EntityStateException;
import de.jan.image.RecipeImageRepository;
import de.jan.recipe.Recipe;
import de.jan.recipe.RecipeDAO;
import de.jan.recipe.RecipeTag;
import de.jan.user.User;
import de.jan.user.UserDAO;
import de.jan.user.UserDataOwner;
import de.jan.util.ListCache;
import de.jan.util.TextRules;
import org.springframework.stereotype.Component;
import org.thymeleaf.ITemplateEngine;
import org.thymeleaf.context.Context;

import java.text.Collator;
import java.time.Duration;
import java.util.*;
import java.util.regex.Pattern;

import static de.jan.util.TextCleaner.collapse;

@Component
public class RecipeRepository implements UserDataOwner {

    private static final int TITLE_MAX_LENGTH = 150;
    private static final int SHORT_TEXT_MAX_LENGTH = 200;
    private static final int ENTRY_MAX_LENGTH = 2000;
    private static final int MAX_ENTRIES = 200;
    private static final int MAX_PORTIONS = 99;
    private static final Pattern LINE_BREAKS = Pattern.compile("\\s*\\R\\s*");
    private static final Pattern WHITESPACE = Pattern.compile("\\s+");

    private final RecipeDAO recipeDAO;
    private final UserDAO userDAO;
    private final RecipeImageRepository recipeImageRepository;
    private final ITemplateEngine templateEngine;

    private final ListCache<Recipe> cache = new ListCache<>(Duration.ofSeconds(60));

    public RecipeRepository(RecipeImageRepository recipeImageRepository, ITemplateEngine templateEngine) {
        this.recipeDAO = new RecipeDAO();
        this.userDAO = new UserDAO();
        this.recipeImageRepository = recipeImageRepository;
        this.templateEngine = templateEngine;
    }

    public List<Recipe> getAll() {
        return cache.get(this::loadAll);
    }

    private List<Recipe> loadAll() {
        Collator collator = Collator.getInstance(Locale.GERMAN);
        List<Recipe> loaded = new ArrayList<>(recipeDAO.getAll());
        loaded.sort(Comparator.comparing(Recipe::getTitle, collator));
        return List.copyOf(loaded);
    }

    public Recipe getById(Long id) {
        return recipeDAO.getOrThrow(id);
    }

    public boolean exists(Long id) {
        return recipeDAO.exists(id);
    }

    /**
     * The page of the recipe for the import into Bring!, from the template templates/bring.html: Bring! loads it
     * and reads title, portions, image and ingredients from it. Headings among the ingredients like "Teig:" are
     * left out, so they don't end up on the shopping list.
     *
     * @param baseUrl scheme and host of the backend, for the absolute link to the image
     */
    public String bringPage(Long id, String baseUrl) {
        Recipe recipe = getById(id);
        Long imageId = RecipeImageRepository.idOf(recipe.getImage());
        Context page = new Context(Locale.GERMAN);
        page.setVariable("title", recipe.getTitle());
        page.setVariable("image", imageId == null ? null : baseUrl + "/api/images/" + imageId);
        page.setVariable("portions", recipe.getDefaultPortions());
        page.setVariable("ingredients", recipe.getIngredients().stream()
                .map(String::trim)
                .filter(line -> !line.isEmpty() && !line.endsWith(":"))
                .toList());
        return templateEngine.process("bring", page);
    }

    public Recipe create(RecipeRequest request) {
        return create(request, recipeDAO.getAll());
    }

    /**
     * Like create(request), but checks the title against the given recipes instead of loading
     * all of them again, for importing many recipes at once.
     */
    public Recipe create(RecipeRequest request, Collection<Recipe> existing) {
        Recipe recipe = new Recipe();
        apply(recipe, request, existing);
        Recipe saved = recipeDAO.save(recipe);
        invalidateCache();
        return saved;
    }

    public Recipe update(Long id, RecipeRequest request) {
        Recipe recipe = getById(id);
        String previousImage = recipe.getImage();
        apply(recipe, request, recipeDAO.getAll());
        Recipe saved = recipeDAO.save(recipe);
        invalidateCache();
        if (!Objects.equals(previousImage, saved.getImage())) {
            recipeImageRepository.deleteQuietly(previousImage);
        }
        return saved;
    }

    public void delete(Long id) {
        Recipe recipe = getById(id);

        List<Recipe> referencing = recipeDAO.getAll().stream()
                .filter(other -> other.getRelatedRecipeIds().remove(id))
                .toList();
        if (!referencing.isEmpty()) {
            recipeDAO.saveAll(referencing);
        }

        for (User user : userDAO.getByFavoriteRecipeId(id)) {
            userDAO.updateIfPresent(user.getId(), existing -> existing.getFavoriteRecipeIds().remove(id));
        }

        recipeDAO.delete(recipe);
        invalidateCache();
        recipeImageRepository.deleteQuietly(recipe.getImage());
    }

    /** Deletes every recipe with its image, for restoring a backup. The favorites of all users go with them. */
    public void deleteAll() {
        for (User user : userDAO.getAll()) {
            if (!user.getFavoriteRecipeIds().isEmpty()) {
                userDAO.updateIfPresent(user.getId(), existing -> {
                    if (existing.getFavoriteRecipeIds().isEmpty()) {
                        return false;
                    }
                    existing.getFavoriteRecipeIds().clear();
                    return true;
                });
            }
        }
        for (Recipe recipe : recipeDAO.getAll()) {
            recipeDAO.delete(recipe);
            recipeImageRepository.deleteQuietly(recipe.getImage());
        }
        invalidateCache();
    }

    public void saveAllUnchecked(List<Recipe> recipes) {
        recipeDAO.saveAll(recipes);
        invalidateCache();
    }

    public int setCooked(Long recipeId, User user, boolean cooked) {
        if (recipeId == null) {
            throw new EntityStateException("Recipe id must not be empty");
        }
        Recipe saved = recipeDAO.update(recipeId, () -> {
            throw new EntityNotFoundException("Recipe " + recipeId + " not found");
        }, recipe -> {
            recipe.getCookedBy().remove(user.getId());
            if (cooked) {
                recipe.getCookedBy().add(user.getId());
            }
        });
        invalidateCache();
        return saved.getCookedBy().size();
    }

    public List<Long> getCookedBy(User user) {
        return recipeDAO.getByCookedBy(user.getId()).stream().map(Recipe::getId).toList();
    }

    @Override
    public void deleteDataOf(User user) {
        for (Recipe recipe : recipeDAO.getByCookedBy(user.getId())) {
            recipeDAO.update(recipe.getId(), () -> recipe, stored -> stored.getCookedBy().remove(user.getId()));
        }
        invalidateCache();
    }

    private void invalidateCache() {
        cache.invalidate();
    }

    private void apply(Recipe recipe, RecipeRequest request, Collection<Recipe> existing) {
        String title = collapse(request.title());
        TextRules.require(title, "Title", TITLE_MAX_LENGTH);
        String slug = slug(title);
        boolean duplicate = existing.stream()
                .anyMatch(other -> !Objects.equals(other.getId(), recipe.getId()) && slug(other.getTitle()).equals(slug));
        if (duplicate) {
            throw new EntityStateException("A recipe with this title already exists");
        }

        String image = request.image() == null ? "" : request.image().trim();
        TextRules.require(image, "Image", SHORT_TEXT_MAX_LENGTH);
        // a new upload must exist; keeping the current image needs no check
        if (!image.equals(recipe.getImage()) && !recipeImageRepository.isValidUpload(image)) {
            throw new EntityStateException("The uploaded image was not found, please upload it again");
        }

        Integer portions = request.defaultPortions();
        if (portions == null || portions < 1 || portions > MAX_PORTIONS) {
            throw new EntityStateException("Portions must be between 1 and " + MAX_PORTIONS);
        }

        String cuisine = collapse(request.cuisine()).toLowerCase(Locale.GERMAN);
        TextRules.require(cuisine, "Cuisine", SHORT_TEXT_MAX_LENGTH);

        List<String> ingredients = cleanEntries(request.ingredients(), "Ingredients");
        List<String> preparation = cleanEntries(request.preparation(), "Preparation");

        // unknown tag names are already rejected by Jackson when reading the request
        Set<RecipeTag> tags = new LinkedHashSet<>();
        if (request.tags() != null) {
            request.tags().stream().filter(Objects::nonNull).forEach(tags::add);
        }

        Set<Long> related = new LinkedHashSet<>();
        if (request.relatedRecipeIds() != null) {
            for (Long relatedId : request.relatedRecipeIds()) {
                if (relatedId == null || relatedId.equals(recipe.getId())) {
                    continue;
                }
                if (!exists(relatedId)) {
                    throw new EntityStateException("Related recipe " + relatedId + " does not exist");
                }
                related.add(relatedId);
            }
        }

        recipe.setTitle(title);
        recipe.setImage(image);
        recipe.setDefaultPortions(portions);
        recipe.setCuisine(cuisine);
        recipe.setTags(new ArrayList<>(tags));
        recipe.setIngredients(ingredients);
        recipe.setPreparation(preparation);
        recipe.setRelatedRecipeIds(new ArrayList<>(related));
    }

    public static List<String> cleanEntries(List<String> entries, String label) {
        List<String> cleaned = new ArrayList<>();
        if (entries != null) {
            for (String entry : entries) {
                String value = entry == null ? "" : LINE_BREAKS.matcher(entry.trim()).replaceAll(" ");
                if (!value.isEmpty()) {
                    TextRules.require(value, label, ENTRY_MAX_LENGTH);
                    cleaned.add(value);
                }
            }
        }
        if (cleaned.isEmpty()) {
            throw new EntityStateException(label + " must not be empty");
        }
        if (cleaned.size() > MAX_ENTRIES) {
            throw new EntityStateException(label + " must have at most " + MAX_ENTRIES + " entries");
        }
        return cleaned;
    }

    public static String slug(String title) {
        return WHITESPACE.matcher(title.toLowerCase(Locale.ROOT)).replaceAll("-");
    }
}
