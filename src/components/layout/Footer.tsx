import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import FeedbackDialog from "../FeedbackDialog";
import { detectInstalledApkVersion } from "../../utils/apkUpdate";
import { TRAVEL_BASE } from "../../utils/travel";
import { GAMES_BASE } from "../games/paths";

const AndroidAppDialog = lazy(() => import("../AndroidAppDialog"));

export default function Footer() {
    const { user, openAuthDialog } = useAuth();
    const [feedbackOpen, setFeedbackOpen] = useState(false);
    const [appDialogOpen, setAppDialogOpen] = useState(false);
    const [inAndroidApp] = useState(() => detectInstalledApkVersion() !== null);

    // feedback needs an account: guests are asked to log in first
    const openFeedback = () => (user ? setFeedbackOpen(true) : openAuthDialog("login"));

    return (
        <footer className="site-footer">
            <div className="container">
                <span>© {new Date().getFullYear()} Jan · jan-website.de</span>
                <nav aria-label="Footer">
                    <Link to={TRAVEL_BASE}>Reisen</Link>
                    <Link to="/cookbook">Kochbuch</Link>
                    <Link to={GAMES_BASE}>Spiele</Link>
                    {!inAndroidApp && (
                        <button type="button" onClick={() => setAppDialogOpen(true)}>Android-App</button>
                    )}
                    <button type="button" onClick={openFeedback}>Feedback geben</button>
                    <Link to="/datenschutz">Datenschutz</Link>
                    <Link to="/lizenzen">Lizenzen</Link>
                </nav>
            </div>
            <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
            {appDialogOpen && (
                <Suspense fallback={null}>
                    <AndroidAppDialog open={appDialogOpen} onClose={() => setAppDialogOpen(false)} />
                </Suspense>
            )}
        </footer>
    );
}
