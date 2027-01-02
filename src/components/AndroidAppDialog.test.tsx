import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AndroidAppDialog from "./AndroidAppDialog.tsx";
import * as apkUpdate from "../utils/apkUpdate.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
});

describe("AndroidAppDialog", () => {
    it("shows the direct APK download button when a release with an .apk exists", async () => {
        vi.spyOn(apkUpdate, "fetchLatestApkRelease").mockResolvedValue({
            version: "1.5.0",
            downloadUrl:
                "https://github.com/JanR99/jan-website-react/releases/download/v1.5.0/jans-website-v1.5.0.apk",
            releaseUrl: "https://github.com/JanR99/jan-website-react/releases/tag/v1.5.0",
        });

        await act(async () => {
            root.render(
                <MemoryRouter>
                    <AndroidAppDialog open onClose={() => {}} />
                </MemoryRouter>,
            );
        });

        expect(document.body.textContent).toContain("Aktuelle Version: v1.5.0");
        const downloadLink = document.body.querySelector<HTMLAnchorElement>('a[href$=".apk"]');
        expect(downloadLink?.textContent).toContain("APK herunterladen (v1.5.0)");
        expect(downloadLink?.href).toBe(
            "https://github.com/JanR99/jan-website-react/releases/download/v1.5.0/jans-website-v1.5.0.apk",
        );
    });

    it("falls back to the GitHub Releases page when no APK release is available yet", async () => {
        vi.spyOn(apkUpdate, "fetchLatestApkRelease").mockResolvedValue(null);

        await act(async () => {
            root.render(
                <MemoryRouter>
                    <AndroidAppDialog open onClose={() => {}} />
                </MemoryRouter>,
            );
        });

        const releasesLink = document.body.querySelector<HTMLAnchorElement>(
            `a[href="${apkUpdate.GITHUB_RELEASES_PAGE_URL}"]`,
        );
        expect(releasesLink?.textContent).toContain("Zu den GitHub Releases");
    });
});
