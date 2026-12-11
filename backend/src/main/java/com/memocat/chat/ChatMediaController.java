package com.memocat.chat;

import com.memocat.asset.AssetService;
import com.memocat.chat.dto.MediaPageDto;
import com.memocat.chat.dto.MediaSelection;
import com.memocat.chat.dto.MediaSummaryDto;
import com.memocat.chat.dto.MessageDto;
import com.memocat.web.CommonError;
import com.memocat.web.ResourceNotFoundException;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.Principal;
import java.time.LocalDate;
import java.util.List;

/** MemoChat's media gallery (Infos › Médias partagés): see, download, delete. */
@RestController
@RequestMapping("/api/messages/media")
public class ChatMediaController {

    private final ChatMediaService media;
    private final MediaDownloadTokens tokens;
    private final SimpMessagingTemplate messaging;
    private final AssetService assets;

    public ChatMediaController(ChatMediaService media, MediaDownloadTokens tokens, SimpMessagingTemplate messaging,
                               AssetService assets) {
        this.media = media;
        this.tokens = tokens;
        this.messaging = messaging;
        this.assets = assets;
    }

    public record DownloadLink(String url) {
    }

    /** {@code kind}: visual, audio or file; {@code sort}: recent or size. */
    @GetMapping
    public MediaPageDto page(Principal principal, @RequestParam(defaultValue = "visual") String kind,
                             @RequestParam(defaultValue = "recent") String sort,
                             @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "60") int size) {
        return media.page(principal.getName(), kind, sort, page, size);
    }

    @GetMapping("/summary")
    public MediaSummaryDto summary() {
        return media.summary();
    }

    /** Deletes one's own files; the messages they leave are shown again live on both screens. */
    @PostMapping("/delete")
    public List<MessageDto> delete(Principal principal, @Valid @RequestBody MediaSelection selection) {
        List<MessageDto> changed = media.delete(principal.getName(), selection.assetIds());
        changed.forEach(m -> messaging.convertAndSend(MessageController.EDITED_TOPIC, m)); // committed by now
        return changed;
    }

    @PostMapping("/download-link")
    public DownloadLink downloadLink(@Valid @RequestBody MediaSelection selection) {
        return new DownloadLink("/api/messages/media/download?token=" + tokens.issue(media.checkDownload(selection.assetIds())));
    }

    /** Public route (the token is the key): see SecurityConfig. Streams the ZIP as it is written. */
    @GetMapping("/download")
    public void download(@RequestParam String token, HttpServletResponse response) throws IOException {
        List<Long> assetIds = tokens.redeem(token)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.LINK_EXPIRED));
        response.setContentType("application/zip");
        response.setHeader("Content-Disposition", "attachment; filename=\"memochat-medias-" + LocalDate.now() + ".zip\"");
        response.setHeader("Cache-Control", "no-store");
        media.writeZip(assetIds, response.getOutputStream());
    }

    /**
     * One file of the conversation, opened in the Android apps: their web view can neither
     * save nor show a file itself, so the phone's browser downloads it from this link.
     */
    @PostMapping("/{assetId}/file-link")
    public DownloadLink fileLink(@PathVariable Long assetId) {
        return new DownloadLink("/api/messages/media/file?token=" + tokens.issue(media.checkDownload(List.of(assetId))));
    }

    /** Public route (the token is the key): see SecurityConfig. Always a download, sandboxed like AssetController's. */
    @GetMapping("/file")
    public ResponseEntity<Resource> file(@RequestParam String token, HttpServletResponse raw) {
        List<Long> assetIds = tokens.redeem(token).filter(ids -> ids.size() == 1)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.LINK_EXPIRED));
        AssetService.ServedFile served = assets.serve(assetIds.get(0));
        raw.addHeader("Content-Security-Policy", "sandbox");
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(served.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename(served.filename(), StandardCharsets.UTF_8).build().toString())
                .cacheControl(CacheControl.noStore())
                .body(served.body());
    }
}
