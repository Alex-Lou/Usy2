package com.memocat.asset;

import com.memocat.asset.dto.AssetDto;
import com.memocat.asset.dto.StorageUsageDto;
import com.memocat.chat.MediaDownloadTokens;
import com.memocat.web.CommonError;
import com.memocat.web.ResourceNotFoundException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.io.Resource;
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

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.Principal;
import java.time.Duration;
import java.util.List;

@RestController
@RequestMapping("/api/assets")
public class AssetController {

    private final AssetService assetService;
    private final MediaDownloadTokens tokens;

    public AssetController(AssetService assetService, MediaDownloadTokens tokens) {
        this.assetService = assetService;
        this.tokens = tokens;
    }

    public record DownloadLink(String url) {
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
    public ResponseEntity<Resource> thumbnail(@PathVariable Long id) {
        AssetService.ServedFile served = assetService.thumbnail(id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(served.contentType()))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePrivate())
                .body(served.body());
    }

    /**
     * Images are shown inline. Documents are always downloads, sandboxed in
     * case one is opened directly, so their content can never run in the app.
     */
    @GetMapping("/{id}")
    public ResponseEntity<Resource> serve(@PathVariable Long id, HttpServletResponse raw) {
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
        return response.body(served.body());
    }

    /**
     * « Enregistrer » a photo in the Android apps: their web view can't save a file itself,
     * so the phone's browser downloads it from this link, valid a few minutes.
     */
    @PostMapping("/{id}/download-link")
    public DownloadLink downloadLink(@PathVariable Long id) {
        assetService.checkExists(id);
        return new DownloadLink("/api/assets/download?token=" + tokens.issue(List.of(id)));
    }

    /** Public route (the token is the key): see SecurityConfig. Always a download, sandboxed. */
    @GetMapping("/download")
    public void download(@RequestParam String token, HttpServletRequest request, HttpServletResponse raw) throws IOException {
        Long id = tokens.redeem(token).filter(ids -> ids.size() == 1).map(ids -> ids.get(0))
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.LINK_EXPIRED));
        writeAttachment(assetService.serve(id), request, raw);
    }

    /**
     * Writes a file reached by a download link, whole, in one response. Not a Resource body:
     * Spring would announce « Accept-Ranges: bytes », and phone download managers (Xiaomi's)
     * would then fetch it in pieces. Asked with HEAD (a download manager checking first): the
     * headers alone, the file is not read.
     */
    public static void writeAttachment(AssetService.ServedFile served, HttpServletRequest request,
                                       HttpServletResponse raw) throws IOException {
        Resource body = served.body();
        raw.setContentType(served.contentType());
        raw.setHeader(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                .filename(served.filename(), StandardCharsets.UTF_8).build().toString());
        raw.setHeader(HttpHeaders.CACHE_CONTROL, CacheControl.noStore().getHeaderValue());
        raw.addHeader("Content-Security-Policy", "sandbox");
        raw.setContentLengthLong(body.contentLength());
        if ("HEAD".equals(request.getMethod())) {
            return;
        }
        try (InputStream in = body.getInputStream()) {
            in.transferTo(raw.getOutputStream());
        }
    }
}
