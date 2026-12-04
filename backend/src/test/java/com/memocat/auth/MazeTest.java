package com.memocat.auth;

import org.junit.jupiter.api.Test;

import java.util.Random;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

class MazeTest {

    @Test
    void everyDoorOfTheMazeIsATrapToo() {
        Random random = new Random(42);
        for (int i = 0; i < 2_000; i++) {
            String link = Maze.link(random);
            assertThat(Thorns.isTrap(link)).as(link).isTrue();
        }
    }

    @Test
    void theSamePageEveryTimeWithItsLinks() {
        String page = Maze.page("/wp-admin/backup/");
        assertThat(Maze.page("/wp-admin/backup/")).isEqualTo(page);
        Matcher links = Pattern.compile("<a href=\"([^\"]+)\">").matcher(page);
        int count = 0;
        while (links.find()) {
            assertThat(Thorns.isTrap(links.group(1))).as(links.group(1)).isTrue();
            count++;
        }
        assertThat(count).isEqualTo(Maze.LINKS);
    }

    @Test
    void noScriptAndTheAddressEscaped() {
        String page = Maze.page("/admin/<script>alert(1)</script>.php");
        assertThat(page).doesNotContain("<script").contains("&lt;script&gt;");
        assertThat(Maze.page(null)).contains("Index of /");
        assertThat(Maze.page("/x".repeat(100))).contains("Index of /<");
    }
}
