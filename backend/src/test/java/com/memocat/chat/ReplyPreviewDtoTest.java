package com.memocat.chat;

import com.memocat.chat.dto.ReplyPreviewDto;
import com.memocat.domain.Asset;
import com.memocat.domain.Message;
import com.memocat.domain.User;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;

class ReplyPreviewDtoTest {

    private final User anya = user();

    private static User user() {
        User u = new User("sam", "hash", "Anya");
        ReflectionTestUtils.setField(u, "id", 2L);
        return u;
    }

    private Message with(String contentType) {
        Asset asset = contentType == null ? null : new Asset("k", "f", contentType, 10, anya);
        if (asset != null) {
            ReflectionTestUtils.setField(asset, "id", 77L);
        }
        Message m = new Message(anya, "", asset);
        ReflectionTestUtils.setField(m, "id", 5L);
        return m;
    }

    @Test
    void aPhotoOrAGifComesWithItsPictureToShowSmall() {
        assertThat(ReplyPreviewDto.from(with("image/jpeg")).attachmentId()).isEqualTo(77L);
        assertThat(ReplyPreviewDto.from(with("image/gif")).attachmentId()).isEqualTo(77L);
        assertThat(ReplyPreviewDto.from(with("image/gif")).attachment()).isEqualTo("gif");
        assertThat(ReplyPreviewDto.from(with("image/jpeg")).attachment()).isEqualTo("image");
    }

    @Test
    void anythingElseWithout() {
        assertThat(ReplyPreviewDto.from(with("audio/webm")).attachmentId()).isNull();
        assertThat(ReplyPreviewDto.from(with("video/mp4")).attachmentId()).isNull();
        assertThat(ReplyPreviewDto.from(with("application/pdf")).attachmentId()).isNull();
        assertThat(ReplyPreviewDto.from(with(null)).attachmentId()).isNull();
    }
}
