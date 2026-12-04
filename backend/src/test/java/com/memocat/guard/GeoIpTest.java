package com.memocat.guard;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.io.File;
import java.net.URISyntaxException;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Where an address is. test-city.mmdb is a tiny fake file shaped like DB-IP's « IP to City Lite »:
 * 81.2.69.0/24 and 2a01:cb00::/32 → Paris, France; 89.160.20.0/24 → Berlin, Allemagne;
 * 5.5.5.0/24 → Espagne (no city). Nothing else.
 */
class GeoIpTest {

    private final GeoIp geo = new GeoIp(file());

    private static String file() {
        try {
            return new File(GeoIpTest.class.getResource("/geo/test-city.mmdb").toURI()).getPath();
        } catch (URISyntaxException e) {
            throw new IllegalStateException(e);
        }
    }

    @AfterEach
    void close() throws Exception {
        geo.close();
    }

    @Test
    void theCityAndTheCountryInFrench() {
        assertThat(geo.enabled()).isTrue();
        assertThat(geo.locate("89.160.20.112")).isEqualTo(new GeoIp.Place("DE", "Allemagne", "Berlin"));
        assertThat(geo.locate("89.160.20.112").label()).isEqualTo("Berlin, Allemagne");
        assertThat(geo.locate("81.2.69.160").label()).isEqualTo("Paris, France");
        assertThat(geo.locate("2a01:cb00::1").label()).as("IPv6").isEqualTo("Paris, France");
        assertThat(geo.locate("5.5.5.5").label()).as("no city known").isEqualTo("Espagne");
    }

    @Test
    void nothingForWhatIsNotAPublicKnownAddress() {
        assertThat(geo.locate("10.0.0.1")).as("private").isNull();
        assertThat(geo.locate("8.8.8.8")).as("not in the file").isNull();
        assertThat(geo.locate(null)).isNull();
        assertThat(geo.locate("")).isNull();
        assertThat(geo.locate("cafe")).as("a name, never looked up").isNull();
        assertThat(geo.locate("memocat.fr")).isNull();
        assertThat(geo.locate("999.1.1.1")).isNull();
    }

    @Test
    void onlyLiteralAddressesAreParsed() {
        assertThat(GeoIp.literal("81.2.69.160")).isNotNull();
        assertThat(GeoIp.literal("::1")).isNotNull();
        assertThat(GeoIp.literal("ab.cd")).isNull();
        assertThat(GeoIp.literal("localhost")).isNull();
        assertThat(GeoIp.literal("999.1.1.1")).as("not a byte").isNull();
        assertThat(GeoIp.literal("01.2.3.4")).as("a leading zero").isNull();
        assertThat(GeoIp.literal("255.255.255.255")).isNotNull();
    }

    @Test
    void withoutTheFileThereAreNoPlaces() throws Exception {
        try (GeoIp off = new GeoIp("/nowhere/dbip-city-lite.mmdb"); GeoIp none = new GeoIp("")) {
            assertThat(off.enabled()).isFalse();
            assertThat(off.locate("81.2.69.160")).isNull();
            assertThat(none.enabled()).isFalse();
        }
    }

    @Test
    void anUnreadableFileTurnsPlacesOff() throws Exception {
        File junk = File.createTempFile("not-a-db", ".mmdb");
        junk.deleteOnExit();
        java.nio.file.Files.writeString(junk.toPath(), "not a database");
        try (GeoIp broken = new GeoIp(junk.getPath())) {
            assertThat(broken.enabled()).isFalse();
            assertThat(broken.locate("81.2.69.160")).isNull();
        }
    }
}
