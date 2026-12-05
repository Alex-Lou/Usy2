package com.memocat.web;

import com.memocat.call.CallError;
import com.memocat.chat.ChatError;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.context.support.ResourceBundleMessageSource;
import org.springframework.core.type.filter.AssignableTypeFilter;

import java.io.IOException;
import java.io.InputStreamReader;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.text.MessageFormat;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Properties;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The error codes and their words in i18n/errors.properties stay in step: every code has its
 * words, every words their code, and the words come out as written (apostrophes included).
 */
class ErrorCatalogTest {

    /** The same setup as spring.messages in application.yml. */
    static ResourceBundleMessageSource messages() {
        ResourceBundleMessageSource source = new ResourceBundleMessageSource();
        source.setBasename("i18n/errors");
        source.setDefaultEncoding("UTF-8");
        source.setFallbackToSystemLocale(false);
        return source;
    }

    private static Properties catalog() throws IOException {
        Properties p = new Properties();
        try (Reader in = new InputStreamReader(
                ErrorCatalogTest.class.getResourceAsStream("/i18n/errors.properties"), StandardCharsets.UTF_8)) {
            p.load(in);
        }
        return p;
    }

    /** Every enum of error codes in the app, wherever it lives: a new one is checked without listing it here. */
    private static List<ErrorCode> allCodes() throws ClassNotFoundException {
        ClassPathScanningCandidateComponentProvider scan = new ClassPathScanningCandidateComponentProvider(false);
        scan.addIncludeFilter(new AssignableTypeFilter(ErrorCode.class));
        List<ErrorCode> codes = new ArrayList<>();
        for (var candidate : scan.findCandidateComponents("com.memocat")) {
            Class<?> type = Class.forName(candidate.getBeanClassName());
            for (Object constant : type.getEnumConstants()) {
                codes.add((ErrorCode) constant);
            }
        }
        return codes;
    }

    @Test
    void theScanFindsEveryEnum() throws Exception {
        assertThat(allCodes()).contains(CommonError.UNEXPECTED, ChatError.MESSAGE_NOT_FOUND, CallError.BUSY);
    }

    @Test
    void everyCodeHasItsWords() throws Exception {
        Properties words = catalog();
        for (ErrorCode code : allCodes()) {
            assertThat(words.getProperty(code.key())).as(code + " → " + code.key()).isNotBlank();
        }
    }

    @Test
    void everyWordsHaveTheirCode() throws Exception {
        Set<String> keys = new HashSet<>();
        allCodes().forEach(c -> keys.add(c.key()));
        assertThat(catalog().stringPropertyNames()).allSatisfy(key -> assertThat(keys).as(key).contains(key));
    }

    @Test
    void noTwoCodesShareAKey() throws Exception {
        List<String> keys = allCodes().stream().map(ErrorCode::key).toList();
        assertThat(keys).doesNotHaveDuplicates();
    }

    /** With a value, MessageFormat eats a single apostrophe: it must be doubled there, and only there. */
    @Test
    void apostrophesComeOutAsWritten() throws Exception {
        Properties words = catalog();
        for (String key : words.stringPropertyNames()) {
            String text = words.getProperty(key);
            if (text.contains("{")) {
                assertThat(text.replace("''", "")).as(key + ": write '' with a value").doesNotContain("'");
                String out = new MessageFormat(text, Locale.FRENCH).format(new Object[] {7, 7, 7});
                assertThat(out).as(key).doesNotContain("{");
            } else {
                assertThat(text).as(key + ": write ' without a value").doesNotContain("''");
            }
        }
    }

    @Test
    void theWordsAsTheAppGetsThem() {
        ResourceBundleMessageSource source = messages();
        assertThat(source.getMessage(ChatError.CALM_NOT_NOW.key(), null, Locale.FRENCH)).isEqualTo("Pas pour l'instant");
        assertThat(source.getMessage(ChatError.MESSAGE_TOO_LONG.key(), new Object[] {2000}, Locale.FRENCH))
                .isEqualTo("Message trop long (2000 caractères au plus)");
        assertThat(source.getMessage(CommonError.INVALID_FIELD.key(), new Object[] {"content"}, Locale.FRENCH))
                .isEqualTo("Le champ « content » n'est pas valide.");
        assertThat(source.getMessage(CommonError.NOT_FOUND.key(), null, Locale.ENGLISH))
                .as("one language: the same words whatever the phone asks")
                .isEqualTo("Ce que tu cherches n'existe pas (ou plus).");
    }
}
