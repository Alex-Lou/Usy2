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
        for (String c : new String[] {"✦miko.bisou", "✦mochi.rire", "✦pip.surprise", "✦nuage.pluie", "✦bulle.coucou", "✦luna.dodo", "✦nuage.surprise",
                "✦miko.chasse", "✦bulle.ecrit", "✦mochi.ecrase", "✦pip.etoile", "✦luna.brille",
                "✦miko.ronronne", "✦bulle.crie", "✦mochi.calin", "✦pip.artifice", "✦luna.nuit", "✦nuage.orage"}) {
            assertThat(MessageEmoji.isValid(c)).as(c).isTrue();
            assertThat(c.codePointCount(0, c.length())).as(c).isLessThanOrEqualTo(MessageEmoji.MAX_CODE_POINTS);
        }
        // 6 shared each, and their own: Miko 3, Bulle 2 (+ coucou), Mochi 3, Pip 3, Luna 3, Nuage 4.
        assertThat(Cybwuji.count()).isEqualTo(6 * 6 + 18);
    }

    @Test
    void onlyTheirCodesNeverTextStartingWithTheMark() {
        for (String c : new String[] {"✦miko", "✦miko.", "✦miko.chante", "✦miko.orage", "✦zorro.bisou", "✦miko.bisou ", "✦MIKO.BISOU", "miko.bisou", "✦miko.bisou✦"}) {
            assertThat(MessageEmoji.isValid(c)).as(c).isFalse();
        }
    }

    @Test
    void aCybwujiIsSaidInWords() {
        assertThat(Cybwuji.words("✦miko.bisou")).isEqualTo("Miko (bisou)");
        assertThat(Cybwuji.words("✦mochi.ecrase")).isEqualTo("Mochi (écrasé)");
        assertThat(Cybwuji.words("✦pip.artifice")).isEqualTo("Pip (feu d'artifice)");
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
