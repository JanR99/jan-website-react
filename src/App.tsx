import React, { lazy, type ComponentType } from 'react';
import { HashRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import './App.css';
import Layout from './components/layout/Layout';
import Home from './components/Home';
import ProtectedRoute from './components/auth/ProtectedRoute';
import { CROSSWORD_PATH, GAMES_BASE, KANA_PATH, KANJI_PATH, VOCAB_PATH } from './components/games/paths';
import { ACCOUNT_BASE, ACCOUNT_SECTIONS, type AccountSectionPath } from './config/navigation';
import { TRAVEL_BASE } from './utils/travel';

const Cookbook = lazy(() => import('./components/Cookbook'));
const RecipePage = lazy(() => import('./components/RecipePage'));
const TravelDiary = lazy(() => import('./components/TravelDiary'));
const TravelFolderPage = lazy(() => import('./components/TravelFolderPage'));
const AccountPage = lazy(() => import('./components/account/AccountPage'));
const PasswordResetPage = lazy(() => import('./components/auth/PasswordResetPage'));
const EmailConfirmPage = lazy(() => import('./components/auth/EmailConfirmPage'));
const PrivacyPage = lazy(() => import('./components/PrivacyPage'));
const LicensesPage = lazy(() => import('./components/LicensesPage'));
const NotFoundPage = lazy(() => import('./components/NotFoundPage'));
const GamesPage = lazy(() => import('./components/games/GamesPage'));
const CrosswordGame = lazy(() => import('./components/games/CrosswordGame'));
const KanjiGame = lazy(() => import('./components/games/KanjiGame'));
const KanaGame = lazy(() => import('./components/games/KanaGame'));
const VocabGame = lazy(() => import('./components/games/VocabGame'));

const ACCOUNT_SECTION_COMPONENTS: Record<AccountSectionPath, ComponentType> = {
    '': lazy(() => import('./components/account/ProfileSection')),
    favoriten: lazy(() => import('./components/account/FavoritesSection')),
    spiele: lazy(() => import('./components/account/GamesSection')),
    rezepte: lazy(() => import('./components/account/RecipeAdminSection')),
    nutzer: lazy(() => import('./components/account/UsersRolesSection')),
    backup: lazy(() => import('./components/account/BackupSection')),
    feedback: lazy(() => import('./components/account/FeedbackSection')),
    statistik: lazy(() => import('./components/account/StatsSection')),
};

const App: React.FC = () => {
    return (
        <Router>
            <Routes>
                <Route element={<Layout />}>
                    <Route path="/" element={<Home />} />
                    <Route path="/cookbook" element={<Cookbook />} />
                    <Route path="/cookbook/:recipeAddress" element={<RecipePage />} />
                    <Route path={TRAVEL_BASE} element={<TravelDiary />} />
                    <Route path={`${TRAVEL_BASE}/:folderId`} element={<TravelFolderPage />} />
                    {/* links to the old pages, where trips had no ids yet */}
                    <Route path="/destination/*" element={<Navigate to={TRAVEL_BASE} replace />} />
                    <Route path="/passwort-zuruecksetzen" element={<PasswordResetPage />} />
                    <Route path="/email-bestaetigen" element={<EmailConfirmPage />} />
                    <Route path="/datenschutz" element={<PrivacyPage />} />
                    <Route path="/lizenzen" element={<LicensesPage />} />
                    <Route path={GAMES_BASE} element={<GamesPage />} />
                    <Route path={CROSSWORD_PATH} element={<CrosswordGame />} />
                    <Route path={KANJI_PATH} element={<KanjiGame />} />
                    <Route path={KANA_PATH} element={<KanaGame />} />
                    <Route path={VOCAB_PATH} element={<VocabGame />} />

                    {/* paths for logged-in users */}
                    <Route
                        path={ACCOUNT_BASE}
                        element={
                            <ProtectedRoute>
                                <AccountPage />
                            </ProtectedRoute>
                        }
                    >
                        {ACCOUNT_SECTIONS.map(section => {
                            const Section = ACCOUNT_SECTION_COMPONENTS[section.path];
                            return section.path === '' ? (
                                <Route key="index" index element={<Section />} />
                            ) : (
                                <Route
                                    key={section.path}
                                    path={section.path}
                                    element={<Section />}
                                />
                            );
                        })}
                    </Route>

                    <Route path="*" element={<NotFoundPage />} />
                </Route>
            </Routes>
        </Router>
    );
};

export default App;
