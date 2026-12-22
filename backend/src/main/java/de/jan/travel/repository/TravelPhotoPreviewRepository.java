package de.jan.travel.repository;

import de.jan.image.ImageScaler;
import de.jan.image.ImageType;
import de.jan.image.StoredImage;
import de.jan.travel.TravelPhotoPreview;
import de.jan.travel.TravelPhotoPreviewDAO;
import org.springframework.stereotype.Component;

@Component
public class TravelPhotoPreviewRepository {

    /** Shorter side of the small version: fills a 256 px tile on screens with twice the pixel density. */
    public static final int PREVIEW_SIZE = 512;

    private final TravelPhotoPreviewDAO previewDAO = new TravelPhotoPreviewDAO();
    private final TravelPhotoFileRepository fileRepository;

    public TravelPhotoPreviewRepository(TravelPhotoFileRepository fileRepository) {
        this.fileRepository = fileRepository;
    }

    /**
     * Creates and stores the small preview right when an admin uploads a photo, so public GET requests
     * never run image decoding or write to Datastore. Does nothing if the photo is small or unreadable (e.g. WebP).
     */
    public void create(Long photoId, byte[] data) {
        byte[] scaled = ImageScaler.scaleDown(data, PREVIEW_SIZE);
        if (scaled != null) {
            previewDAO.save(new TravelPhotoPreview(photoId, scaled, ImageType.JPEG.contentType()));
        }
    }

    /**
     * The stored small version of a photo for the tiles, or the photo itself when no smaller version exists
     * (small photo, WebP, or uploaded before previews existed). Null if there is no photo.
     */
    public StoredImage get(Long photoId) {
        TravelPhotoPreview stored = previewDAO.get(photoId);
        if (stored != null) {
            return stored;
        }
        return fileRepository.get(photoId);
    }

    public void delete(Long photoId) {
        previewDAO.delete(photoId);
    }
}
