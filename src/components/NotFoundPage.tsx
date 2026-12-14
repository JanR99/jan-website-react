import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";

const RamenScene = lazy(() => import("./RamenScene"));

export default function NotFoundPage() {
    return (
        <div className="container">
            <div className="card empty-state empty-state--page">
                <Suspense fallback={<div className="ramen-scene" />}>
                    <RamenScene />
                </Suspense>
                <h3>Hier gibt's nichts zu essen</h3>
                <p>Diese Seite gibt es leider nicht (mehr).</p>
                <Link to="/" className="btn">Zur Startseite</Link>
            </div>
        </div>
    );
}
