import { Link } from "react-router-dom";
import { useFavorites } from "../../hooks/useFavorites";
import { reloadRecipes, useRecipes } from "../../hooks/useRecipes";
import RecipeCard from "../RecipeCard";
import { Heart } from "lucide-react";
import LoadError from "../ui/LoadError";
import Spinner from "../ui/Spinner";
import "../../styles/Cookbook.css";

export default function FavoritesSection() {
    const { favorites, loading: favoritesLoading, error: favoritesError, reload: reloadFavorites } = useFavorites();
    const { recipes, loading: recipesLoading, error: recipesError } = useRecipes();
    const favoriteRecipes = recipes.filter((r) => favorites.includes(r.id));

    if (favoritesError || (recipesError && recipes.length === 0)) {
        const retry = () => {
            if (favoritesError) reloadFavorites();
            if (recipesError) void reloadRecipes();
        };
        return <LoadError message="Deine Favoriten konnten nicht geladen werden." onRetry={retry} />;
    }

    if (favoritesLoading || recipesLoading) {
        return <Spinner />;
    }

    if (favoriteRecipes.length === 0) {
        return (
            <div className="card empty-state">
                <span className="empty-state-icon"><Heart size={26} /></span>
                <h3>Noch keine Favoriten</h3>
                <p>Tipp im Kochbuch auf das Herz bei einem Rezept, um es hier zu sammeln.</p>
                <Link to="/cookbook" className="btn">Zum Kochbuch</Link>
            </div>
        );
    }

    return (
        <div className="recipe-grid account-favorites">
            {favoriteRecipes.map((recipe) => (
                <RecipeCard key={recipe.id} recipe={recipe} />
            ))}
        </div>
    );
}
