import { Suspense, useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Navbar from "../Navbar";
import Footer from "./Footer";
import AuthDialog from "../auth/AuthDialog";
import SessionExpiryNotice from "../auth/SessionExpiryNotice";
import ApkUpdateNotice from "../ApkUpdateNotice";
import ErrorBoundary from "./ErrorBoundary";
import Spinner from "../ui/Spinner";
import { appUpdateArrived } from "../../utils/appUpdate";
import { useScrollMemory } from "../../hooks/useScrollMemory";
import { useVisitCounter } from "../../hooks/useVisitCounter";

export default function Layout() {
    const { pathname } = useLocation();
    useScrollMemory();
    useVisitCounter();

    useEffect(() => {
        // a release arrived while the page was open: a page change is a good moment to load the new version
        if (appUpdateArrived()) window.location.reload();
    }, [pathname]);

    return (
        <div className="app-shell">
            <Navbar />
            <main className="app-main">
                <ErrorBoundary resetKey={pathname}>
                    <Suspense fallback={<div className="container"><Spinner /></div>}>
                        <Outlet />
                    </Suspense>
                </ErrorBoundary>
            </main>
            <Footer />
            <AuthDialog />
            <SessionExpiryNotice />
            <ApkUpdateNotice />
        </div>
    );
}
