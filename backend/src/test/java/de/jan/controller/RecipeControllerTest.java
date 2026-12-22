package de.jan.controller;

import de.jan.config.BackendUrl;
import de.jan.controller.requests.RecipeRequest;
import de.jan.image.RecipeImageRepository;
import de.jan.recipe.Recipe;
import de.jan.recipe.RecipeTag;
import de.jan.recipe.repository.RecipeRepository;
import de.jan.role.Permission;
import de.jan.testsupport.ControllerTest;
import de.jan.user.User;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class RecipeControllerTest extends ControllerTest {

    private static final String MISSING_PERMISSION = "Missing permission MANAGE_RECIPES";

    @Autowired
    private RecipeRepository recipeRepository;

    @Autowired
    private BackendUrl backendUrl;

    @Autowired
    private RecipeImageRepository recipeImageRepository;

    @Nested
    class ListRecipes {

        @Test
        void returnsAnEmptyListWithoutLogin() throws Exception {
            mockMvc.perform(get("/api/recipes/list"))
                    .andExpect(status().isOk())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$", hasSize(0)));
        }

        @Test
        void returnsAllRecipesSortedByTitle() throws Exception {
            storedRecipe("Zucchinisuppe");
            Recipe apfelkuchen = storedRecipe("Apfelkuchen");

            mockMvc.perform(get("/api/recipes/list"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[*].title", contains("Apfelkuchen", "Zucchinisuppe")))
                    .andExpect(jsonPath("$[0].id").value(apfelkuchen.getId()))
                    .andExpect(jsonPath("$[0].image").value(apfelkuchen.getImage()))
                    .andExpect(jsonPath("$[0].defaultPortions").value(2))
                    .andExpect(jsonPath("$[0].cuisine").value("deutsch"))
                    .andExpect(jsonPath("$[0].tags", contains("VEGETARIAN")))
                    .andExpect(jsonPath("$[0].ingredients", contains("Teig:", "200 g Mehl")))
                    .andExpect(jsonPath("$[0].preparation", contains("Alles mischen.", "Backen.")))
                    .andExpect(jsonPath("$[0].relatedRecipeIds", hasSize(0)));
        }
    }

    @Nested
    class CreateRecipe {

        @Test
        void withoutLogin_returns401() throws Exception {
            mockMvc.perform(post("/api/recipes/create")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(request("Apfelkuchen"))))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
        }

        @Test
        void withInvalidToken_returns401() throws Exception {
            mockMvc.perform(post("/api/recipes/create")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer not-a-token")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(request("Apfelkuchen"))))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
        }

        @Test
        void withoutPermission_returns403AndStoresNothing() throws Exception {
            mockMvc.perform(post("/api/recipes/create")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_USERS))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(request("Apfelkuchen"))))
                    .andExpect(status().isForbidden())
                    .andExpect(content().string(MISSING_PERMISSION));

            mockMvc.perform(get("/api/recipes/list")).andExpect(jsonPath("$", hasSize(0)));
        }

        @Test
        void withPermission_returnsTheStoredRecipe() throws Exception {
            RecipeRequest request = request("  Apfelkuchen   mit Zimt ", uploadedImage(), 2, "Deutsch",
                    List.of(RecipeTag.VEGETARIAN), List.of("Teig:", "200 g Mehl"));

            mockMvc.perform(post("/api/recipes/create")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_RECIPES))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(request)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").isNumber())
                    // title and cuisine are cleaned up
                    .andExpect(jsonPath("$.title").value("Apfelkuchen mit Zimt"))
                    .andExpect(jsonPath("$.cuisine").value("deutsch"))
                    .andExpect(jsonPath("$.image").value(request.image()))
                    .andExpect(jsonPath("$.defaultPortions").value(2))
                    .andExpect(jsonPath("$.tags", contains("VEGETARIAN")))
                    .andExpect(jsonPath("$.ingredients", contains("Teig:", "200 g Mehl")))
                    .andExpect(jsonPath("$.preparation", contains("Alles mischen.", "Backen.")));

            mockMvc.perform(get("/api/recipes/list"))
                    .andExpect(jsonPath("$[*].title", contains("Apfelkuchen mit Zimt")));
        }

        @Test
        void withEmptyTitle_returns400() throws Exception {
            RecipeRequest request = request(" ");

            mockMvc.perform(post("/api/recipes/create")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_RECIPES))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(request)))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("Title must not be empty"));
        }

        @Test
        void withTitleThatExists_returns400() throws Exception {
            storedRecipe("Apfelkuchen");

            // same URL form as the existing recipe
            mockMvc.perform(post("/api/recipes/create")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_RECIPES))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(request("apfelkuchen"))))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("A recipe with this title already exists"));
        }

        @Test
        void withImageThatWasNotUploaded_returns400() throws Exception {
            RecipeRequest request = request("Apfelkuchen", "uploads/123456", 2, "deutsch",
                    List.of(RecipeTag.VEGETARIAN), List.of("Teig:", "200 g Mehl"));

            mockMvc.perform(post("/api/recipes/create")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_RECIPES))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(request)))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("The uploaded image was not found, please upload it again"));
        }

        @Test
        void withoutIngredients_returns400() throws Exception {
            RecipeRequest request = request("Apfelkuchen", uploadedImage(), 2, "deutsch",
                    List.of(RecipeTag.VEGETARIAN), List.of(" "));

            mockMvc.perform(post("/api/recipes/create")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_RECIPES))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(request)))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("Ingredients must not be empty"));
        }

        @Test
        void withUnknownTag_returns400() throws Exception {
            String body = json(request("Apfelkuchen")).replace("\"VEGETARIAN\"", "\"LECKER\"");

            mockMvc.perform(post("/api/recipes/create")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_RECIPES))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(body))
                    .andExpect(status().isBadRequest());
        }
    }

    @Nested
    class UpdateRecipe {

        @Test
        void withoutLogin_returns401() throws Exception {
            Recipe recipe = storedRecipe("Apfelkuchen");

            mockMvc.perform(post("/api/recipes/update").param("id", recipe.getId().toString())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(request("Birnenkuchen"))))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
        }

        @Test
        void withoutPermission_returns403AndChangesNothing() throws Exception {
            Recipe recipe = storedRecipe("Apfelkuchen");

            mockMvc.perform(post("/api/recipes/update").param("id", recipe.getId().toString())
                            .header(HttpHeaders.AUTHORIZATION, bearerWith())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(request("Birnenkuchen"))))
                    .andExpect(status().isForbidden())
                    .andExpect(content().string(MISSING_PERMISSION));

            mockMvc.perform(get("/api/recipes/list"))
                    .andExpect(jsonPath("$[*].title", contains("Apfelkuchen")));
        }

        @Test
        void withPermission_returnsTheChangedRecipe() throws Exception {
            Recipe recipe = storedRecipe("Apfelkuchen");
            RecipeRequest request = request("Birnenkuchen", recipe.getImage(), 6, "deutsch",
                    List.of(RecipeTag.VEGAN), List.of("Teig:", "200 g Mehl"));

            mockMvc.perform(post("/api/recipes/update").param("id", recipe.getId().toString())
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_RECIPES))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(request)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(recipe.getId()))
                    .andExpect(jsonPath("$.title").value("Birnenkuchen"))
                    .andExpect(jsonPath("$.defaultPortions").value(6))
                    .andExpect(jsonPath("$.tags", contains("VEGAN")));

            mockMvc.perform(get("/api/recipes/list"))
                    .andExpect(jsonPath("$[*].title", contains("Birnenkuchen")));
        }

        @Test
        void withUnknownId_returns404() throws Exception {
            mockMvc.perform(post("/api/recipes/update").param("id", "999")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_RECIPES))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(request("Birnenkuchen"))))
                    .andExpect(status().isNotFound())
                    .andExpect(content().string("Recipe 999 not found"));
        }

        @Test
        void withTitleOfAnotherRecipe_returns400() throws Exception {
            storedRecipe("Apfelkuchen");
            Recipe other = storedRecipe("Birnenkuchen");
            RecipeRequest request = request("Apfelkuchen", other.getImage(), 2, "deutsch",
                    List.of(RecipeTag.VEGETARIAN), List.of("Teig:", "200 g Mehl"));

            mockMvc.perform(post("/api/recipes/update").param("id", other.getId().toString())
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_RECIPES))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(request)))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string("A recipe with this title already exists"));
        }

        @Test
        void withoutId_returns400() throws Exception {
            mockMvc.perform(post("/api/recipes/update")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_RECIPES))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(request("Birnenkuchen"))))
                    .andExpect(status().isBadRequest());
        }
    }

    @Nested
    class DeleteRecipe {

        @Test
        void withoutLogin_returns401() throws Exception {
            Recipe recipe = storedRecipe("Apfelkuchen");

            mockMvc.perform(post("/api/recipes/delete").param("id", recipe.getId().toString()))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().string(NOT_LOGGED_IN));
        }

        @Test
        void withoutPermission_returns403AndKeepsTheRecipe() throws Exception {
            Recipe recipe = storedRecipe("Apfelkuchen");

            mockMvc.perform(post("/api/recipes/delete").param("id", recipe.getId().toString())
                            .header(HttpHeaders.AUTHORIZATION, bearerWith()))
                    .andExpect(status().isForbidden())
                    .andExpect(content().string(MISSING_PERMISSION));

            mockMvc.perform(get("/api/recipes/list")).andExpect(jsonPath("$", hasSize(1)));
        }

        @Test
        void withPermission_returns204AndRemovesTheRecipe() throws Exception {
            Recipe recipe = storedRecipe("Apfelkuchen");

            mockMvc.perform(post("/api/recipes/delete").param("id", recipe.getId().toString())
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_RECIPES)))
                    .andExpect(status().isNoContent())
                    .andExpect(content().string(""));

            mockMvc.perform(get("/api/recipes/list")).andExpect(jsonPath("$", hasSize(0)));
        }

        @Test
        void withUnknownId_returns404() throws Exception {
            mockMvc.perform(post("/api/recipes/delete").param("id", "999")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith(Permission.MANAGE_RECIPES)))
                    .andExpect(status().isNotFound())
                    .andExpect(content().string("Recipe 999 not found"));
        }
    }

    @Nested
    class BringRecipe {

        @Test
        void withoutLogin_returnsThePageWithTheSchemaOrgMarkup() throws Exception {
            Recipe recipe = storedRecipe("Apfelkuchen");
            Long imageId = RecipeImageRepository.idOf(recipe.getImage());

            mockMvc.perform(get("/api/recipes/{id}/bring", recipe.getId()))
                    .andExpect(status().isOk())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_HTML))
                    .andExpect(content().string(containsString("itemtype=\"http://schema.org/Recipe\"")))
                    .andExpect(content().string(containsString("<h1 itemprop=\"name\">Apfelkuchen</h1>")))
                    .andExpect(content().string(containsString("<span itemprop=\"yield\">2</span>")))
                    .andExpect(content().string(containsString(
                            "<img itemprop=\"image\" src=\"http://localhost/api/images/" + imageId + "\"")))
                    .andExpect(content().string(containsString("<li itemprop=\"ingredients\">200 g Mehl</li>")))
                    .andExpect(content().string(not(containsString("Teig:"))));
        }

        @Test
        void behindCloudRun_linksTheImageWithTheForwardedScheme() throws Exception {
            Recipe recipe = storedRecipe("Apfelkuchen");

            mockMvc.perform(get("/api/recipes/{id}/bring", recipe.getId())
                            .header("Host", "backend.example.com")
                            .header("X-Forwarded-Proto", "https"))
                    .andExpect(status().isOk())
                    .andExpect(content().string(containsString("src=\"https://backend.example.com/api/images/")));
        }

        @Test
        void withInvalidForwardedProto_ignoresTheHeaderInsteadOfFailing() throws Exception {
            Recipe recipe = storedRecipe("Apfelkuchen");

            for (String header : List.of("javascript", "ftp", "not a scheme!!", "")) {
                mockMvc.perform(get("/api/recipes/{id}/bring", recipe.getId())
                                .header("X-Forwarded-Proto", header))
                        .andExpect(status().isOk())
                        .andExpect(content().string(containsString("src=\"http://localhost/api/images/")));
            }
        }

        @Test
        void withConfiguredBackendUrl_ignoresRequestHostAndForwardedProto() throws Exception {
            Recipe recipe = storedRecipe("Apfelkuchen");
            ReflectionTestUtils.setField(backendUrl, "configured", "https://api.jan-website.de");
            try {
                mockMvc.perform(get("/api/recipes/{id}/bring", recipe.getId())
                                .header("Host", "evil.example.com")
                                .header("X-Forwarded-Proto", "http"))
                        .andExpect(status().isOk())
                        .andExpect(content().string(containsString("src=\"https://api.jan-website.de/api/images/")));
            } finally {
                ReflectionTestUtils.setField(backendUrl, "configured", "");
            }
        }

        @Test
        void escapesTitleAndIngredients() throws Exception {
            RecipeRequest request = new RecipeRequest(
                    uploadedImage(), "Mac & <Cheese>", 4, "amerikanisch", List.of(),
                    List.of("  ", "Sauce:", "1 Prise Salz & <Pfeffer>"), List.of("Kochen.")
            );
            Recipe recipe = inDatastore(() -> recipeRepository.create(request));

            mockMvc.perform(get("/api/recipes/{id}/bring", recipe.getId()))
                    .andExpect(status().isOk())
                    .andExpect(content().string(containsString("<title>Mac &amp; &lt;Cheese&gt;</title>")))
                    .andExpect(content().string(containsString("<span itemprop=\"yield\">4</span>")))
                    .andExpect(content().string(containsString(
                            "<li itemprop=\"ingredients\">1 Prise Salz &amp; &lt;Pfeffer&gt;</li>")))
                    .andExpect(content().string(not(containsString("<li itemprop=\"ingredients\"></li>"))))
                    .andExpect(content().string(not(containsString("Sauce:"))));
        }

        @Test
        void withUnknownId_returns404() throws Exception {
            mockMvc.perform(get("/api/recipes/999/bring"))
                    .andExpect(status().isNotFound())
                    .andExpect(content().string("Recipe 999 not found"));
        }
    }

    @Nested
    class Cooked {

        private void setCooked(User user, Long id, boolean cooked, String expectedCount) throws Exception {
            mockMvc.perform(post("/api/recipes/setCooked")
                            .param("id", String.valueOf(id))
                            .param("cooked", String.valueOf(cooked))
                            .header(HttpHeaders.AUTHORIZATION, bearer(user)))
                    .andExpect(status().isOk())
                    .andExpect(content().string(expectedCount));
        }

        @Test
        void count_comesWithTheRecipe_andCountsEveryUserOnce() throws Exception {
            Recipe recipe = storedRecipe("Ramen");
            User anna = userWith();

            setCooked(anna, recipe.getId(), true, "1");
            setCooked(anna, recipe.getId(), true, "1");
            setCooked(userWith(), recipe.getId(), true, "2");

            mockMvc.perform(get("/api/recipes/list"))
                    .andExpect(jsonPath("$[0].cookedCount").value(2))
                    // who cooked it stays in the backend
                    .andExpect(jsonPath("$[0].cookedBy").doesNotExist());
        }

        @Test
        void takingTheMarkBack_countsDown() throws Exception {
            Recipe recipe = storedRecipe("Ramen");
            User anna = userWith();
            setCooked(anna, recipe.getId(), true, "1");

            setCooked(anna, recipe.getId(), false, "0");
            setCooked(anna, recipe.getId(), false, "0");
        }

        @Test
        void cookedList_hasTheCallersOwnMarks() throws Exception {
            Recipe ramen = storedRecipe("Ramen");
            Recipe curry = storedRecipe("Curry");
            User anna = userWith();
            setCooked(anna, ramen.getId(), true, "1");
            setCooked(userWith(), curry.getId(), true, "1");

            mockMvc.perform(get("/api/recipes/cooked").header(HttpHeaders.AUTHORIZATION, bearer(anna)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$", hasSize(1)))
                    .andExpect(jsonPath("$[0]").value(ramen.getId()));
        }

        @Test
        void withoutLogin_returns401() throws Exception {
            Recipe recipe = storedRecipe("Ramen");

            mockMvc.perform(post("/api/recipes/setCooked").param("id", String.valueOf(recipe.getId())).param("cooked", "true"))
                    .andExpect(status().isUnauthorized());
            mockMvc.perform(get("/api/recipes/cooked"))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        void unknownRecipe_returns404() throws Exception {
            mockMvc.perform(post("/api/recipes/setCooked").param("id", "999").param("cooked", "true")
                            .header(HttpHeaders.AUTHORIZATION, bearerWith()))
                    .andExpect(status().isNotFound())
                    .andExpect(content().string("Recipe 999 not found"));
        }

        @Test
        void changingTheRecipe_keepsTheMarks() throws Exception {
            Recipe recipe = storedRecipe("Ramen");
            setCooked(userWith(), recipe.getId(), true, "1");
            RecipeRequest changed = request("Shoyu Ramen");

            inDatastore(() -> recipeRepository.update(recipe.getId(), changed));

            mockMvc.perform(get("/api/recipes/list"))
                    .andExpect(jsonPath("$[0].title").value("Shoyu Ramen"))
                    .andExpect(jsonPath("$[0].cookedCount").value(1));
        }

        @Test
        void deletedAccount_noLongerCounts() throws Exception {
            Recipe recipe = storedRecipe("Ramen");
            User anna = userWith();
            setCooked(anna, recipe.getId(), true, "1");
            setCooked(userWith(), recipe.getId(), true, "2");

            inDatastore(() -> {
                userRepository.deleteAccount(userRepository.getByEmail(anna.getEmail()), passwordOf(anna));
                return null;
            });

            mockMvc.perform(get("/api/recipes/list"))
                    .andExpect(jsonPath("$[0].cookedCount").value(1));
        }
    }

    // ---------- helpers ----------

    /** A valid request; its image is uploaded first, like the editor does. */
    private RecipeRequest request(String title) {
        return request(title, uploadedImage(), 2, "deutsch", List.of(RecipeTag.VEGETARIAN), List.of("Teig:", "200 g Mehl"));
    }

    private static RecipeRequest request(String title, String image, int portions, String cuisine, List<RecipeTag> tags,
                                         List<String> ingredients) {
        return new RecipeRequest(image, title, portions, cuisine, tags, ingredients, List.of("Alles mischen.", "Backen."));
    }

    private String uploadedImage() {
        // the first bytes of a JPEG are enough for the type check
        byte[] jpeg = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0};
        return inDatastore(() -> recipeImageRepository.upload(jpeg));
    }

    private Recipe storedRecipe(String title) {
        RecipeRequest request = request(title);
        return inDatastore(() -> recipeRepository.create(request));
    }

    /** userWith() registers "userN@example.com" with the password "password-N". */
    private static String passwordOf(User user) {
        return "password-" + user.getEmail().replaceAll("\\D", "");
    }
}
