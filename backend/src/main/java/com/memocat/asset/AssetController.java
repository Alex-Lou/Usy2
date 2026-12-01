package com.memocat.asset;

import com.memocat.asset.dto.AssetDto;
import com.memocat.asset.dto.StorageUsageDto;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.security.Principal;
import java.time.Duration;

@RestController
@RequestMapping("/api/assets")
public class AssetController {

    private final AssetService assetService;

    public AssetController(AssetService assetService) {
        this.assetService = assetService;
    }

    @PostMapping
    public AssetDto upload(Principal principal, @RequestParam("file") MultipartFile file,
                           @RequestParam(value = "effect", required = false) String effect) {
        return assetService.upload(principal.getName(), file, effect);
    }

    @PostMapping("/documents")
    public AssetDto uploadDocument(Principal principal, @RequestParam("file") MultipartFile file) {
        return assetService.uploadDocument(principal.getName(), file);
    }

    @PostMapping("/audio")
    public AssetDto uploadAudio(Principal principal, @RequestParam("file") MultipartFile file) {
        return assetService.uploadAudio(principal.getName(), file);
    }

    @PostMapping("/audio-files")
    public AssetDto uploadAudioFile(Principal principal, @RequestParam("file") MultipartFile file) {
        return assetService.uploadAudioFile(principal.getName(), file);
    }

    @PostMapping("/videos")
    public AssetDto uploadVideo(Principal principal, @RequestParam("file") MultipartFile file) {
        return assetService.uploadVideo(principal.getName(), file);
    }

    @GetMapping("/usage")
    public StorageUsageDto usage() {
        return assetService.usage();
    }

    /** A small copy of a photo, for the media gallery's grid (only images). */
    @GetMapping("/{id}/thumb")
    public ResponseEntity<byte[]> thumbnail(@PathVariable Long id) {
        AssetService.ServedFile served = assetService.thumbnail(id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(served.contentType()))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate())
                .body(served.content());
    }

    /**
     * Images are shown inline. Documents are always downloads, sandboxed in
     * case one is opened directly, so their content can never run in the app.
     */
    @GetMapping("/{id}")
    public ResponseEntity<byte[]> serve(@PathVariable Long id, HttpServletResponse raw) {
        AssetService.ServedFile served = assetService.serve(id);
        ResponseEntity.BodyBuilder response = ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(served.contentType()))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate());
        if (!served.inline()) {
            response.header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                            .filename(served.filename(), StandardCharsets.UTF_8).build().toString());
            // Added straight on the response: the app-wide policy is already there, and the
            // browser enforces both (an entity header of the same name would be dropped).
            raw.addHeader("Content-Security-Policy", "sandbox");
        }
        return response.body(served.content());
    }
}
