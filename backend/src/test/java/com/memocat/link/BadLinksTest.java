package com.memocat.link;

import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class BadLinksTest {

    @Test
    void aListedPageOrAWholeListedSite() {
        Map<String, String> pages = new HashMap<>();
        Map<String, String> sites = new HashMap<>();
        BadLinks.read("""
                # URLhaus, online
                http://198.51.100.7:8080/bins/mozi.arm
                https://files.example.org/drop/payload.exe?id=3
                """, "malware connu (URLhaus)", pages, sites);
        BadLinks.read("""
                https://login-secure-bank.example/
                http://www.phish.example
                """, "phishing connu (OpenPhish)", pages, sites);
        BadLinks bad = new BadLinks(false);
        bad.use(pages, sites);

        assertThat(bad.reason("http://198.51.100.7:8080/bins/mozi.arm")).isEqualTo("malware connu (URLhaus)");
        assertThat(bad.reason("HTTPS://FILES.example.org/drop/payload.exe?id=3#x")).isEqualTo("malware connu (URLhaus)");
        assertThat(bad.reason("https://files.example.org/other.pdf")).as("only that page on that site").isNull();
        assertThat(bad.reason("https://login-secure-bank.example/account/verify")).isEqualTo("phishing connu (OpenPhish)");
        assertThat(bad.reason("https://a.b.phish.example/x")).as("its sub-sites too").isEqualTo("phishing connu (OpenPhish)");
        assertThat(bad.reason("https://www.wikipedia.org/")).isNull();
        assertThat(bad.reason("pas un lien")).isNull();
        assertThat(bad.reason(null)).isNull();
        assertThat(bad.size()).isEqualTo(4);
    }

    @Test
    void offMeansNothingDownloaded() {
        BadLinks bad = new BadLinks(false);
        bad.refresh();
        assertThat(bad.size()).isZero();
    }

    @Test
    void normalized() {
        assertThat(BadLinks.normalize("https://WWW.Example.com:443/a/b/?q=1#f")).isEqualTo("example.com/a/b?q=1");
        assertThat(BadLinks.normalize("example.com")).isEqualTo("example.com");
        assertThat(BadLinks.normalize("http://example.com:8080/")).isEqualTo("example.com:8080");
    }
}
