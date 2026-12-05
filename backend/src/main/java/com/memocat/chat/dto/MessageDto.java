package com.memocat.chat.dto;

import com.memocat.asset.dto.AssetDto;
import com.memocat.auth.dto.UserDto;
import com.memocat.domain.Asset;
import com.memocat.domain.Message;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * A chat message; {@code attachment} is null for text-only messages,
 * {@code reactions} lists each person's emoji on it (oldest first),
 * {@code replyTo} quotes the message it answers (null when it answers none),
 * {@code style} / {@code effect}: how it was sent (null: plainly),
 * {@code deliveredAt} / {@code readAt}: when it reached / was seen by the other one (null: not yet),
 * {@code editedAt}: when its sender last changed it (null: never);
 * a call ({@code kind} "call"): {@code callVideo}, {@code callState} (ringing, ongoing, ended,
 * missed, declined), picked up at {@code answeredAt}, over at {@code callEndedAt}.
 */
public record MessageDto(Long id, UserDto sender, String content, AssetDto attachment, Instant createdAt,
                         List<MessageReactionDto> reactions, ReplyPreviewDto replyTo, String style, String effect,
                         Instant deliveredAt, Instant readAt, Instant editedAt, String kind,
                         List<AssetDto> attachments, Instant answeredAt, List<String> removedMedia,
                         Boolean callVideo, String callState, Instant callEndedAt, Instant deletedAt) {

    /** As before « Message supprimé » existed (tests, older callers). */
    public MessageDto(Long id, UserDto sender, String content, AssetDto attachment, Instant createdAt,
                      List<MessageReactionDto> reactions, ReplyPreviewDto replyTo, String style, String effect,
                      Instant deliveredAt, Instant readAt, Instant editedAt, String kind,
                      List<AssetDto> attachments, Instant answeredAt, List<String> removedMedia,
                      Boolean callVideo, String callState, Instant callEndedAt) {
        this(id, sender, content, attachment, createdAt, reactions, replyTo, style, effect, deliveredAt, readAt, editedAt,
                kind, attachments, answeredAt, removedMedia, callVideo, callState, callEndedAt, null);
    }

    public static MessageDto from(Message message) {
        return from(message, List.of());
    }

    public static MessageDto from(Message message, List<MessageReactionDto> reactions) {
        return from(message, reactions, List.of());
    }

    /**
     * {@code extras}: the files sent with the first one, in order. {@code attachments}
     * holds them all (the first one too, also in {@code attachment} for older apps).
     */
    public static MessageDto from(Message message, List<MessageReactionDto> reactions, List<Asset> extras) {
        if (message.getDeletedAt() != null) {
            // 🗑️ « Message supprimé »: nothing of what it said or carried, for anyone (its sender takes
            // it back within the few seconds allowed, see MessageService.restore).
            return new MessageDto(message.getId(), UserDto.from(message.getSender()), "", null, message.getCreatedAt(),
                    List.of(), null, null, null, message.getDeliveredAt(), message.getReadAt(), null, message.getKind(),
                    List.of(), null, List.of(), null, null, null, message.getDeletedAt());
        }
        List<AssetDto> all = new ArrayList<>();
        if (message.getAttachment() != null) {
            all.add(AssetDto.from(message.getAttachment()));
        }
        extras.forEach(a -> all.add(AssetDto.from(a)));
        return new MessageDto(
                message.getId(),
                UserDto.from(message.getSender()),
                message.getContent(),
                message.getAttachment() == null ? null : AssetDto.from(message.getAttachment()),
                message.getCreatedAt(),
                reactions,
                message.getReplyTo() == null ? null : ReplyPreviewDto.from(message.getReplyTo()),
                message.getStyle(),
                message.getEffect(),
                message.getDeliveredAt(),
                message.getReadAt(),
                message.getEditedAt(),
                message.getKind(),
                all,
                message.getAnsweredAt(),
                message.getRemovedMedia() == null ? List.of() : List.of(message.getRemovedMedia().split(",")),
                message.getCallVideo(),
                message.getCallState(),
                message.getCallEndedAt(),
                null);
    }
}
