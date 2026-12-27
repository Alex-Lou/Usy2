package com.memocat.mojilab;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.memocat.web.ApiException;
import com.memocat.web.ContentValidationException;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** (⚗) A recipe is checked value by value and written again: nothing unknown is kept. */
class MojilabRecipesTest {

    private final ObjectMapper json = new ObjectMapper();
    private final MojilabRecipes recipes = new MojilabRecipes(json);

    private JsonNode read(String s) throws Exception {
        return json.readTree(s.replace('\'', '"'));
    }

    private static final String STICKER = "{'v':1,'kind':'sticker','mat':'gummy','hue':345,'glow':false,'neon':false,'shadow':true,'anim':'beat',"
            + "'items':[{'k':'fill','l':'mat','p':[2048,1000,2200,1200,1900,1200],'w':0},"
            + "{'k':'line','l':'ink','p':[1600,2000,1700,2100],'w':90,'c':'ink','part':'eye'}]}";

    @Test
    void aStickerIsKeptWithOnlyWhatIsKnown() throws Exception {
        JsonNode in = read(STICKER.replace("'anim':'beat'", "'anim':'beat','onclick':'alert(1)','html':'<img>'"));
        MojilabRecipes.Checked out = recipes.check(in);
        assertThat(out.kind()).isEqualTo("sticker");
        assertThat(out.json()).doesNotContain("onclick").doesNotContain("<img>");
        JsonNode back = json.readTree(out.json());
        assertThat(back.get("items").get(0).get("a").intValue()).isEqualTo(100);
        assertThat(back.get("items").get(1).get("c").stringValue()).isEqualTo("ink");
        assertThat(back.get("items").get(0).has("c")).isFalse();
    }

    @Test
    void aKaomojiIsKeptWithItsWays() throws Exception {
        MojilabRecipes.Checked out = recipes.check(read("{'v':1,'kind':'kao','text':' ʕ•ᴥ•ʔ♡ ','sel':[1,0,0,1,1,0,1],'hue':330,'life':'beat','exit':null,'look':'gummy'}"));
        assertThat(out.kind()).isEqualTo("kao");
        assertThat(json.readTree(out.json()).get("text").stringValue()).isEqualTo("ʕ•ᴥ•ʔ♡");
    }

    @Test
    void unknownWordsOrNumbersOutOfRangeAreRefused() {
        assertThatThrownBy(() -> recipes.check(read(STICKER.replace("'gummy'", "'lava'")))).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> recipes.check(read(STICKER.replace("2048", "5000")))).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> recipes.check(read(STICKER.replace("'hue':345", "'hue':360")))).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> recipes.check(read(STICKER.replace("'c':'ink'", "'c':'#ff0000'")))).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> recipes.check(read(STICKER.replace("1900,1200]", "1900]")))).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> recipes.check(read(STICKER.replace("'hue':345", "'hue':345.5")))).isInstanceOf(ContentValidationException.class);
    }

    @Test
    void anotherVersionIsRefusedPolitely() throws Exception {
        assertThatThrownBy(() -> recipes.check(read(STICKER.replace("'v':1", "'v':3"))))
                .isInstanceOf(ContentValidationException.class)
                .extracting(e -> ((ApiException) e).code()).isEqualTo(MojilabError.RECIPE_VERSION);
        assertThatThrownBy(() -> recipes.check(read(STICKER.replace("'v':1", "'v':0"))))
                .isInstanceOf(ContentValidationException.class)
                .extracting(e -> ((ApiException) e).code()).isEqualTo(MojilabError.RECIPE_VERSION);
    }

    /** Version 2: a material stroke with its own material and colour. */
    private static final String STICKER2 = "{'v':2,'kind':'sticker','mat':'gummy','hue':345,'glow':false,'neon':false,'shadow':true,'anim':'none',"
            + "'items':[{'k':'fill','l':'mat','p':[2048,1000,2200,1200,1900,1200],'w':0},"
            + "{'k':'line','l':'mat','p':[100,100,900,900],'w':106,'m':'chrome','h':200},"
            + "{'k':'line','l':'ink','p':[1600,2000,1700,2100],'w':90,'c':'ink','m':'glass','h':10}]}";

    @Test
    void aStrokeKeepsItsOwnMaterialAndColourInVersion2() throws Exception {
        MojilabRecipes.Checked out = recipes.check(read(STICKER2));
        assertThat(out.version()).isEqualTo(2);
        JsonNode back = json.readTree(out.json());
        assertThat(back.get("v").intValue()).isEqualTo(2);
        JsonNode items = back.get("items");
        assertThat(items.get(0).has("m")).isFalse();
        assertThat(items.get(0).has("h")).isFalse();
        assertThat(items.get(1).get("m").stringValue()).isEqualTo("chrome");
        assertThat(items.get(1).get("h").intValue()).isEqualTo(200);
        // Ink has no material: its m and h are not kept.
        assertThat(items.get(2).has("m")).isFalse();
        assertThat(items.get(2).has("h")).isFalse();
    }

    @Test
    void aVersion1RecipeStaysVersion1WithoutItsStrokesOwnLook() throws Exception {
        MojilabRecipes.Checked out = recipes.check(read(STICKER2.replace("'v':2", "'v':1")));
        assertThat(out.version()).isEqualTo(1);
        JsonNode back = json.readTree(out.json());
        assertThat(back.get("v").intValue()).isEqualTo(1);
        assertThat(back.get("items").get(1).has("m")).isFalse();
        assertThat(back.get("items").get(1).has("h")).isFalse();
        assertThat(recipes.check(read(STICKER)).version()).isEqualTo(1);
    }

    @Test
    void aStrokesOwnLookComesFromTheSameLists() {
        assertThatThrownBy(() -> recipes.check(read(STICKER2.replace("'m':'chrome'", "'m':'lava'")))).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> recipes.check(read(STICKER2.replace("'m':'chrome'", "'m':3")))).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> recipes.check(read(STICKER2.replace("'h':200", "'h':360")))).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> recipes.check(read(STICKER2.replace("'h':200", "'h':-1")))).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> recipes.check(read(STICKER2.replace("'h':200", "'h':'#fff'")))).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> recipes.check(read(STICKER2.replace("'h':200", "'h':20.5")))).isInstanceOf(ContentValidationException.class);
    }

    @Test
    void tooManyPointsAreRefused() throws Exception {
        StringBuilder p = new StringBuilder();
        for (int i = 0; i < MojilabRecipes.MAX_POINTS + 1; i++) {
            p.append(i == 0 ? "" : ",").append("10,10");
        }
        String big = "{'v':1,'kind':'sticker','mat':'chrome','hue':0,'glow':false,'neon':false,'shadow':false,'anim':'none',"
                + "'items':[{'k':'line','l':'mat','p':[" + p + "],'w':40}]}";
        assertThatThrownBy(() -> recipes.check(read(big))).extracting(e -> ((ApiException) e).code()).isEqualTo(MojilabError.RECIPE_TOO_BIG);
    }

    /** A version 2 sticker whose material strokes have {@code n} distinct looks (the first one the sticker's own). */
    private static String withLooks(int n) {
        StringBuilder items = new StringBuilder();
        for (int i = 0; i < n; i++) {
            items.append(i == 0 ? "" : ",").append("{'k':'line','l':'mat','p':[10,10,20,20],'w':40")
                    .append(i == 0 ? "" : ",'m':'chrome','h':" + i).append("}");
        }
        // Ink and eraser strokes never count as a look.
        items.append(",{'k':'line','l':'ink','p':[10,10,20,20],'w':40,'c':'ink'},{'k':'line','l':'erase','p':[10,10,20,20],'w':40}");
        return "{'v':2,'kind':'sticker','mat':'gummy','hue':0,'glow':false,'neon':false,'shadow':false,'anim':'none','items':[" + items + "]}";
    }

    @Test
    void atMostEightLooksPerSticker() throws Exception {
        assertThat(recipes.check(read(withLooks(MojilabRecipes.MAX_LOOKS))).version()).isEqualTo(2);
        assertThatThrownBy(() -> recipes.check(read(withLooks(MojilabRecipes.MAX_LOOKS + 1))))
                .isInstanceOf(ContentValidationException.class)
                .extracting(e -> ((ApiException) e).code()).isEqualTo(MojilabError.RECIPE_TOO_MANY_LOOKS);
        // The same look written out or taken from the sticker is one look.
        String same = withLooks(MojilabRecipes.MAX_LOOKS).replace("'w':40}", "'w':40,'m':'gummy','h':0}");
        assertThat(recipes.check(read(same)).version()).isEqualTo(2);
    }

    @Test
    void aKaomojiOnSeveralLinesIsRefused() {
        assertThatThrownBy(() -> recipes.check(read("{'v':1,'kind':'kao','text':'(•ᴗ•)\\n(•ᴗ•)','hue':0,'life':'blink','exit':null,'look':'neon'}")))
                .isInstanceOf(ContentValidationException.class);
    }
}
