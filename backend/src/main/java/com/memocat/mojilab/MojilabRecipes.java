package com.memocat.mojilab;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;
import com.memocat.kaomoji.KaomojiService;
import com.memocat.web.ContentValidationException;

import java.util.HashSet;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * (⚗) A Mojilab recipe, checked value by value and written again from what was checked: nothing
 * unknown is kept, only numbers, yes/no and words from the lists below. The phone draws it
 * (frontend features/mojilab/render, which keeps the same lists: recipe.ts). Versions 1 and 2:
 * <pre>
 * kaomoji  { v, kind:"kao", text, sel?:[0..255]*, hue, life, exit|null, look }
 * sticker  { v, kind:"sticker", mat, hue, glow, neon, shadow, anim,
 *            items:[ { k:"line"|"fill", l:"mat"|"ink"|"erase", p:[x,y,…] in 0..4095, w:0..1024,
 *                      c (ink only), part:"eye"|null, blur:0..16, a:1..100,
 *                      m? (mat only, v2: its own material), h? (mat only, v2: its own hue 0..359) } ] }
 * </pre>
 * A recipe keeps its version (a version 1 one is still drawn by older phones); m and h of a
 * version 1 recipe are dropped like anything unknown.
 */
public final class MojilabRecipes {

    /** The newest version (1 still accepted). */
    public static final int VERSION = 2;
    static final int MAX_ITEMS = 300;
    static final int MAX_POINTS = 6000;
    static final int MAX_BYTES = 64 * 1024;
    static final int GRID = 4095;
    static final int MAX_WIDTH = 1024;
    static final int MAX_TEXT_CHARS = 64;
    static final int MAX_TEXT_SIGNS = 40;
    /** Distinct looks (material and colour) of a sticker's material strokes: each costs the phone a mask and a texture. */
    static final int MAX_LOOKS = 8;

    static final Set<String> MATS = Set.of("glass", "chrome", "brushed", "gummy", "nacre", "velvet", "holo", "chalk", "neon");
    static final Set<String> ANIMS = Set.of("none", "breathe", "bounce", "blink", "wave", "sparkle", "draw", "float", "beat");
    static final Set<String> LOOKS = Set.of("neon", "gummy", "chrome", "holo", "chalk", "plain");
    static final Set<String> INKS = Set.of("ink", "white", "pink", "blush", "red");
    private static final Pattern CONTROL = Pattern.compile("[\\p{Cc}\\p{Zl}\\p{Zp}]");

    /** What was checked: its kind, the recipe written again (JSON), and its version. */
    public record Checked(String kind, String json, int version) {
    }

    private final ObjectMapper json;

    public MojilabRecipes(ObjectMapper json) {
        this.json = json;
    }

    public Checked check(JsonNode in) {
        if (in == null || !in.isObject()) {
            throw bad(MojilabError.RECIPE_INVALID);
        }
        if (!in.path("v").isInt() || in.path("v").intValue() < 1 || in.path("v").intValue() > VERSION) {
            throw bad(MojilabError.RECIPE_VERSION, VERSION);
        }
        int version = in.path("v").intValue();
        String kind = in.path("kind").asText("");
        ObjectNode out = json.createObjectNode().put("v", version).put("kind", kind);
        switch (kind) {
            case "kao" -> kao(in, out);
            case "sticker" -> sticker(in, out, version);
            default -> throw bad(MojilabError.RECIPE_INVALID);
        }
        String written = out.toString();
        if (written.length() > MAX_BYTES) {
            throw bad(MojilabError.RECIPE_TOO_BIG);
        }
        return new Checked(kind, written, version);
    }

    private void kao(JsonNode in, ObjectNode out) {
        String text = in.path("text").isString() ? in.path("text").stringValue().strip() : "";
        if (text.isEmpty() || text.length() > MAX_TEXT_CHARS || text.codePointCount(0, text.length()) > MAX_TEXT_SIGNS || CONTROL.matcher(text).find()) {
            throw bad(MojilabError.RECIPE_INVALID);
        }
        out.put("text", text);
        if (in.has("sel")) {
            ArrayNode sel = out.putArray("sel");
            JsonNode s = in.get("sel");
            if (!s.isArray() || s.size() > 12) {
                throw bad(MojilabError.RECIPE_INVALID);
            }
            s.forEach(n -> sel.add(intIn(n, 0, 255)));
        }
        out.put("hue", intIn(in.get("hue"), 0, 359));
        out.put("life", word(in.get("life"), KaomojiService.LIVES));
        JsonNode exit = in.get("exit");
        if (exit == null || exit.isNull()) {
            out.putNull("exit");
        } else {
            out.put("exit", word(exit, KaomojiService.EXITS));
        }
        out.put("look", word(in.get("look"), LOOKS));
    }

    private void sticker(JsonNode in, ObjectNode out, int version) {
        out.put("mat", word(in.get("mat"), MATS));
        out.put("hue", intIn(in.get("hue"), 0, 359));
        out.put("glow", bool(in.get("glow")));
        out.put("neon", bool(in.get("neon")));
        out.put("shadow", bool(in.get("shadow")));
        out.put("anim", word(in.get("anim"), ANIMS));
        JsonNode items = in.get("items");
        if (items == null || !items.isArray() || items.isEmpty()) {
            throw bad(MojilabError.RECIPE_INVALID);
        }
        if (items.size() > MAX_ITEMS) {
            throw bad(MojilabError.RECIPE_TOO_BIG);
        }
        ArrayNode list = out.putArray("items");
        int points = 0;
        Set<String> looks = new HashSet<>();
        for (JsonNode it : items) {
            if (!it.isObject()) {
                throw bad(MojilabError.RECIPE_INVALID);
            }
            ObjectNode o = list.addObject();
            o.put("k", word(it.get("k"), Set.of("line", "fill")));
            String layer = word(it.get("l"), Set.of("mat", "ink", "erase"));
            o.put("l", layer);
            JsonNode p = it.get("p");
            if (p == null || !p.isArray() || p.isEmpty() || p.size() % 2 != 0) {
                throw bad(MojilabError.RECIPE_INVALID);
            }
            points += p.size() / 2;
            if (points > MAX_POINTS) {
                throw bad(MojilabError.RECIPE_TOO_BIG);
            }
            ArrayNode pts = o.putArray("p");
            p.forEach(n -> pts.add(intIn(n, 0, GRID)));
            o.put("w", intIn(it.get("w"), 0, MAX_WIDTH));
            if ("ink".equals(layer)) {
                o.put("c", word(it.get("c"), INKS));
            }
            JsonNode part = it.get("part");
            if (part == null || part.isNull()) {
                o.putNull("part");
            } else {
                o.put("part", word(part, Set.of("eye")));
            }
            o.put("blur", it.has("blur") ? intIn(it.get("blur"), 0, 16) : 0);
            o.put("a", it.has("a") ? intIn(it.get("a"), 1, 100) : 100);
            if (version >= 2 && "mat".equals(layer)) {
                // Its own material and colour, from the same lists as the sticker's.
                if (it.has("m") && !it.get("m").isNull()) {
                    o.put("m", word(it.get("m"), MATS));
                }
                if (it.has("h") && !it.get("h").isNull()) {
                    o.put("h", intIn(it.get("h"), 0, 359));
                }
            }
            if ("mat".equals(layer)) {
                // Its look as the phone draws it: its own, else the sticker's.
                String mat = o.has("m") ? o.get("m").stringValue() : out.get("mat").stringValue();
                int hue = o.has("h") ? o.get("h").intValue() : out.get("hue").intValue();
                looks.add(mat + ":" + hue);
                if (looks.size() > MAX_LOOKS) {
                    throw bad(MojilabError.RECIPE_TOO_MANY_LOOKS, MAX_LOOKS);
                }
            }
        }
    }

    private static int intIn(JsonNode n, int min, int max) {
        if (n == null || !n.isInt() || n.intValue() < min || n.intValue() > max) {
            throw bad(MojilabError.RECIPE_INVALID);
        }
        return n.intValue();
    }

    private static boolean bool(JsonNode n) {
        if (n == null || !n.isBoolean()) {
            throw bad(MojilabError.RECIPE_INVALID);
        }
        return n.booleanValue();
    }

    private static String word(JsonNode n, Set<String> allowed) {
        if (n == null || !n.isString() || !allowed.contains(n.stringValue())) {
            throw bad(MojilabError.RECIPE_INVALID);
        }
        return n.stringValue();
    }

    private static ContentValidationException bad(MojilabError e, Object... args) {
        return new ContentValidationException(e, args);
    }
}
