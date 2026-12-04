package com.memocat.auth;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;

class HoneytokensTest {

    private final Honeytokens honey = new Honeytokens("a-test-secret-that-is-long-enough-1234");

    private static String value(String file, String name) {
        return file.lines().filter(l -> l.startsWith(name + "=")).findFirst().orElseThrow().substring(name.length() + 1);
    }

    @Test
    void theFakeFilesHoldTheBaits() {
        String env = honey.fileFor("/.env");
        for (String name : new String[] {"APP_KEY", "DB_PASSWORD", "ADMIN_PASSWORD", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"}) {
            assertThat(honey.isBait(value(env, name))).as(name).isTrue();
        }
        assertThat(honey.fileFor("/.env.local")).isEqualTo(env);
        assertThat(honey.fileFor("/app/.env")).isEqualTo(env);
        assertThat(honey.fileFor("/.aws/credentials")).contains("aws_access_key_id = AKIA");
        assertThat(honey.fileFor("/wp-config.php")).contains("$db_pass = '" + value(env, "DB_PASSWORD") + "'");
        assertThat(honey.fileFor("/wp-login.php")).isNull();
        assertThat(honey.fileFor(null)).isNull();
    }

    @Test
    void stableForOneServerDifferentForAnother() {
        assertThat(new Honeytokens("a-test-secret-that-is-long-enough-1234").fileFor("/.env")).isEqualTo(honey.fileFor("/.env"));
        assertThat(new Honeytokens("another-secret-that-is-long-enough-99").fileFor("/.env")).isNotEqualTo(honey.fileFor("/.env"));
        assertThat(new Honeytokens("").fileFor("/.env")).as("no secret: random for this run").isNotEqualTo(honey.fileFor("/.env"));
    }

    @Test
    void nothingElseIsABait() {
        assertThat(honey.isBait(null)).isFalse();
        assertThat(honey.isBait("")).isFalse();
        assertThat(honey.isBait("short")).isFalse();
        assertThat(honey.isBait("a-real-looking-password-123")).isFalse();
        assertThat(honey.isBait("x".repeat(500))).isFalse();
    }

    @Test
    void foundInAnAuthorizationHeader() {
        String env = honey.fileFor("/.env");
        String password = value(env, "ADMIN_PASSWORD");
        assertThat(honey.inAuthorization("Bearer " + value(env, "AWS_SECRET_ACCESS_KEY"))).isTrue();
        assertThat(honey.inAuthorization("Basic " + basic("admin:" + password))).isTrue();
        assertThat(honey.inAuthorization("basic " + basic(value(env, "AWS_ACCESS_KEY_ID") + ":x"))).isTrue();
        assertThat(honey.inAuthorization("Basic " + basic("admin:hunter2"))).isFalse();
        assertThat(honey.inAuthorization("Basic !!!not-base64")).isFalse();
        assertThat(honey.inAuthorization("Bearer " + "t".repeat(150))).as("an ordinary connection token").isFalse();
        assertThat(honey.inAuthorization(null)).isFalse();
    }

    private static String basic(String s) {
        return Base64.getEncoder().encodeToString(s.getBytes(StandardCharsets.UTF_8));
    }
}
