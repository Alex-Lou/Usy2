package com.memocat.chat;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class MessageEmojiTest {

    @Test
    void anyOneEmojiIsAccepted() {
        for (String e : new String[] {"❤️", "😂", "👍", "🥹", "🫶", "🐈‍⬛", "❤️‍🔥", "👨‍👩‍👧‍👦", "🇫🇷", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", "ℹ️", "#️⃣", "1️⃣", "☕"}) {
            assertThat(MessageEmoji.isValid(e)).as(e).isTrue();
        }
    }

    @Test
    void aMojilabStickerIsAcceptedButNotAnyLookalike() {
        assertThat(MessageEmoji.isValid("⚗k3f")).isTrue();
        assertThat(MessageEmoji.isValid("⚗K3F")).isFalse();
        assertThat(MessageEmoji.isValid("⚗k3f bonjour")).isFalse();
    }

    @Test
    void theCybwujiAreAccepted() {
        for (String c : new String[] {"✦miko.bisou", "✦mochi.rire", "✦pip.surprise", "✦nuage.pluie", "✦bulle.coucou", "✦luna.dodo", "✦nuage.surprise"}) {
            assertThat(MessageEmoji.isValid(c)).as(c).isTrue();
            assertThat(c.codePointCount(0, c.length())).as(c).isLessThanOrEqualTo(MessageEmoji.MAX_CODE_POINTS);
        }
        assertThat(Cybwuji.count()).isEqualTo(6 * 7);
    }

    @Test
    void onlyTheirCodesNeverTextStartingWithTheMark() {
        for (String c : new String[] {"✦miko", "✦miko.", "✦miko.chante", "✦zorro.bisou", "✦miko.bisou ", "✦MIKO.BISOU", "miko.bisou", "✦miko.bisou✦"}) {
            assertThat(MessageEmoji.isValid(c)).as(c).isFalse();
        }
    }

    @Test
    void aCybwujiIsSaidInWords() {
        assertThat(Cybwuji.words("✦miko.bisou")).isEqualTo("Miko (bisou)");
        assertThat(Cybwuji.words("✦mochi.ecrase")).isEqualTo("Mochi (écrasé)");
        assertThat(Cybwuji.words("❤️")).isEqualTo("❤️");
    }

    @Test
    void textOrSeveralEmojisAreRefused() {
        for (String e : new String[] {"", " ", "a", "é", "1", "#", "<b>", "ok", "😂😂", "😂 ", "\n", "\u0000"}) {
            assertThat(MessageEmoji.isValid(e)).as(e).isFalse();
        }
        assertThat(MessageEmoji.isValid(null)).isFalse();
    }
}
