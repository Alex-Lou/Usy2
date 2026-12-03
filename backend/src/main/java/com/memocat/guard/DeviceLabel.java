package com.memocat.guard;

import java.util.Locale;

/** What a user-agent says it is, in a few words: « Chrome sur Android », « Robot (curl) ». */
public final class DeviceLabel {

    private DeviceLabel() {
    }

    public static String of(String userAgent) {
        if (userAgent == null || userAgent.isBlank()) {
            return "Inconnu";
        }
        String ua = userAgent.toLowerCase(Locale.ROOT);
        String robot = robot(ua);
        if (robot != null) {
            return "Robot (" + robot + ")";
        }
        if (ua.startsWith("okhttp")) {
            return "Appli Android";
        }
        String system = system(ua);
        if (ua.contains("; wv)")) {
            return "Appli " + (system == null ? "mobile" : system);
        }
        String browser = browser(ua);
        if (browser == null) {
            return system == null ? "Inconnu" : system;
        }
        return system == null ? browser : browser + " sur " + system;
    }

    private static String robot(String ua) {
        for (String name : new String[] {"curl", "wget", "python", "go-http-client", "java/", "libwww", "zgrab",
                "masscan", "nmap", "nikto", "sqlmap", "scrapy", "httpclient", "bot", "spider", "crawler"}) {
            if (ua.contains(name)) {
                return name.replace("/", "");
            }
        }
        return null;
    }

    private static String system(String ua) {
        if (ua.contains("android")) {
            return "Android";
        }
        if (ua.contains("iphone") || ua.contains("ipad")) {
            return "iOS";
        }
        if (ua.contains("windows")) {
            return "Windows";
        }
        if (ua.contains("mac os")) {
            return "macOS";
        }
        if (ua.contains("linux")) {
            return "Linux";
        }
        return null;
    }

    private static String browser(String ua) {
        if (ua.contains("edg/")) {
            return "Edge";
        }
        if (ua.contains("samsungbrowser")) {
            return "Samsung Internet";
        }
        if (ua.contains("firefox/")) {
            return "Firefox";
        }
        if (ua.contains("chrome/") || ua.contains("crios/")) {
            return "Chrome";
        }
        if (ua.contains("safari/")) {
            return "Safari";
        }
        return null;
    }
}
