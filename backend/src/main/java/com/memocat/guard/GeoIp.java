package com.memocat.guard;

import com.maxmind.db.Reader;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.File;
import java.io.IOException;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Where an address is, roughly: its country and city, read from DB-IP's free « IP to City Lite »
 * file (CC BY 4.0: « IP Geolocation by DB-IP », https://db-ip.com), fetched at each build (see the
 * Dockerfile). Read here, on the server: the addresses are sent nowhere. No file: no places, and
 * nothing else changes.
 */
@Component
public class GeoIp implements AutoCloseable {

    private static final Logger log = LoggerFactory.getLogger(GeoIp.class);
    /** 0 to 255, no leading zero: anything else would be taken for a name, and looked up. */
    private static final String BYTE = "(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)";
    private static final Pattern IPV4 = Pattern.compile(BYTE + "(\\." + BYTE + "){3}");
    private static final Pattern IPV6 = Pattern.compile("[0-9a-fA-F:.]*:[0-9a-fA-F:.]*");
    static final int MAX_LABEL = 80;

    /** {@code country}: ISO code (« FR »); {@code city}: null when unknown. */
    public record Place(String country, String countryName, String city) {

        /** « Paris, France », or « France » when the city is unknown. */
        public String label() {
            String label = city == null ? countryName : city + ", " + countryName;
            return label.length() <= MAX_LABEL ? label : label.substring(0, MAX_LABEL);
        }
    }

    private final Reader reader; // null: off

    @Autowired
    public GeoIp(@Value("${memocat.geo.file:}") String file) {
        this(open(file));
    }

    GeoIp(Reader reader) {
        this.reader = reader;
    }

    private static Reader open(String file) {
        if (file == null || file.isBlank() || !new File(file).isFile()) {
            log.info("Places of the addresses off: no DB-IP file ({})", file == null || file.isBlank() ? "none set" : file);
            return null;
        }
        try {
            Reader reader = new Reader(new File(file));
            log.info("Places of the addresses on (DB-IP, built {})", reader.getMetadata().buildTime());
            return reader;
        } catch (IOException | RuntimeException e) {
            log.warn("Places of the addresses off: unreadable DB-IP file ({})", e.getClass().getSimpleName());
            return null;
        }
    }

    public boolean enabled() {
        return reader != null;
    }

    /** Where {@code ip} is, or null: unknown, private, not an address, or no file. */
    public Place locate(String ip) {
        InetAddress address = literal(ip);
        if (reader == null || address == null) {
            return null;
        }
        try {
            Map<?, ?> found = reader.get(address, Map.class);
            if (found == null) {
                return null;
            }
            Map<?, ?> country = map(found.get("country"));
            String code = text(country.get("iso_code"));
            if (code == null) {
                return null;
            }
            Map<?, ?> names = map(country.get("names"));
            String countryName = text(names.get("fr")) != null ? text(names.get("fr")) : text(names.get("en"));
            Map<?, ?> cityNames = map(map(found.get("city")).get("names"));
            String city = text(cityNames.get("fr")) != null ? text(cityNames.get("fr")) : text(cityNames.get("en"));
            return new Place(code, countryName == null ? code : countryName, city);
        } catch (IOException | RuntimeException e) {
            return null; // a damaged record: no place, never an error for the console
        }
    }

    /** A literal address only (never a name to look up), or null. */
    static InetAddress literal(String ip) {
        if (ip == null || ip.length() > 45 || !(IPV4.matcher(ip).matches() || IPV6.matcher(ip).matches())) {
            return null;
        }
        try {
            return InetAddress.getByName(ip); // a literal: no lookup
        } catch (UnknownHostException e) {
            return null;
        }
    }

    private static Map<?, ?> map(Object o) {
        return o instanceof Map<?, ?> m ? m : Map.of();
    }

    private static String text(Object o) {
        return o instanceof String s && !s.isBlank() ? s : null;
    }

    @Override
    public void close() throws IOException {
        if (reader != null) {
            reader.close();
        }
    }
}
