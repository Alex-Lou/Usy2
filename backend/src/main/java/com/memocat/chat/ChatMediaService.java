package com.memocat.chat;

import com.memocat.chat.dto.MediaItemDto;
import com.memocat.chat.dto.MediaPageDto;
import com.memocat.chat.dto.MediaSummaryDto;
import com.memocat.chat.dto.MessageDto;
import com.memocat.couple.CoupleClock;
import com.memocat.domain.Asset;
import com.memocat.domain.Message;
import com.memocat.domain.User;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.MessageExtraAttachmentRepository;
import com.memocat.repository.MessageRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ForbiddenException;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.OutputStream;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * MemoChat's media gallery (« Médias partagés »): every photo, video, audio and file of the
 * conversation, to see them at a glance, download some as a ZIP, or free room in the
 * database by deleting one's own (the bubble keeps a « Photo supprimée » mark).
 */
@Service
public class ChatMediaService {

    /** Files picked at once (to download or delete). */
    public static final int MAX_SELECTION = 200;
    private static final int MAX_PAGE_SIZE = 90;
    private static final DateTimeFormatter ZIP_DATE = DateTimeFormatter.ofPattern("yyyy-MM-dd_HHmmss", Locale.ROOT);

    private final ChatMediaQueries queries;
    private final UserRepository userRepository;
    private final MessageRepository messageRepository;
    private final AssetRepository assetRepository;
    private final MessageExtraAttachmentRepository extraRepository;
    private final MessageService messageService;
    private final CoupleClock clock;

    public ChatMediaService(ChatMediaQueries queries, UserRepository userRepository, MessageRepository messageRepository,
                            AssetRepository assetRepository,
                            MessageExtraAttachmentRepository extraRepository, MessageService messageService,
                            CoupleClock clock) {
        this.queries = queries;
        this.userRepository = userRepository;
        this.messageRepository = messageRepository;
        this.assetRepository = assetRepository;
        this.extraRepository = extraRepository;
        this.messageService = messageService;
        this.clock = clock;
    }

    /** {@code kind}: visual (photos and videos), audio or file; {@code sort}: recent or size. */
    @Transactional(readOnly = true)
    public MediaPageDto page(String username, String kind, String sort, int page, int size) {
        User me = user(username);
        int limit = size <= 0 ? 60 : Math.min(size, MAX_PAGE_SIZE);
        int offset = Math.max(page, 0) * limit;
        List<MediaItemDto> items = queries.page(kind(kind), "size".equals(sort), offset, limit + 1, me.getId());
        boolean hasMore = items.size() > limit;
        return new MediaPageDto(hasMore ? items.subList(0, limit) : items, hasMore);
    }

    @Transactional(readOnly = true)
    public MediaSummaryDto summary() {
        return queries.summary();
    }

    /**
     * Its sender deletes these files: each leaves its message (a mark of its kind stays),
     * then is erased for good unless something else still uses it (see ChatMediaQueries).
     * Only one's own files; all or nothing.
     * @return the messages as they now are, to show them again live on both screens
     */
    @Transactional
    public List<MessageDto> delete(String username, List<Long> assetIds) {
        User me = user(username);
        List<ChatMediaQueries.Holding> holdings = holdingsOf(assetIds);
        if (holdings.stream().anyMatch(h -> h.senderId() != me.getId())) {
            throw new ForbiddenException(ChatError.MEDIA_DELETE_NOT_YOURS);
        }
        Set<Long> messageIds = new LinkedHashSet<>();
        for (ChatMediaQueries.Holding h : holdings) {
            Message message = messageRepository.findById(h.messageId())
                    .orElseThrow(() -> new ResourceNotFoundException(ChatError.MESSAGE_NOT_FOUND));
            Asset asset = assetRepository.findById(h.assetId())
                    .orElseThrow(() -> new ResourceNotFoundException(ChatError.MEDIA_NOT_FOUND));
            boolean first = message.getAttachment() != null && message.getAttachment().getId().equals(asset.getId());
            if (!first) {
                extraRepository.deleteByMessageIdAndAssetId(message.getId(), asset.getId());
            }
            message.removeFile(asset, mark(h.contentType()));
            messageIds.add(message.getId());
        }
        messageRepository.flush(); // the checks below read the database
        for (Long assetId : new LinkedHashSet<>(holdings.stream().map(ChatMediaQueries.Holding::assetId).toList())) {
            if (!queries.usedAnywhere(assetId)) {
                assetRepository.deleteById(assetId); // its bytes go with it (on delete cascade)
            }
        }
        assetRepository.flush();
        return messageIds.stream().map(messageService::view).toList();
    }

    /** Checks the files picked for a download: files of the conversation only. */
    @Transactional(readOnly = true)
    public List<Long> checkDownload(List<Long> assetIds) {
        holdingsOf(assetIds);
        return assetIds.stream().filter(Objects::nonNull).distinct().toList();
    }

    /**
     * The picked files in a ZIP, each named after when it was sent (2026-05-14_183205_photo.jpg).
     * One file at a time, outside any transaction: a slow download holds no connection.
     */
    public void writeZip(List<Long> assetIds, OutputStream out) throws IOException {
        Set<String> names = new HashSet<>();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            for (Long id : assetIds) {
                ChatMediaQueries.StoredFile file = queries.file(id).orElse(null);
                if (file == null) {
                    continue; // deleted meanwhile
                }
                zip.putNextEntry(new ZipEntry(unique(names, zipName(file.createdAt(), file.filename()))));
                queries.copyBytes(id, zip);
                zip.closeEntry();
            }
        }
    }

    String zipName(Instant sentAt, String filename) {
        String cleaned = filename == null ? "" : filename.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_")
                .replaceAll("^\\.+", "").strip();
        return ZIP_DATE.format(sentAt.atZone(clock.zone())) + "_" + (cleaned.isEmpty() ? "fichier" : cleaned);
    }

    /** Two files with the same name: the second becomes « name (2).jpg ». */
    static String unique(Set<String> taken, String name) {
        String candidate = name;
        int dot = name.lastIndexOf('.');
        String base = dot > 0 ? name.substring(0, dot) : name;
        String ext = dot > 0 ? name.substring(dot) : "";
        for (int n = 2; !taken.add(candidate); n++) {
            candidate = base + " (" + n + ")" + ext;
        }
        return candidate;
    }

    private List<ChatMediaQueries.Holding> holdingsOf(List<Long> assetIds) {
        List<Long> ids = assetIds == null ? List.of() : assetIds.stream().filter(Objects::nonNull).distinct().toList();
        if (ids.isEmpty() || ids.size() > MAX_SELECTION) {
            throw new ContentValidationException(ChatError.MEDIA_SELECTION, MAX_SELECTION);
        }
        List<ChatMediaQueries.Holding> holdings = queries.holdings(ids);
        Set<Long> found = new HashSet<>(holdings.stream().map(ChatMediaQueries.Holding::assetId).toList());
        if (!found.containsAll(ids)) {
            throw new ResourceNotFoundException(ChatError.MEDIA_NOT_IN_CONVERSATION);
        }
        return holdings;
    }

    /** The mark left in the bubble. */
    static String mark(String contentType) {
        if (contentType.startsWith("image/")) {
            return "photo";
        }
        if (contentType.startsWith("video/")) {
            return "video";
        }
        return contentType.startsWith("audio/") ? "audio" : "file";
    }

    private static ChatMediaQueries.Kind kind(String kind) {
        return switch (kind == null ? "visual" : kind) {
            case "audio" -> ChatMediaQueries.Kind.AUDIO;
            case "file" -> ChatMediaQueries.Kind.FILE;
            default -> ChatMediaQueries.Kind.VISUAL;
        };
    }

    private User user(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }
}
