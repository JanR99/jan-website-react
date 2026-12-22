package de.jan.image;

import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.util.zip.CRC32;

import static org.junit.jupiter.api.Assertions.*;

class ImageScalerTest {

    @Test
    void scaleDown_scalesLargeImageToShortSide() throws IOException {
        byte[] jpeg = jpeg(1600, 1200);

        byte[] scaled = ImageScaler.scaleDown(jpeg, 512);

        assertNotNull(scaled);
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(scaled));
        assertEquals(683, image.getWidth());
        assertEquals(512, image.getHeight());
    }

    @Test
    void scaleDown_returnsNullWhenAlreadySmallEnough() throws IOException {
        assertNull(ImageScaler.scaleDown(jpeg(600, 400), 512));
    }

    @Test
    void scaleDown_rejectsPixelFloodBeforeDecoding() throws IOException {
        // valid PNG header claiming 20000 x 20000 pixels (~1.6 GB uncompressed) in just 33 bytes
        byte[] bomb = pngHeaderOnly(20_000, 20_000);
        assertNull(ImageScaler.scaleDown(bomb, 512));

        // exceeds MAX_PIXELS (25 MP) while within MAX_DIMENSION
        byte[] tooManyPixels = pngHeaderOnly(6_000, 6_000);
        assertNull(ImageScaler.scaleDown(tooManyPixels, 512));
    }

    @Test
    void scaleDown_returnsNullForEmptyOrBrokenData() {
        assertNull(ImageScaler.scaleDown(null, 512));
        assertNull(ImageScaler.scaleDown(new byte[0], 512));
        assertNull(ImageScaler.scaleDown(new byte[]{1, 2, 3, 4}, 512));
    }

    private static byte[] jpeg(int width, int height) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "jpeg", out);
        return out.toByteArray();
    }

    /** Minimal PNG signature + valid IHDR chunk with arbitrary dimensions and no image data. */
    private static byte[] pngHeaderOnly(int width, int height) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        DataOutputStream data = new DataOutputStream(out);
        data.write(new byte[]{(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A});
        ByteArrayOutputStream ihdr = new ByteArrayOutputStream();
        DataOutputStream ihdrData = new DataOutputStream(ihdr);
        ihdrData.writeBytes("IHDR");
        ihdrData.writeInt(width);
        ihdrData.writeInt(height);
        ihdrData.writeByte(8); // bit depth
        ihdrData.writeByte(2); // truecolor RGB
        ihdrData.writeByte(0); // compression
        ihdrData.writeByte(0); // filter
        ihdrData.writeByte(0); // interlace
        byte[] chunk = ihdr.toByteArray();
        CRC32 crc = new CRC32();
        crc.update(chunk);
        data.writeInt(13);
        data.write(chunk);
        data.writeInt((int) crc.getValue());
        return out.toByteArray();
    }
}
