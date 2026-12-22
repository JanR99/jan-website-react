package de.jan.travel;

import com.googlecode.objectify.annotation.Entity;
import de.jan.image.StoredImage;

/**
 * A small version of a TravelPhoto for the tiles (gallery, folder cards, home page), stored under the id
 * of the photo. Created on upload by TravelPhotoPreviewRepository.create; not part of a backup, since it
 * is recreated when photos are restored.
 */
@Entity
public class TravelPhotoPreview extends StoredImage {

    @SuppressWarnings("unused")
    public TravelPhotoPreview() {

    }

    public TravelPhotoPreview(Long photoId, byte[] data, String contentType) {
        super(photoId, data, contentType);
    }
}
