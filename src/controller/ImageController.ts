import { apiClient, buildUrl } from "./APIClient.ts";

const UPLOAD_PREFIX = "uploads/";

export default class ImageController {

    static uploadImage(file: File): Promise<ImageUploadResponse> {
        return apiClient.postFile<ImageUploadResponse>("/api/images/upload", file);
    }

    static getImageUrl(image: string): string {
        const id = image.startsWith(UPLOAD_PREFIX) ? image.slice(UPLOAD_PREFIX.length) : image;
        return buildUrl("/api/images/{id}", { id });
    }
}
