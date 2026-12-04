package com.memocat.auth;

import java.util.Random;

/**
 * The endless maze: a trap door answers a fake page whose links lead to more fake pages, all of
 * them traps too (Thorns), each made from its own address (the same page every time, nothing
 * kept). A robot following them wanders, slowly, and never reaches anything. Pages are small and
 * hold no script: nothing runs on the visitor's side.
 */
final class Maze {

    private static final String[] DIRS = {"wp-admin", "wp-content", "phpmyadmin", "admin", "backup", "administrator",
            "cgi-bin", "config", "vendor", "manager", "backups", "wordpress"};
    private static final String[] WORDS = {"index", "login", "setup", "install", "upload", "export", "users", "db",
            "dump", "old", "private", "keys", "tmp", "data", "panel", "auth", "site", "conf", "secret", "archive"};
    private static final String[] ENDS = {".php", ".sql", ".bak", ".php", "/"};
    static final int LINKS = 8;

    private Maze() {
    }

    /** The fake page at {@code path}: a directory listing whose every link is another trap. */
    static String page(String path) {
        Random random = new Random(path == null ? 0 : path.hashCode());
        String title = path == null || path.length() > 80 ? "/" : escape(path);
        StringBuilder html = new StringBuilder("<!doctype html><html><head><title>Index of ").append(title)
                .append("</title></head><body><h1>Index of ").append(title).append("</h1><pre>\n");
        for (int i = 0; i < LINKS; i++) {
            String link = link(random);
            html.append("<a href=\"").append(link).append("\">").append(link).append("</a>\n");
        }
        return html.append("</pre></body></html>\n").toString();
    }

    /** One more door: a robot's directory, a word or two, an ending: always a trap (see Thorns.isTrap). */
    static String link(Random random) {
        String dir = DIRS[random.nextInt(DIRS.length)];
        String word = WORDS[random.nextInt(WORDS.length)];
        String end = ENDS[random.nextInt(ENDS.length)];
        String middle = random.nextBoolean() ? "/" + WORDS[random.nextInt(WORDS.length)] : "";
        return "/" + dir + middle + "/" + word + end;
    }

    private static String escape(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }
}
