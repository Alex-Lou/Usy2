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
        BadLinks bad = new BadLinks(false, "");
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
    void urlhausRowsGiveTheirLink() {
        Map<String, String> pages = new HashMap<>();
        Map<String, String> sites = new HashMap<>();
        BadLinks.read("""
                ################################################################
                # id,dateadded,url,url_status,last_online,threat,tags,urlhaus_link,reporter
                "4088702","2026-12-03 21:47:06","http://203.0.113.63:54367/i","online","2026-12-03 21:47:06","malware_download","mirai","https://urlhaus.abuse.ch/url/4088702/","geenensp"
                "4088703","2026-12-03 21:47:06","https://drop.example.net/","online","2026-12-03 21:47:06","malware_download","Mozi","https://urlhaus.abuse.ch/url/4088703/","anonymous"
                "4088704","broken row"
                """, "malware connu (URLhaus)", pages, sites);
        BadLinks bad = new BadLinks(false, "");
        bad.use(pages, sites);

        assertThat(bad.reason("http://203.0.113.63:54367/i")).isEqualTo("malware connu (URLhaus)");
        assertThat(bad.reason("https://drop.example.net/anything")).as("a listed root: the whole site").isEqualTo("malware connu (URLhaus)");
        assertThat(bad.reason("https://urlhaus.abuse.ch/url/4088702/")).as("only the third cell").isNull();
        assertThat(bad.size()).isEqualTo(2);
    }

    @Test
    void theKeyGoesInTheAddressOnlyWhenWellFormedAndNeverInTheLog() {
        BadLinks.Source urlhaus = BadLinks.SOURCES.get(0);
        BadLinks.Source openphish = BadLinks.SOURCES.get(1);
        String key = "c".repeat(48);

        assertThat(BadLinks.address(urlhaus, key)).isEqualTo("https://urlhaus-api.abuse.ch/v2/files/exports/" + key + "/online.csv");
        assertThat(BadLinks.address(urlhaus, "")).as("no key: skipped").isNull();
        assertThat(BadLinks.address(urlhaus, null)).isNull();
        assertThat(BadLinks.address(urlhaus, "../../other")).as("malformed: skipped").isNull();
        assertThat(BadLinks.address(openphish, "")).isEqualTo("https://openphish.com/feed.txt");

        assertThat(BadLinks.hide("cannot reach https://urlhaus-api.abuse.ch/v2/files/exports/" + key + "/online.csv", key))
                .doesNotContain(key);
        assertThat(BadLinks.hide("timed out", "")).isEqualTo("timed out");
        assertThat(BadLinks.hide(null, key)).isNull();
    }

    @Test
    void offMeansNothingDownloaded() {
        BadLinks bad = new BadLinks(false, "");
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
