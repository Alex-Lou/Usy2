package com.memocat.chat;

import com.memocat.web.ContentValidationException;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** 💭 The answers to a « je pense à toi »: those offered, or a few words of one's own. */
class ThoughtRepliesTest {

    @Test
    void anOfferedAnswerIsKeptByItsKeyAndSaysItsWords() {
        ThoughtReplies.Reply r = ThoughtReplies.check("glad", "ignoré");

        assertThat(r.key()).isEqualTo("glad");
        assertThat(r.text()).isNull();
        assertThat(r.words()).isEqualTo("Ça me fait plaisir que tu penses à moi");
        assertThat(ThoughtReplies.WORDS).hasSize(7).containsKey(ThoughtReplies.ME_TOO);
    }

    @Test
    void ownWordsAreTrimmedAndAtMostFortySigns() {
        assertThat(ThoughtReplies.check("own", "  Je file te rejoindre  ").words()).isEqualTo("Je file te rejoindre");
        assertThat(ThoughtReplies.check("own", "💞".repeat(40)).text()).hasSize(80); // 40 signs (2 chars each)

        assertThatThrownBy(() -> ThoughtReplies.check("own", "a".repeat(41))).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> ThoughtReplies.check("own", "   ")).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> ThoughtReplies.check("own", null)).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> ThoughtReplies.check("own", "deux\nlignes")).isInstanceOf(ContentValidationException.class);
    }

    @Test
    void anUnknownAnswerIsRefused() {
        assertThatThrownBy(() -> ThoughtReplies.check("bisou", null)).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> ThoughtReplies.check(null, null)).isInstanceOf(ContentValidationException.class);
    }
}
