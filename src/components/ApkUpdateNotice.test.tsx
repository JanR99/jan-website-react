import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ApkUpdateNotice from "./ApkUpdateNotice.tsx";
import * as apkUpdate from "../utils/apkUpdate.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
    sessionStorage.clear();
    window.history.replaceState(null, "", "/");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    sessionStorage.clear();
    window.history.replaceState(null, "", "/");
});

describe("ApkUpdateNotice", () => {
    it("renders nothing and skips checking when opened in a normal browser", async () => {
        const spy = vi.spyOn(apkUpdate, "checkForApkUpdate");

        await act(async () => {
            root.render(<ApkUpdateNotice />);
        });

        expect(spy).not.toHaveBeenCalled();
        expect(container.textContent).toBe("");
    });

    it("renders nothing inside the APK when no newer release exists", async () => {
        window.history.replaceState(null, "", "/?apkVersion=1.5.0");
        const spy = vi.spyOn(apkUpdate, "checkForApkUpdate").mockResolvedValue(null);

        await act(async () => {
            root.render(<ApkUpdateNotice />);
        });

        expect(spy).toHaveBeenCalledWith("1.5.0");
        expect(container.textContent).toBe("");
    });

    it("shows the update button when a newer APK is found on GitHub and hides on dismiss", async () => {
        window.history.replaceState(null, "", "/?apkVersion=1.4.0");
        vi.spyOn(apkUpdate, "checkForApkUpdate").mockResolvedValue({
            installedVersion: "1.4.0",
            latestVersion: "1.5.0",
            downloadUrl:
                "https://github.com/JanR99/jan-website-react/releases/download/v1.5.0/jans-website-v1.5.0.apk",
            releaseUrl: "https://github.com/JanR99/jan-website-react/releases/tag/v1.5.0",
        });

        await act(async () => {
            root.render(<ApkUpdateNotice />);
        });

        expect(container.textContent).toContain("App-Update verfügbar");
        expect(container.textContent).toContain("v1.5.0");
        expect(container.textContent).toContain("v1.4.0");

        const downloadLink = container.querySelector<HTMLAnchorElement>('a[href$=".apk"]');
        expect(downloadLink?.textContent).toContain("Update laden");
        expect(downloadLink?.href).toBe(
            "https://github.com/JanR99/jan-website-react/releases/download/v1.5.0/jans-website-v1.5.0.apk",
        );

        const closeBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Update-Hinweis schließen"]')!;
        await act(async () => {
            closeBtn.click();
        });

        expect(container.textContent).toBe("");
    });
});
