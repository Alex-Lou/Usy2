package com.memocat.asset;

import com.memocat.asset.dto.AssetDto;
import com.memocat.asset.dto.StorageUsageDto;
import com.memocat.domain.Asset;
import com.memocat.domain.AssetContent;
import com.memocat.domain.User;
import com.memocat.repository.AssetContentRepository;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Uploads and serves files (images and documents). Bytes are stored in the
 * database (see {@link AssetContent}) so they survive restarts on hosts with an
 * ephemeral local disk. Validation lives in {@link ImageUploadValidator},
 * {@link DocumentUploadValidator} and {@link AudioUploadValidator}; a storage quota keeps the (small, free)
 * database from filling up.
 */
@Service
public class AssetService {

    private final AssetRepository assetRepository;
    private final AssetContentRepository assetContentRepository;
    private final UserRepository userRepository;
    private final ImageUploadValidator imageUploadValidator;
    private final DocumentUploadValidator documentUploadValidator;
    private final AudioUploadValidator audioUploadValidator;
    private final VideoUploadValidator videoUploadValidator;
    private final AssetBytes assetBytes;
    private final long quotaBytes;

    public AssetService(AssetRepository assetRepository,
                        AssetContentRepository assetContentRepository,
                        UserRepository userRepository,
                        ImageUploadValidator imageUploadValidator,
                        DocumentUploadValidator documentUploadValidator,
                        AudioUploadValidator audioUploadValidator, VideoUploadValidator videoUploadValidator,
                        AssetBytes assetBytes,
                        @Value("${memocat.storage.quota-mb:800}") long quotaMb) {
        this.assetRepository = assetRepository;
        this.assetContentRepository = assetContentRepository;
        this.userRepository = userRepository;
        this.imageUploadValidator = imageUploadValidator;
        this.documentUploadValidator = documentUploadValidator;
        this.audioUploadValidator = audioUploadValidator;
        this.videoUploadValidator = videoUploadValidator;
        this.assetBytes = assetBytes;
        this.quotaBytes = quotaMb * 1024 * 1024;
    }

    @Transactional
    public AssetDto upload(String username, MultipartFile file, String effect) {
        String extension = imageUploadValidator.validate(file);
        return store(username, file, file.getOriginalFilename(), extension, file.getContentType(), PhotoEffects.validate(effect));
    }

    @Transactional
    public AssetDto uploadDocument(String username, MultipartFile file) {
        DocumentUploadValidator.DocumentType type = documentUploadValidator.validate(file);
        return store(username, file, file.getOriginalFilename(), type.extension(), type.contentType(), null);
    }

    /** A voice message; stored under a neutral name, whatever the client sent. */
    @Transactional
    public AssetDto uploadAudio(String username, MultipartFile file) {
        AudioUploadValidator.AudioType type = audioUploadValidator.validate(file);
        return store(username, file, "vocal." + type.extension(), type.extension(), type.contentType(), null);
    }

    /** An audio file picked on the device (a song…); keeps its name to show in the bubble. */
    @Transactional
    public AssetDto uploadAudioFile(String username, MultipartFile file) {
        AudioUploadValidator.AudioType type = audioUploadValidator.validateFile(file);
        return store(username, file, file.getOriginalFilename(), type.extension(), type.contentType(), null);
    }

    /**
     * A video picked on the device (up to 100 MB); keeps its name. Never whole in memory: the
     * upload (kept on disk by the server while it arrives) goes to the database as it is read.
     */
    @Transactional
    public AssetDto uploadVideo(String username, MultipartFile file) {
        VideoUploadValidator.VideoType type = videoUploadValidator.validate(file);
        long size = file.getSize();
        User uploader = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
        if (assetRepository.totalSizeBytes() + size > quotaBytes) {
            throw new ContentValidationException(AssetError.STORAGE_FULL);
        }
        String key = UUID.randomUUID() + "." + type.extension();
        Asset asset = assetRepository.saveAndFlush(new Asset(
                key,
                safeName(file.getOriginalFilename(), key),
                type.contentType(),
                size,
                uploader));
        try (InputStream in = file.getInputStream()) {
            assetBytes.insert(asset.getId(), in, size);
        } catch (IOException e) {
            throw new ContentValidationException(AssetError.FILE_UNREADABLE);
        }
        return AssetDto.from(asset);
    }

    @Transactional(readOnly = true)
    public StorageUsageDto usage() {
        return new StorageUsageDto(assetRepository.totalSizeBytes(), quotaBytes);
    }

    /** A GIF fetched from the GIF search (see GifService), stored like an uploaded one. */
    @Transactional
    public AssetDto storeGif(String username, byte[] bytes, String name) {
        if (bytes.length < 6 || bytes[0] != 'G' || bytes[1] != 'I' || bytes[2] != 'F') {
            throw new ContentValidationException(AssetError.GIF_UNREACHABLE);
        }
        return store(username, bytes, name, "gif", "image/gif", null);
    }

    private AssetDto store(String username, MultipartFile file, String originalName, String extension,
                           String contentType, String effect) {
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw new ContentValidationException(AssetError.FILE_UNREADABLE);
        }
        return store(username, bytes, originalName, extension, contentType, effect);
    }

    private AssetDto store(String username, byte[] content, String originalName, String extension,
                           String contentType, String effect) {
        // Where a photo was taken stays with us (see ExifGps).
        byte[] bytes = "image/jpeg".equals(contentType) ? ExifGps.scrub(content) : content;
        User uploader = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
        if (assetRepository.totalSizeBytes() + bytes.length > quotaBytes) {
            throw new ContentValidationException(AssetError.STORAGE_FULL);
        }

        // Logical key kept unique for the asset row; no longer a filesystem path.
        String key = UUID.randomUUID() + "." + extension;
        Asset asset = assetRepository.save(new Asset(
                key,
                safeName(originalName, key),
                contentType,
                bytes.length,
                uploader));
        asset.setEffect(effect);
        if (contentType.startsWith("image/")) {
            setDimensions(asset, bytes);
        }
        assetContentRepository.save(new AssetContent(asset.getId(), bytes));
        return AssetDto.from(asset);
    }

    /** Fills in the size of an image stored before sizes were recorded (see AssetDimensionsBackfill). */
    @Transactional
    public void fillDimensions(Long assetId) {
        Asset asset = assetRepository.findById(assetId)
                .orElseThrow(() -> new ResourceNotFoundException(AssetError.NOT_FOUND));
        assetContentRepository.findById(assetId).ifPresent(content -> setDimensions(asset, content.getBytes()));
    }

    private static void setDimensions(Asset asset, byte[] bytes) {
        ImageDimensions d = ImageDimensions.read(bytes);
        if (d != null) {
            asset.setDimensions(d.width(), d.height());
        }
    }

    /** File name shown and offered on download: no path, no control characters, bounded. */
    static String safeName(String original, String fallback) {
        String name = StringUtils.getFilename(original);
        if (name == null) {
            return fallback;
        }
        name = name.replaceAll("[\\p{Cntrl}\\\\/]", "").strip();
        if (name.length() > 120) {
            String ext = StringUtils.getFilenameExtension(name);
            name = ext == null || ext.length() > 10 ? name.substring(0, 120)
                    : name.substring(0, 119 - ext.length()) + "." + ext;
        }
        return name.isEmpty() ? fallback : name;
    }

    /**
     * The file to send. Images (5 MB at most, a GIF slowed down, see GifLoops) come whole; anything
     * else (videos up to 100 MB, documents, audio) is read from the database a piece at a time as it
     * is sent (see AssetBytes), never whole in memory.
     */
    @Transactional(readOnly = true)
    public ServedFile serve(Long assetId) {
        Asset asset = assetRepository.findById(assetId)
                .orElseThrow(() -> new ResourceNotFoundException(AssetError.NOT_FOUND));
        if (!asset.getContentType().startsWith("image/")) {
            long length = assetBytes.length(assetId)
                    .orElseThrow(() -> new ResourceNotFoundException(AssetError.CONTENT_NOT_FOUND));
            return new ServedFile(assetBytes.resource(assetId, length), asset.getContentType(), asset.getOriginalFilename());
        }
        AssetContent content = assetContentRepository.findById(assetId)
                .orElseThrow(() -> new ResourceNotFoundException(AssetError.CONTENT_NOT_FOUND));
        byte[] bytes = content.getBytes();
        if ("image/gif".equals(asset.getContentType())) {
            bytes = GifLoops.limit(bytes, GifLoops.REPEATS); // a few times, then it rests
        }
        return new ServedFile(bytes, asset.getContentType(), asset.getOriginalFilename());
    }

    /** Fails fast when the file is gone (before a download link is handed out). */
    public void checkExists(Long assetId) {
        if (!assetRepository.existsById(assetId)) {
            throw new ResourceNotFoundException(AssetError.NOT_FOUND);
        }
    }

    /**
     * A small copy of a photo for the media gallery's grid (see Thumbnails); the photo
     * itself when none can be made. Only for images. No transaction around it: the photo is read
     * (its bytes come with it), then the database connection goes back at once, never held while
     * the thumbnail waits its turn (two made at a time) and is made: many asked together must not
     * take every connection and hold the whole app up.
     */
    public ServedFile thumbnail(Long assetId) {
        ServedFile kept = madeThumbnails.get(assetId);
        if (kept != null) {
            if (assetRepository.existsById(assetId)) {
                return kept; // made before: neither the photo read nor decoded again
            }
            madeThumbnails.remove(assetId); // (gone since: a wiped message's photo)
            throw new ResourceNotFoundException(AssetError.NOT_FOUND);
        }
        Asset asset = assetRepository.findById(assetId)
                .orElseThrow(() -> new ResourceNotFoundException(AssetError.NOT_FOUND));
        if (!asset.getContentType().startsWith("image/")) {
            throw new ResourceNotFoundException(AssetError.NO_THUMBNAIL);
        }
        AssetContent content = assetContentRepository.findById(assetId)
                .orElseThrow(() -> new ResourceNotFoundException(AssetError.CONTENT_NOT_FOUND));
        byte[] small = Thumbnails.of(content.getBytes());
        if (small == null) {
            return new ServedFile(content.getBytes(), asset.getContentType(), asset.getOriginalFilename());
        }
        ServedFile made = new ServedFile(small, "image/jpeg", asset.getOriginalFilename());
        madeThumbnails.put(assetId, made);
        return made;
    }

    /**
     * The small copies made lately (a photo never changes): the profile photos and the grids ask
     * for the same ones again and again, each time the photo read whole from the database and
     * decoded. The {@link #KEPT_THUMBNAILS} last ones are kept (about 30 KB each, a few MB in all).
     */
    static final int KEPT_THUMBNAILS = 200;
    private final Map<Long, ServedFile> madeThumbnails = Collections.synchronizedMap(new LinkedHashMap<>(64, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<Long, ServedFile> eldest) {
            return size() > KEPT_THUMBNAILS;
        }
    });

    /** A file to send: {@code body} whole in memory (an image) or read as it is sent (see AssetBytes). */
    public record ServedFile(Resource body, String contentType, String filename) {

        public ServedFile(byte[] content, String contentType, String filename) {
            this(new ByteArrayResource(content), contentType, filename);
        }

        /** Only images are shown inline; everything else is a download. */
        public boolean inline() {
            return contentType.startsWith("image/");
        }
    }
}
