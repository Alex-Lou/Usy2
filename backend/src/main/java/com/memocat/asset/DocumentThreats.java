package com.memocat.asset;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * The classic ways a document carries a trojan, refused at the door:
 * <ul>
 * <li>Office macros: an old .doc/.xls/.ppt with a VBA project, a .docx/.xlsx/.pptx with a
 * vbaProject.bin, an OpenDocument with Basic macros;</li>
 * <li>a program hidden inside (an embedded object, an .exe, a script…);</li>
 * <li>a PDF that runs code or launches something: JavaScript, /Launch, embedded files, rich media.</li>
 * </ul>
 * A first sieve, by what the file says of itself (a PDF's compressed parts are not opened).
 */
final class DocumentThreats {

    static final String MACROS = "Ce document contient des macros ou un programme caché : refusé par prudence.";
    static final String PDF_CODE = "Ce PDF contient du code ou des fichiers cachés (JavaScript, lancement, pièce jointe) : "
            + "refusé par prudence.";

    private static final Set<String> PROGRAM_ENDINGS = Set.of(".exe", ".dll", ".scr", ".com", ".bat", ".cmd", ".ps1",
            ".vbs", ".vbe", ".js", ".jse", ".wsf", ".hta", ".jar", ".apk", ".msi", ".lnk", ".sh");
    private static final byte[] VBA_PROJECT = "_VBA_PROJECT".getBytes(StandardCharsets.UTF_16LE);
    private static final String[] PDF_ACTIVE = {"/JavaScript", "/JS", "/Launch", "/EmbeddedFile", "/EmbeddedFiles",
            "/RichMedia"};
    static final int MAX_ENTRIES = 5000;

    private DocumentThreats() {
    }

    /** @return why this document is refused, or null. */
    static String find(String kind, byte[] content) {
        return switch (kind) {
            case "PDF" -> pdf(content) ? PDF_CODE : null;
            case "ZIP" -> zip(content) ? MACROS : null;
            case "OLE" -> indexOf(content, VBA_PROJECT) >= 0 ? MACROS : null;
            default -> null;
        };
    }

    private static boolean pdf(byte[] content) {
        String text = new String(content, StandardCharsets.ISO_8859_1);
        for (String key : PDF_ACTIVE) {
            int from = 0;
            while (true) {
                int at = text.indexOf(key, from);
                if (at < 0) {
                    break;
                }
                int after = at + key.length();
                if (after >= text.length() || !Character.isLetterOrDigit(text.charAt(after))) {
                    return true; // the name itself, not a longer one (/JSFoo)
                }
                from = after;
            }
        }
        return false;
    }

    private static boolean zip(byte[] content) {
        try (ZipInputStream in = new ZipInputStream(new ByteArrayInputStream(content))) {
            ZipEntry entry;
            int seen = 0;
            while ((entry = in.getNextEntry()) != null) {
                if (++seen > MAX_ENTRIES) {
                    return true; // not a document any more
                }
                String name = entry.getName().toLowerCase(Locale.ROOT);
                if (name.endsWith("vbaproject.bin") || name.startsWith("basic/") || name.contains("/activex/")
                        || name.contains("embeddings/oleobject")) {
                    return true;
                }
                for (String ending : PROGRAM_ENDINGS) {
                    if (name.endsWith(ending)) {
                        return true;
                    }
                }
            }
            return false;
        } catch (IOException | IllegalArgumentException e) {
            return false; // unreadable as a zip: the signature check has the word
        }
    }

    static int indexOf(byte[] data, byte[] needle) {
        outer:
        for (int i = 0; i + needle.length <= data.length; i++) {
            for (int k = 0; k < needle.length; k++) {
                if (data[i + k] != needle[k]) {
                    continue outer;
                }
            }
            return i;
        }
        return -1;
    }
}
