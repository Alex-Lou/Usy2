package com.memocat.asset;

import com.memocat.web.ContentValidationException;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;

/**
 * Validates a video sent from the phone. The type comes from the content's
 * signature only (MP4 and MOV from phones, WebM from some browsers, 3GP from
 * older phones); the stored content type is ours, never the client's.
 */
@Component
public class VideoUploadValidator {

    /** About 30 s to 1 min of phone video; the server's upload limit is set just above. */
    public static final long MAX_SIZE_BYTES = 50L * 1024 * 1024;

    public record VideoType(String extension, String contentType) {
    }

    public VideoType validate(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ContentValidationException("Aucune vidéo reçue");
        }
        if (file.getSize() > MAX_SIZE_BYTES) {
            throw new ContentValidationException("Vidéo trop lourde (max 50 Mo)");
        }
        byte[] h = head(file);
        if (startsWith(h, 0, 0x1A, 0x45, 0xDF, 0xA3)) {
            return new VideoType("webm", "video/webm");
        }
        if (startsWith(h, 4, 'f', 't', 'y', 'p')) {
            String brand = new String(h, 8, 4, java.nio.charset.StandardCharsets.US_ASCII);
            if (brand.startsWith("qt")) {
                return new VideoType("mov", "video/quicktime");
            }
            if (brand.startsWith("3g")) {
                return new VideoType("3gp", "video/3gpp");
            }
            if (brand.startsWith("M4A") || brand.startsWith("M4B")) {
                throw new ContentValidationException("C'est un fichier audio : envoie-le avec « Audio »");
            }
            return new VideoType("mp4", "video/mp4");
        }
        throw new ContentValidationException("Format vidéo non reconnu (MP4, MOV, WebM, 3GP)");
    }

    private static byte[] head(MultipartFile file) {
        try (InputStream in = file.getInputStream()) {
            return in.readNBytes(12);
        } catch (IOException e) {
            throw new ContentValidationException("Lecture de la vidéo impossible");
        }
    }

    private static boolean startsWith(byte[] data, int offset, int... prefix) {
        if (data.length < offset + prefix.length) {
            return false;
        }
        for (int i = 0; i < prefix.length; i++) {
            if ((data[offset + i] & 0xFF) != prefix[i]) {
                return false;
            }
        }
        return true;
    }
}
