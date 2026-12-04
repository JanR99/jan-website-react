package de.jan.controller;

import de.jan.controller.requests.RecipeRequest;
import de.jan.recipe.Recipe;
import de.jan.recipe.RecipeDTO;
import de.jan.recipe.repository.RecipeRepository;
import de.jan.role.Permission;
import de.jan.security.Authorization;
import de.jan.security.CurrentUser;
import de.jan.user.User;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * Recipes of the cookbook. Reading is public, changing requires an admin.
 */
@Tag(name = "recipes")
@RestController
@RequestMapping("/api/recipes")
public class RecipeController {

    private final RecipeRepository recipeRepository;

    private static final String LIST_RECIPES = "listRecipes";
    private static final String CREATE_RECIPE = "createRecipe";
    private static final String UPDATE_RECIPE = "updateRecipe";
    private static final String DELETE_RECIPE = "deleteRecipe";
    private static final String BRING_RECIPE = "bringRecipe";
    private static final String GET_COOKED_RECIPES = "getCookedRecipes";
    private static final String SET_COOKED = "setCooked";

    public RecipeController(RecipeRepository recipeRepository) {
        this.recipeRepository = recipeRepository;
    }

    private RecipeDTO toDTO(Recipe recipe) {
        return RecipeDTO.from(recipe);
    }

    @Operation(operationId = LIST_RECIPES)
    @GetMapping("/list")
    public ResponseEntity<List<RecipeDTO>> listRecipes() {
        return ResponseEntity.ok(recipeRepository.getAll().stream().map(this::toDTO).toList());
    }

    @Operation(operationId = CREATE_RECIPE)
    @PostMapping("/create")
    public ResponseEntity<RecipeDTO> createRecipe(
            @CurrentUser User user,
            @RequestBody RecipeRequest body
    ) {
        Authorization.with(user).require(Permission.MANAGE_RECIPES);
        return ResponseEntity.ok(toDTO(recipeRepository.create(body)));
    }

    @Operation(operationId = UPDATE_RECIPE)
    @PostMapping("/update")
    public ResponseEntity<RecipeDTO> updateRecipe(
            @CurrentUser User user,
            @RequestParam("id") Long id,
            @RequestBody RecipeRequest body
    ) {
        Authorization.with(user).require(Permission.MANAGE_RECIPES);
        return ResponseEntity.ok(toDTO(recipeRepository.update(id, body)));
    }

    @Operation(operationId = DELETE_RECIPE)
    @PostMapping("/delete")
    public ResponseEntity<Void> deleteRecipe(
            @CurrentUser User user,
            @RequestParam("id") Long id
    ) {
        Authorization.with(user).require(Permission.MANAGE_RECIPES);
        recipeRepository.delete(id);
        return ResponseEntity.noContent().build();
    }

    @Operation(operationId = GET_COOKED_RECIPES)
    @GetMapping("/cooked")
    public ResponseEntity<List<Long>> getCookedRecipes(@CurrentUser User user) {
        return ResponseEntity.ok(recipeRepository.getCookedBy(user));
    }

    @Operation(operationId = SET_COOKED)
    @PostMapping("/setCooked")
    public ResponseEntity<Integer> setCooked(
            @CurrentUser User user,
            @RequestParam("id") Long id,
            @RequestParam("cooked") boolean cooked
    ) {
        return ResponseEntity.ok(recipeRepository.setCooked(id, user, cooked));
    }

    /** The page of the recipe for the import into Bring!, see {@link RecipeRepository#bringPage}. */
    @Operation(operationId = BRING_RECIPE)
    @GetMapping(value = "/{id}/bring", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> bringRecipe(
            @PathVariable("id") Long id,
            @RequestHeader(value = "X-Forwarded-Proto", required = false) String forwardedProto
    ) {
        // host of the request; Cloud Run takes https and passes it on in X-Forwarded-Proto
        ServletUriComponentsBuilder backend = ServletUriComponentsBuilder.fromCurrentContextPath();
        if (forwardedProto != null) {
            backend.scheme(forwardedProto);
        }
        String baseUrl = backend.toUriString();
        return ResponseEntity.ok().contentType(new MediaType(MediaType.TEXT_HTML, StandardCharsets.UTF_8))
                .body(recipeRepository.bringPage(id, baseUrl));
    }
}
