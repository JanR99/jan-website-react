import type { LucideIcon } from "lucide-react";
import { BarChart3, BookOpen, ChefHat, DatabaseBackup, Gamepad2, Heart, MessageSquare, Plane, ShieldCheck, User } from "lucide-react";
import { TRAVEL_BASE } from "../utils/travel";
import { GAMES_BASE } from "../components/games/paths";

export interface NavItem {
    to: string;
    label: string;
    icon: LucideIcon;
    activePrefixes?: string[];
}

export const MAIN_NAV: NavItem[] = [
    { to: "/cookbook", label: "Kochbuch", icon: BookOpen },
    { to: TRAVEL_BASE, label: "Reisen", icon: Plane },
    { to: GAMES_BASE, label: "Spiele", icon: Gamepad2 },
];

export type AccountSectionPath =
    | ""
    | "favoriten"
    | "spiele"
    | "rezepte"
    | "nutzer"
    | "backup"
    | "feedback"
    | "statistik";

export interface AccountSection {
    path: AccountSectionPath;
    label: string;
    icon: LucideIcon;
    description?: string;
    showInMenu?: boolean;
    requires?: Permission;
}

export const ACCOUNT_SECTIONS: AccountSection[] = [
    {
        path: "",
        label: "Profil",
        icon: User,
        description: "Deine Kontodaten auf einen Blick.",
    },
    {
        path: "favoriten",
        label: "Favoriten",
        icon: Heart,
        description: "Rezepte, die du im Kochbuch mit einem Herz markiert hast.",
    },
    {
        path: "spiele",
        label: "Spiele",
        icon: Gamepad2,
        description: "Deine Bilanz in den Spielen.",
    },
    {
        path: "rezepte",
        label: "Rezepte verwalten",
        icon: ChefHat,
        description: "Rezepte im Kochbuch anlegen, bearbeiten und löschen.",
        requires: "MANAGE_RECIPES",
    },
    {
        path: "nutzer",
        label: "Nutzer & Rollen",
        icon: ShieldCheck,
        description: "Rollen mit Rechten festlegen und Nutzern zuweisen.",
        requires: "MANAGE_USERS",
    },
    {
        path: "backup",
        label: "Backup",
        icon: DatabaseBackup,
        description: "Rezepte und Reisen als Datei herunterladen und sichern.",
        requires: "EXPORT_DATA",
    },
    {
        path: "feedback",
        label: "Feedback",
        icon: MessageSquare,
        description: "Was Nutzer über „Feedback geben“ geschickt haben.",
        requires: "MANAGE_FEEDBACK",
    },
    {
        path: "statistik",
        label: "Statistik",
        icon: BarChart3,
        description: "Besuche und meistbesuchte Seiten der letzten 30 Tage.",
        requires: "VIEW_STATS",
    },
];

export const ACCOUNT_BASE = "/konto";

export const accountSectionPath = (section: AccountSection) =>
    section.path ? `${ACCOUNT_BASE}/${section.path}` : ACCOUNT_BASE;

export const visibleAccountSections = (permissions: Permission[] | null) =>
    ACCOUNT_SECTIONS.filter((section) => !section.requires || (permissions?.includes(section.requires) ?? false));
