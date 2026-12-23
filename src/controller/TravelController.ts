import { apiClient, buildUrl, type ApiReader } from "./APIClient.ts";

export default class TravelController {

    /** @param api storedApi for the list as it was stored on an earlier visit; that fails when there is none */
    static async listFolders(api: ApiReader = apiClient): Promise<TravelFolder[]> {
        return (await api.get<TravelFolder[]>("/api/travel/folders/list")) ?? [];
    }

    static createFolder(req: TravelFolderRequest): Promise<TravelFolder> {
        return apiClient.post<TravelFolder>("/api/travel/folders/create", { body: req });
    }

    static updateFolder(id: number, req: TravelFolderRequest): Promise<TravelFolder> {
        return apiClient.post<TravelFolder>("/api/travel/folders/update", { params: { id }, body: req });
    }

    /** An empty text removes it. */
    static setText(id: number, text: string): Promise<TravelFolder> {
        return apiClient.post<TravelFolder>("/api/travel/folders/setText", { params: { id }, body: { text } });
    }

    static setCover(id: number, photoId: number): Promise<TravelFolder> {
        return apiClient.post<TravelFolder>("/api/travel/folders/setCover", { params: { id, photoId } });
    }

    /** Puts the photos of a folder into a new order; photoIds are all of them, each one once. */
    static setPhotoOrder(id: number, photoIds: number[]): Promise<TravelFolder> {
        return apiClient.post<TravelFolder>("/api/travel/folders/setPhotoOrder", { params: { id }, body: { photoIds } });
    }

    static deleteFolder(id: number): Promise<void> {
        return apiClient.post<void>("/api/travel/folders/delete", { params: { id } });
    }

    /** The file comes from resizeTravelPhoto; returns the folder with the new photo. */
    static uploadPhoto(folderId: number, file: File): Promise<TravelFolder> {
        return apiClient.postFile<TravelFolder>("/api/travel/photos/upload", file, { folderId });
    }

    /** An empty caption removes it; returns the folder with the changed photo. */
    static setCaption(photoId: number, caption: string): Promise<TravelFolder> {
        return apiClient.post<TravelFolder>("/api/travel/photos/setCaption", { params: { id: photoId }, body: { caption } });
    }

    static deletePhoto(id: number): Promise<void> {
        return apiClient.post<void>("/api/travel/photos/delete", { params: { id } });
    }

    /**
     * The photo for <img src>: the whole one for the large view, with preview the small version for tiles like
     * the gallery, folder cards and home page (shorter side 512 px). Without preview the query is left out,
     * so the whole photo keeps the URL it is cached under.
     */
    static photoUrl(photoId: number, preview = false): string {
        return buildUrl("/api/travel/photos/{id}", { id: photoId, preview: preview || undefined });
    }
}
