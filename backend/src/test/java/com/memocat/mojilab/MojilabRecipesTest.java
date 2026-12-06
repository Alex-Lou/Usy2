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
        assertThatThrownBy(() -> recipes.check(read(STICKER.replace("'v':1", "'v':2"))))
                .isInstanceOf(ContentValidationException.class)
                .extracting(e -> ((ApiException) e).code()).isEqualTo(MojilabError.RECIPE_VERSION);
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

    @Test
    void aKaomojiOnSeveralLinesIsRefused() {
        assertThatThrownBy(() -> recipes.check(read("{'v':1,'kind':'kao','text':'(•ᴗ•)\\n(•ᴗ•)','hue':0,'life':'blink','exit':null,'look':'neon'}")))
                .isInstanceOf(ContentValidationException.class);
    }
}
