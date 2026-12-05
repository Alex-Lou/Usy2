package com.memocat.chat;

import com.memocat.asset.dto.AssetDto;
import com.memocat.domain.Asset;
import com.memocat.domain.SandboxMessage;
import com.memocat.domain.User;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.SandboxMessageRepository;
import com.memocat.web.ContentValidationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/**
 * ✎ MemoChat's sandbox, for the guardian alone (account n°1): a conversation with nobody, to try
 * things out (text, émojis, GIF; his colours, his background and the effects play as in the real
 * one). Kept in its own table, apart from the conversation with the other account: never sent,
 * never notified, never shown to anyone else. With « Écho », each message comes back as received.
 * For any other account it does not exist (« not found », see GuardianOnly).
 */
@Service
public class SandboxService {

    /** The most kept: older ones go as new ones come (a place to try, not to keep). */
    static final int KEEP = 300;
    private static final int MAX_CONTENT = 2000;

    private final SandboxMessageRepository messages;
    private final AssetRepository assets;
    private final ChatMediaQueries media;
    private final GuardianOnly guardian;

    public SandboxService(SandboxMessageRepository messages, AssetRepository assets, ChatMediaQueries media,
                          GuardianOnly guardian) {
        this.messages = messages;
        this.assets = assets;
        this.media = media;
        this.guardian = guardian;
    }

    /** {@code echo}: the copy that came back « as received »; {@code attachment}: a GIF, or null. */
    public record SandboxMessageDto(Long id, boolean echo, String content, AssetDto attachment, Instant createdAt) {

        static SandboxMessageDto from(SandboxMessage m) {
            return new SandboxMessageDto(m.getId(), m.isEcho(), m.getContent(),
                    m.getAsset() == null ? null : AssetDto.from(m.getAsset()), m.getCreatedAt());
        }
    }

    /** What is in it, oldest first (the {@value #KEEP} newest at most). */
    @Transactional(readOnly = true)
    public List<SandboxMessageDto> list(String username) {
        User me = guardian.require(username);
        List<SandboxMessageDto> newestFirst = messages.findByOwnerIdOrderByIdDesc(me.getId(), PageRequest.of(0, KEEP))
                .stream().map(SandboxMessageDto::from).toList();
        List<SandboxMessageDto> list = new ArrayList<>(newestFirst);
        Collections.reverse(list);
        return list;
    }

    /**
     * A message of his: text and/or a GIF he picked (uploaded by him, an image). With {@code echo},
     * its copy « as received » comes right after it.
     * @return what was added: his message, then its echo
     */
    @Transactional
    public List<SandboxMessageDto> send(String username, String content, Long assetId, boolean echo) {
        User me = guardian.require(username);
        Asset gif = assetId == null ? null : gif(me, assetId);
        String text = content == null ? "" : content;
        if (text.length() > MAX_CONTENT) {
            throw new ContentValidationException("Message trop long (" + MAX_CONTENT + " caractères au plus)");
        }
        if (text.isBlank() && gif == null) {
            throw new ContentValidationException("Message vide");
        }
        Instant now = Instant.now();
        List<SandboxMessage> added = new ArrayList<>();
        added.add(messages.save(new SandboxMessage(me.getId(), false, text, gif, now)));
        if (echo) {
            added.add(messages.save(new SandboxMessage(me.getId(), true, text, gif, now)));
        }
        trim(me.getId());
        return added.stream().map(SandboxMessageDto::from).toList();
    }

    /** « Vider »: everything goes, and its GIFs too when nothing else uses them. */
    @Transactional
    public void clear(String username) {
        User me = guardian.require(username);
        remove(messages.findByOwnerId(me.getId()));
    }

    /** Beyond the {@value #KEEP} newest, the oldest go. */
    private void trim(Long ownerId) {
        List<SandboxMessage> kept = messages.findByOwnerIdOrderByIdDesc(ownerId, PageRequest.of(0, KEEP));
        if (kept.size() < KEEP) {
            return;
        }
        remove(messages.findByOwnerIdAndIdLessThan(ownerId, kept.get(kept.size() - 1).getId()));
    }

    private void remove(List<SandboxMessage> gone) {
        if (gone.isEmpty()) {
            return;
        }
        Set<Long> gifs = new LinkedHashSet<>(gone.stream().map(SandboxMessage::getAsset).filter(Objects::nonNull)
                .map(Asset::getId).toList());
        messages.deleteAll(gone);
        messages.flush(); // the check below reads the database
        for (Long id : gifs) {
            if (!media.usedAnywhere(id)) {
                assets.deleteById(id); // its bytes go with it (on delete cascade)
            }
        }
    }

    /** Only an image he uploaded himself (the GIF picker stores each one as his). */
    private Asset gif(User me, Long assetId) {
        Asset asset = assets.findById(assetId).orElseThrow(() -> new ContentValidationException("GIF introuvable"));
        if (!asset.getUploader().getId().equals(me.getId()) || asset.getContentType() == null
                || !asset.getContentType().startsWith("image/")) {
            throw new ContentValidationException("Seul un GIF choisi ici peut aller dans le bac à sable");
        }
        return asset;
    }
}
