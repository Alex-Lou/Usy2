package com.memocat.link;

/**
 * What the app shows under a link. Every field may be null when the site says nothing.
 * {@code danger}: why the link is known to be dangerous (phishing, malware), else null; then the
 * page is not even fetched.
 */
public record LinkPreviewDto(String url, String title, String description, String siteName, boolean hasImage,
                             String danger) {

    public static LinkPreviewDto dangerous(String url, String why) {
        return new LinkPreviewDto(url, null, null, null, false, why);
    }
}
